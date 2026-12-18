"""Pipeline de agentes de AdBrain construido con LangGraph.

    analista → estratega → copywriter ⇄ crítico → director de arte
             → generador de imagen ⇄ revisor visual → community manager

- El crítico puntúa cada frase con una rúbrica fija. Si no hay 3 frases con
  puntaje ≥ UMBRAL, el copywriter reescribe con esa retroalimentación
  (hasta MAX_RONDAS_COPY rondas).
- El revisor visual revisa cada imagen (texto exacto, legibilidad, fidelidad
  al producto). Las que fallan se regeneran con las correcciones
  (hasta MAX_INTENTOS_IMAGEN generaciones por anuncio).
"""

from __future__ import annotations

import asyncio
from typing import Any, TypedDict

from langgraph.config import get_stream_writer
from langgraph.graph import END, START, StateGraph

from .schemas import Analisis, Brief, Caption, DireccionArte, Evaluacion, Frases, MejoraDescripcion, RevisionVisual
from .services import Services, imagen_block

UMBRAL = 8.0
MAX_RONDAS_COPY = 3
MAX_INTENTOS_IMAGEN = 3
LARGO_MAX = 70
PESOS = {"gancho": 0.30, "claridad": 0.20, "tono_marca": 0.20, "beneficio": 0.15, "longitud": 0.15}
NOMBRES_FORMATO = {
    "post": "post de Instagram cuadrado (1:1)",
    "historia": "historia o reel vertical (9:16)",
    "facebook": "publicación de Facebook vertical (4:5)",
    "whatsapp": "estado de WhatsApp vertical (9:16)",
}
# Qué se anuncia: no solo productos físicos
TIPOS = {
    "producto": "producto",
    "servicio": "servicio",
    "suscripcion": "suscripción o membresía",
    "curso": "curso, taller o capacitación",
    "evento": "evento",
    "comunidad": "comunidad o red (grupo de compra-venta, club, grupo privado)",
    "promocion": "promoción o anuncio general del negocio",
    "otro": "oferta",
}
NODOS = ["analista", "estratega", "copywriter", "critico", "director_arte", "generador", "revisor", "community"]


class AdState(TypedDict, total=False):
    # Entradas
    producto: dict
    empresa: dict
    imagen_b64: str | None
    logo_b64: str | None
    formatos: list[str]
    objetivo: str
    tono: str
    mostrar_precio: bool
    promocion: str | None
    idea_diseno: str | None
    # Trabajo de los agentes
    analisis: dict
    brief: dict
    ronda_copy: int
    pendientes: list[str]
    frases: list[dict]
    ganadoras: list[dict]
    copy_listo: bool
    direccion: dict[str, dict]
    imagenes: dict[str, dict]
    por_revisar: list[str]
    revisiones: dict[str, dict]
    intentos_imagen: int
    caption: str


# ── utilidades ────────────────────────────────────────────────────────────────


def _emit(node: str, status: str, resumen: str | None = None, data: Any = None) -> None:
    """Manda un evento de progreso al stream (lo ve el usuario en la pantalla de agentes)."""
    try:
        writer = get_stream_writer()
    except Exception:
        return
    evento: dict[str, Any] = {"type": "node", "node": node, "status": status}
    if resumen:
        evento["resumen"] = resumen
    if data is not None:
        evento["data"] = data
    writer(evento)


def _clamp(x: float) -> float:
    return max(0.0, min(10.0, float(x)))


def _limpiar(frase: str) -> str:
    return frase.strip().strip('"“”«»\'').strip()


def _voz(voz: dict) -> str:
    def eje(valor: int, bajo: str, alto: str) -> str:
        if valor >= 65:
            return alto
        if valor <= 35:
            return bajo
        return f"equilibrio entre {bajo} y {alto}"

    voz = voz or {}
    return ", ".join(
        [
            eje(voz.get("cercania", 50), "formal", "cercano"),
            eje(voz.get("humor", 50), "serio", "divertido"),
            eje(voz.get("premium", 50), "accesible", "premium"),
        ]
    )


def _marca(state: AdState) -> str:
    e = state["empresa"]
    lineas = [
        f"Negocio: {e['nombre']} — giro: {e['giro']}.",
        f"Descripción del negocio: {e.get('descripcion') or 'sin descripción'}.",
        f"Voz de la marca: {_voz(e.get('voz', {}))}. Tono pedido para este anuncio: {state.get('tono', 'Cercano')}.",
    ]
    if e.get("palabras_si"):
        lineas.append(f"Palabras que la marca sí usa: {', '.join(e['palabras_si'])}.")
    if e.get("palabras_no"):
        lineas.append(f"Palabras PROHIBIDAS: {', '.join(e['palabras_no'])}.")
    if e.get("colores"):
        lineas.append(f"Colores de marca: {', '.join(e['colores'])}. Tipografía: {e.get('tipografia', 'moderna')}.")
    return "\n".join(lineas)


def _tipo(p: dict) -> str:
    return TIPOS.get(p.get("tipo") or "producto", "oferta")


def _precio(p: dict) -> str | None:
    """Precio legible: "$199 al mes", "Gratis" o None si no aplica."""
    precio = p.get("precio")
    if precio is None:
        return None
    if precio == 0:
        return "Gratis"
    texto = f"${precio:,.2f}".replace(".00", "")
    periodo = (p.get("detalles") or {}).get("Periodo")
    return f"{texto} {periodo}" if periodo else texto


def _oferta(p: dict) -> str:
    """Descripción de lo que se anuncia, para cualquier tipo de oferta."""
    lineas = [
        f"Tipo de oferta: {_tipo(p)}.",
        f"Nombre: {p['nombre']}",
        f"Precio: {_precio(p) or 'no se menciona'}",
        f"Descripción del dueño: {p.get('descripcion') or '(sin descripción)'}",
        f"Puntos clave indicados por el dueño: {', '.join(p.get('atributos') or []) or 'ninguno'}",
    ]
    for clave, valor in (p.get("detalles") or {}).items():
        if valor:
            lineas.append(f"{clave}: {valor}")
    if p.get("enlace"):
        lineas.append(f"Enlace para inscribirse / comprar / unirse: {p['enlace']}")
    return "\n".join(lineas)


def _texto_secundario(state: AdState) -> str:
    e, p = state["empresa"], state["producto"]
    partes = [state.get("brief", {}).get("cta")]
    if state.get("promocion"):
        partes.append(state["promocion"])
    if state.get("mostrar_precio") and _precio(p):
        partes.append(_precio(p))
    if e.get("direccion"):
        partes.append(e["direccion"])
    if e.get("telefono"):
        partes.append(f"WhatsApp {e['telefono']}")
    return " · ".join(x for x in partes if x)


def _ranking(frases: list[dict], final: bool) -> list[dict]:
    orden = sorted(frases, key=lambda f: f["total"], reverse=True)
    salida = []
    for i, f in enumerate(orden):
        estado = "descartada" if f["total"] < 6 else ("top" if final and i < 3 else "ok")
        salida.append({**f, "estado": estado})
    return salida


# ── prompts de sistema ────────────────────────────────────────────────────────

SYS_ANALISTA = (
    "Eres analista de marketing para publicidad de negocios en México. Analizas lo que se anuncia: "
    "un producto, un servicio, una suscripción, un curso, un evento o una comunidad. "
    "Extrae solo información respaldada por la descripción o visible en la foto; no inventes datos."
)
SYS_ESTRATEGA = (
    "Eres estratega creativo. Convierte el análisis del producto y la identidad de la marca "
    "en un brief claro para un copywriter. Adapta el mensaje al tipo de oferta: una suscripción vende "
    "constancia y ahorro, un curso vende una transformación, una comunidad vende pertenencia y oportunidades, "
    "un evento vende la experiencia y la urgencia de la fecha. Escribe en español de México."
)
SYS_COPY = (
    "Eres copywriter publicitario en español de México. Escribes frases cortas, pegajosas y "
    f"concretas para ir SOBRE una imagen en redes sociales (máximo {LARGO_MAX} caracteres). "
    "Sin hashtags, sin emojis, sin comillas. Cada frase usa un ángulo distinto. "
    "Nunca uses las palabras prohibidas de la marca."
)
SYS_CRITICO = (
    "Eres director creativo y evalúas frases publicitarias con rigor. Califica cada criterio de 0 a 10 "
    "(10 = excepcional, 7 = aceptable, 4 = débil). Sé exigente: no todas las frases merecen 8 o más. "
    "El comentario debe decir concretamente cómo mejorarla."
)
SYS_ARTE = (
    "Eres director de arte de anuncios para redes sociales. Defines cómo debe verse cada formato "
    "para que el texto sea legible en el celular, lo que se anuncia sea protagonista y se respete la marca."
)
SYS_REVISOR = (
    "Eres control de calidad de anuncios. Compara la imagen generada con la foto original del producto "
    "y con el texto esperado. Sé estricto con la ortografía del texto dentro de la imagen."
)
SYS_COMMUNITY = (
    "Eres community manager de un negocio en México. Escribes el texto que acompaña la publicación: "
    "cercano, claro, con un llamado a la acción adecuado a la oferta (comprar, suscribirse, inscribirse, "
    "unirse, apartar lugar). Si hay enlace, inclúyelo tal cual al final del texto. "
    "Sin emojis excesivos (máximo 2)."
)


# ── grafo ─────────────────────────────────────────────────────────────────────


def build_graph(services: Services):
    async def analista(state: AdState) -> dict:
        _emit("analista", "running")
        p, e = state["producto"], state["empresa"]
        foto = state.get("imagen_b64")
        nota_foto = (
            "La imagen adjunta es la foto que subió el dueño."
            if foto
            else "No hay foto: en descripcion_visual propone una escena o concepto visual para la imagen."
        )
        user: list[dict] = [
            {"type": "text", "text": f"{_oferta(p)}\nNegocio: {e['nombre']} ({e['giro']}). {nota_foto}"}
        ]
        if foto:
            user.append(imagen_block(foto))
        a = await services.structured("analista", Analisis, SYS_ANALISTA, user)
        _emit("analista", "done", f"{len(a.atributos)} atributos · público: {a.publico}", {"atributos": a.atributos})
        return {"analisis": a.model_dump()}

    async def estratega(state: AdState) -> dict:
        _emit("estratega", "running")
        user = (
            f"{_marca(state)}\n\nObjetivo del anuncio: {state.get('objetivo', 'Vender')}.\n"
            f"{_oferta(state['producto'])}\nAnálisis: {state['analisis']}\n"
            + (f"Promoción vigente: {state['promocion']}\n" if state.get("promocion") else "")
        )
        b = await services.structured("copywriter", Brief, SYS_ESTRATEGA, user)
        _emit("estratega", "done", f"Mensaje central: {b.mensaje_central}", {"angulos": b.angulos})
        return {"brief": b.model_dump()}

    async def copywriter(state: AdState) -> dict:
        _emit("copywriter", "running")
        ronda = state.get("ronda_copy", 0) + 1
        previas = state.get("frases", [])
        if ronda == 1:
            n = 8
            pedido = f"Escribe {n} frases publicitarias, al menos una por cada ángulo del brief."
        else:
            aprobadas = [f for f in previas if f["total"] >= UMBRAL]
            n = max(3 - len(aprobadas), 1) + 2
            debiles = sorted((f for f in previas if f["total"] < UMBRAL), key=lambda f: -f["total"])[:6]
            retro = "\n".join(f'- "{f["texto"]}" ({f["total"]}/10): {f["comentario"]}' for f in debiles)
            pedido = (
                f"Estas frases no alcanzaron {UMBRAL}/10. Retroalimentación del director creativo:\n{retro}\n\n"
                f"Escribe {n} frases NUEVAS que corrijan esos problemas. No repitas ninguna anterior."
            )
        user = (
            f"{_marca(state)}\n\nBrief: {state['brief']}\n"
            f"Se anuncia: {state['producto']['nombre']} ({_tipo(state['producto'])})\n\n{pedido}"
        )
        r = await services.structured("copywriter", Frases, SYS_COPY, user)

        vistas = {f["texto"].lower() for f in previas}
        nuevas: list[str] = []
        for frase in map(_limpiar, r.frases):
            if frase and frase.lower() not in vistas:
                vistas.add(frase.lower())
                nuevas.append(frase)
        nuevas = nuevas[:n]
        detalle = "Escribió" if ronda == 1 else f"Ronda {ronda}: reescribió"
        _emit("copywriter", "done", f"{detalle} {len(nuevas)} frases", {"ronda": ronda, "frases": nuevas})
        return {"pendientes": nuevas, "ronda_copy": ronda}

    async def critico(state: AdState) -> dict:
        _emit("critico", "running")
        pendientes = state.get("pendientes", [])
        prohibidas = [w.lower() for w in state["empresa"].get("palabras_no") or []]
        evaluadas: list[dict] = []

        if pendientes:
            lista = "\n".join(f"{i}. {t}" for i, t in enumerate(pendientes))
            user = (
                f"{_marca(state)}\n\nBrief: {state['brief']}\n\nEvalúa TODAS estas frases "
                f"(responde una evaluación por índice):\n{lista}"
            )
            ev = await services.structured("critico", Evaluacion, SYS_CRITICO, user)
            por_indice = {e.indice: e for e in ev.evaluaciones}
            for i, texto in enumerate(pendientes):
                e = por_indice.get(i)
                if e is None:
                    continue
                puntajes = {k: _clamp(getattr(e, k)) for k in PESOS}
                comentario = e.comentario
                # Reglas deterministas además del juicio del modelo
                if len(texto) > LARGO_MAX:
                    puntajes["longitud"] = min(puntajes["longitud"], 4.0)
                    comentario += " Demasiado larga para leerse sobre la imagen."
                total = sum(PESOS[k] * v for k, v in puntajes.items())
                usadas = [w for w in prohibidas if w in texto.lower()]
                if usadas:
                    total -= 3
                    comentario += f" Usa palabras prohibidas: {', '.join(usadas)}."
                evaluadas.append(
                    {
                        "texto": texto,
                        "total": round(max(total, 0.0), 1),
                        "puntajes": puntajes,
                        "comentario": comentario.strip(),
                        "ronda": state.get("ronda_copy", 1),
                    }
                )

        todas = state.get("frases", []) + evaluadas
        aprobadas = [f for f in todas if f["total"] >= UMBRAL]
        continuar = len(aprobadas) < 3 and state.get("ronda_copy", 1) < MAX_RONDAS_COPY and bool(pendientes)
        ranking = _ranking(todas, final=not continuar)
        resumen = (
            f"{len(aprobadas)} de {len(todas)} frases superan {UMBRAL}"
            + (" · pide reescritura" if continuar else " · eligió las 3 mejores")
        )
        _emit("critico", "done", resumen, {"frases": ranking, "continuar": continuar})
        return {
            "frases": todas,
            "pendientes": [],
            "ganadoras": [{k: f[k] for k in ("texto", "total", "comentario")} for f in ranking[:3]],
            "copy_listo": not continuar,
        }

    async def director_arte(state: AdState) -> dict:
        _emit("director_arte", "running")
        formatos = state["formatos"]
        frase = state["ganadoras"][0]["texto"]
        user = (
            f"{_marca(state)}\n\nFrase principal (va tal cual en la imagen): \"{frase}\"\n"
            f"Texto secundario disponible: {_texto_secundario(state) or 'ninguno'}\n"
            f"Se anuncia: {state['producto']['nombre']} ({_tipo(state['producto'])}).\n"
            + (
                f"Foto del dueño: {state['analisis']['descripcion_visual']}\n"
                if state.get("imagen_b64")
                else f"Sin foto; concepto visual propuesto: {state['analisis']['descripcion_visual']}\n"
            )
            + f"Objetivo: {state.get('objetivo')}.\n"
            + (f"Idea de diseño del dueño: {state['idea_diseno']}\n" if state.get("idea_diseno") else "")
            + "Define la dirección de arte para cada formato: "
            + ", ".join(f"{f} = {NOMBRES_FORMATO[f]}" for f in formatos)
            + ". Usa exactamente esos identificadores en el campo formato."
        )
        d = await services.structured("arte", DireccionArte, SYS_ARTE, user)
        por_formato = {x.formato: x.model_dump() for x in d.formatos}
        respaldo = d.formatos[0].model_dump() if d.formatos else {}
        direccion = {f: por_formato.get(f) or {**respaldo, "formato": f} for f in formatos}
        _emit("director_arte", "done", f"Dirección para {len(formatos)} formato(s)", {"direccion": direccion})
        return {"direccion": direccion, "imagenes": {}, "revisiones": {}, "intentos_imagen": 0}

    def _prompt_imagen(state: AdState, formato: str) -> str:
        d = state["direccion"][formato]
        frase = state["ganadoras"][0]["texto"]
        secundario = _texto_secundario(state)
        e = state["empresa"]
        correcciones = state.get("revisiones", {}).get(formato, {}).get("problemas") or []
        p = state["producto"]
        lineas = [f"Eres diseñador gráfico publicitario. Crea un anuncio terminado para {NOMBRES_FORMATO[formato]}."]
        if state.get("imagen_b64"):
            lineas.append(
                "La primera imagen es la foto real del dueño: conserva reconocible lo que aparece en ella "
                "(forma, etiqueta, colores). No lo reemplaces por otra cosa."
            )
        else:
            lineas.append(
                f"No hay foto: crea la imagen desde cero para anunciar {p['nombre']} ({_tipo(p)}), "
                f"con este concepto: {state['analisis'].get('descripcion_visual', '')}. "
                "Sin personas reconocibles ni logotipos de otras marcas."
            )
        if state.get("logo_b64"):
            orden = "segunda" if state.get("imagen_b64") else "primera"
            lineas.append(f"La {orden} imagen es el logo del negocio: inclúyelo pequeño, sin deformarlo.")
        lineas += [
            f'TEXTO PRINCIPAL — escríbelo EXACTAMENTE así, con acentos y signos: "{frase}"',
            (f'Texto secundario pequeño: "{secundario}"' if secundario else "No agregues texto secundario."),
            f"Composición: {d.get('composicion', '')}",
            f"Posición del texto: {d.get('posicion_texto', '')}",
            f"Paleta: {', '.join(d.get('paleta') or e.get('colores') or [])}",
            f"Tipografía: {d.get('estilo_tipografico', '')}",
            f"Elementos de apoyo: {', '.join(d.get('elementos') or [])}",
            f"Marca: {e['nombre']}.",
            "Reglas: texto con alto contraste y márgenes seguros; no inventes precios, datos de contacto "
            "ni otras palabras grandes; sin marcas de agua.",
        ]
        if correcciones:
            lineas.append("Corrige estos problemas de la versión anterior: " + "; ".join(correcciones))
        return "\n".join(lineas)

    async def generador(state: AdState) -> dict:
        _emit("generador", "running")
        revisiones = state.get("revisiones", {})
        imagenes = dict(state.get("imagenes", {}))
        faltan = [f for f in state["formatos"] if f not in imagenes or not revisiones.get(f, {}).get("aprobado")]
        resultados = await asyncio.gather(
            *[
                services.generate_image(_prompt_imagen(state, f), state["imagen_b64"], f, state.get("logo_b64"))
                for f in faltan
            ]
        )
        for f, (b64, mime) in zip(faltan, resultados):
            imagenes[f] = {"b64": b64, "mime": mime}
        intento = state.get("intentos_imagen", 0) + 1
        detalle = "Generó" if intento == 1 else f"Intento {intento}: regeneró"
        _emit("generador", "done", f"{detalle} {len(faltan)} imagen(es)", {"formatos": faltan})
        return {"imagenes": imagenes, "por_revisar": faltan, "intentos_imagen": intento}

    async def revisor(state: AdState) -> dict:
        _emit("revisor", "running")
        frase = state["ganadoras"][0]["texto"]
        colores = ", ".join(state["empresa"].get("colores") or []) or "sin colores definidos"

        foto = state.get("imagen_b64")

        async def revisar(formato: str) -> tuple[str, dict]:
            img = state["imagenes"][formato]
            imagenes = (
                "Imagen 1: anuncio generado. Imagen 2: foto original del dueño."
                if foto
                else "Imagen 1: anuncio generado. No hay foto original: marca producto_fiel = true."
            )
            user = [
                {"type": "text", "text": f'Texto principal esperado: "{frase}". Colores de marca: {colores}.\n{imagenes}'},
                imagen_block(img["b64"], img["mime"]),
            ]
            if foto:
                user.append(imagen_block(foto))
            r = await services.structured("revisor", RevisionVisual, SYS_REVISOR, user)
            datos = r.model_dump()
            if not foto:
                datos["producto_fiel"] = True
            datos["legibilidad"] = _clamp(datos["legibilidad"])
            datos["aprobado"] = (
                r.texto_legible and r.texto_correcto and datos["producto_fiel"] and datos["legibilidad"] >= 7
            )
            return formato, datos

        nuevas = dict(await asyncio.gather(*[revisar(f) for f in state.get("por_revisar", [])]))
        revisiones = {**state.get("revisiones", {}), **nuevas}
        fallidas = [f for f, r in nuevas.items() if not r["aprobado"]]
        if not fallidas:
            resumen = "Todas las imágenes aprobadas"
        elif state.get("intentos_imagen", 1) < MAX_INTENTOS_IMAGEN:
            resumen = f"{len(fallidas)} imagen(es) con problemas · se regeneran"
        else:
            resumen = f"{len(fallidas)} imagen(es) con detalles menores · revísalas antes de publicar"
        _emit("revisor", "done", resumen, {"revisiones": nuevas})
        return {"revisiones": revisiones}

    async def community(state: AdState) -> dict:
        _emit("community", "running")
        e = state["empresa"]
        user = (
            f"{_marca(state)}\n\n{_oferta(state['producto'])}\nFrase del anuncio: "
            f"\"{state['ganadoras'][0]['texto']}\". Objetivo: {state.get('objetivo')}. "
            f"Brief: {state['brief']}\n"
            + (f"Promoción: {state['promocion']}\n" if state.get("promocion") else "")
            + (f"Dirección: {e['direccion']}\n" if e.get("direccion") else "")
            + (f"WhatsApp: {e['telefono']}\n" if e.get("telefono") else "")
            + (f"Instagram: {e['instagram']}\n" if e.get("instagram") else "")
        )
        c = await services.structured("copywriter", Caption, SYS_COMMUNITY, user)
        hashtags = " ".join(h if h.startswith("#") else f"#{h}" for h in c.hashtags)
        caption = f"{c.caption.strip()}\n\n{hashtags}".strip()
        _emit("community", "done", "Texto de la publicación listo")
        return {"caption": caption}

    def despues_critico(state: AdState) -> str:
        return "director_arte" if state.get("copy_listo") else "copywriter"

    def despues_revisor(state: AdState) -> str:
        fallidas = [f for f in state["formatos"] if not state["revisiones"].get(f, {}).get("aprobado")]
        if fallidas and state.get("intentos_imagen", 0) < MAX_INTENTOS_IMAGEN:
            return "generador"
        return "community"

    g = StateGraph(AdState)
    for nombre, fn in [
        ("analista", analista),
        ("estratega", estratega),
        ("copywriter", copywriter),
        ("critico", critico),
        ("director_arte", director_arte),
        ("generador", generador),
        ("revisor", revisor),
        ("community", community),
    ]:
        g.add_node(nombre, fn)
    g.add_edge(START, "analista")
    g.add_edge("analista", "estratega")
    g.add_edge("estratega", "copywriter")
    g.add_edge("copywriter", "critico")
    g.add_conditional_edges("critico", despues_critico, ["copywriter", "director_arte"])
    g.add_edge("director_arte", "generador")
    g.add_edge("generador", "revisor")
    g.add_conditional_edges("revisor", despues_revisor, ["generador", "community"])
    g.add_edge("community", END)
    return g.compile()


def resultado_final(state: AdState) -> dict:
    """Evento final que consume el backend para guardar los anuncios."""
    ganadora = state["ganadoras"][0]
    return {
        "type": "result",
        "anuncios": [
            {
                "formato": f,
                "imagen_b64": state["imagenes"][f]["b64"],
                "mime": state["imagenes"][f]["mime"],
                "frase": ganadora["texto"],
                "revision": state.get("revisiones", {}).get(f),
            }
            for f in state["formatos"]
        ],
        "frases": [
            {k: f[k] for k in ("texto", "total", "comentario", "estado")} for f in _ranking(state["frases"], True)
        ],
        "caption": state.get("caption", ""),
        "puntaje": ganadora["total"],
    }


# ── funciones sueltas (fuera del grafo) ───────────────────────────────────────


async def mejorar_descripcion(
    services: Services, nombre: str, descripcion: str, giro: str, negocio: str, tipo: str = "producto"
) -> dict:
    r = await services.structured(
        "analista",
        MejoraDescripcion,
        "Mejoras descripciones de lo que venden negocios en México (productos, servicios, suscripciones, "
        "cursos, eventos o comunidades): claras, atractivas y sin inventar datos que no estén en el texto "
        "original. Máximo 3 frases.",
        f"Negocio: {negocio} ({giro}). {TIPOS.get(tipo, 'Oferta').capitalize()}: {nombre}.\n"
        f"Descripción actual: {descripcion or '(vacía)'}\n"
        "Devuelve la descripción mejorada y 4 a 6 atributos cortos (2-4 palabras cada uno).",
    )
    return r.model_dump()


async def revisar_anuncio(
    services: Services, imagen_b64: str, mime: str, instruccion: str, frase: str, formato: str, marca: dict
) -> dict:
    prompt = (
        f"Edita este anuncio publicitario siguiendo esta instrucción: {instruccion}\n"
        f'El texto principal debe decir EXACTAMENTE: "{frase}". '
        f"Conserva el producto, el estilo y los colores de la marca {marca.get('nombre', '')} "
        f"({', '.join(marca.get('colores') or [])}) salvo que la instrucción pida cambiarlos."
    )
    nuevo_b64, nuevo_mime = await services.edit_image(prompt, imagen_b64, mime, formato)
    r = await services.structured(
        "revisor",
        RevisionVisual,
        SYS_REVISOR,
        [
            {"type": "text", "text": f'Texto principal esperado: "{frase}". Instrucción aplicada: {instruccion}'},
            imagen_block(nuevo_b64, nuevo_mime),
        ],
    )
    revision = r.model_dump()
    revision["aprobado"] = r.texto_legible and r.texto_correcto and r.legibilidad >= 7
    return {"imagen_b64": nuevo_b64, "mime": nuevo_mime, "revision": revision}
