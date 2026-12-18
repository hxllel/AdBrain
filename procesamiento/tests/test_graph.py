"""Pruebas del pipeline con servicios falsos (no llaman a ninguna API)."""

from __future__ import annotations

import asyncio
import base64
import json
import os

import pytest
from fastapi.testclient import TestClient

from adbrain_agents import graph as g
from adbrain_agents.schemas import (
    Analisis,
    Brief,
    Caption,
    DireccionArte,
    DireccionFormato,
    EvalFrase,
    Evaluacion,
    Frases,
    MejoraDescripcion,
    RevisionVisual,
)

PNG = base64.b64encode(b"\x89PNG fake").decode()


class FakeServices:
    """Primera ronda de frases mediocres, segunda buena; primera imagen con error de texto."""

    def __init__(self, imagen_falla_una_vez=True, frases_siempre_malas=False):
        self.llamadas: list[str] = []
        self.imagenes_generadas = 0
        self.imagen_falla_una_vez = imagen_falla_una_vez
        self.frases_siempre_malas = frases_siempre_malas
        self.revisiones = 0
        self.sin_foto = 0
        self.prompt_imagen = ""
        self.ultimo_analista = ""

    async def structured(self, rol, schema, system, user):
        self.llamadas.append(schema.__name__)
        if schema is Analisis:
            self.ultimo_analista = user[0]["text"]
            return Analisis(atributos=["18 h de extracción"], beneficios=["energía"], publico="jóvenes",
                            diferenciador="suave", descripcion_visual="botella oscura")
        if schema is Brief:
            return Brief(mensaje_central="café frío intenso", angulos=["frescura", "energía"],
                         instrucciones_tono="cercano", cta="Pídelo hoy", restricciones=[])
        if schema is Frases:
            ronda = self.llamadas.count("Frases")
            base = ["Frío por fuera, intenso por dentro", "Café helado bueno y barato", "Refréscate hoy",
                    "Tu energía de las 3", "Un litro de calma", "Bebe frío", "Sabor suave", "18 horas de paciencia"]
            if ronda == 1:
                return Frases(frases=base)
            return Frases(frases=[f"Nueva frase brillante {ronda}-{i}" for i in range(5)] + [base[0]])
        if schema is Evaluacion:
            lineas = [l for l in user.splitlines() if l[:1].isdigit() and ". " in l]
            evals = []
            for l in lineas:
                i = int(l.split(".")[0])
                texto = l.split(". ", 1)[1]
                alto = ("brillante" in texto or texto.startswith("Frío")) and not self.frases_siempre_malas
                p = 9.0 if alto else 6.0
                evals.append(EvalFrase(indice=i, gancho=p, claridad=p, tono_marca=p, beneficio=p, longitud=p,
                                       comentario="ok"))
            return Evaluacion(evaluaciones=evals)
        if schema is DireccionArte:
            return DireccionArte(formatos=[DireccionFormato(formato="post", composicion="centro", posicion_texto="arriba",
                                                            paleta=["#1E3A5F"], estilo_tipografico="bold",
                                                            elementos=["hielo"])])
        if schema is RevisionVisual:
            self.revisiones += 1
            mala = self.imagen_falla_una_vez and self.revisiones == 1
            return RevisionVisual(texto_legible=True, texto_correcto=not mala, producto_fiel=True, usa_marca=True,
                                  legibilidad=9, problemas=["Falta acento"] if mala else [])
        if schema is Caption:
            return Caption(caption="Ven por tu cold brew.", hashtags=["ColdBrew", "#Cafe"])
        if schema is MejoraDescripcion:
            return MejoraDescripcion(descripcion="Mejorada", atributos=["a", "b"])
        raise AssertionError(schema)

    async def generate_image(self, prompt, imagen_b64, formato, logo_b64=None):
        self.imagenes_generadas += 1
        self.prompt_imagen = prompt
        if imagen_b64 is None:
            self.sin_foto += 1
        assert "TEXTO PRINCIPAL" in prompt
        return PNG, "image/png"

    async def edit_image(self, prompt, imagen_b64, mime, formato=None):
        return PNG, "image/png"


ENTRADA = {
    "producto": {"nombre": "Cold brew 1 L", "precio": 120.0, "descripcion": "Café frío", "atributos": []},
    "empresa": {"nombre": "Café Altura", "giro": "Cafetería", "descripcion": "", "colores": ["#1E3A5F"],
                "voz": {"cercania": 70, "humor": 40, "premium": 60}, "palabras_no": ["barato"],
                "direccion": "Av. Juárez 214", "telefono": None},
    "imagen_b64": PNG,
    "logo_b64": None,
    "formatos": ["post", "historia"],
    "objetivo": "Vender",
    "tono": "Cercano",
    "mostrar_precio": True,
    "promocion": None,
    "idea_diseno": None,
}


async def correr(services):
    grafo = g.build_graph(services)
    eventos, final = [], None
    async for modo, dato in grafo.astream(dict(ENTRADA), stream_mode=["custom", "values"]):
        if modo == "custom":
            eventos.append(dato)
        else:
            final = dato
    return eventos, final


def test_pipeline_completo_con_bucles():
    services = FakeServices()
    eventos, final = asyncio.run(correr(services))

    # El crítico pidió una reescritura: hubo 2 rondas de copy
    assert final["ronda_copy"] == 2
    assert services.llamadas.count("Frases") == 2
    # Las palabras prohibidas penalizan
    barata = next(f for f in final["frases"] if "barato" in f["texto"])
    assert barata["total"] < 6
    # Imagen: 2 formatos, el primero falló la revisión y se regeneró solo ese
    assert services.imagenes_generadas == 3
    assert final["intentos_imagen"] == 2
    assert all(r["aprobado"] for r in final["revisiones"].values())

    nodos = [(e["node"], e["status"]) for e in eventos]
    assert nodos[0] == ("analista", "running")
    assert ("community", "done") in nodos

    res = g.resultado_final(final)
    assert [a["formato"] for a in res["anuncios"]] == ["post", "historia"]
    assert res["puntaje"] >= g.UMBRAL
    assert "#ColdBrew" in res["caption"]
    assert sum(1 for f in res["frases"] if f["estado"] == "top") == 3


def test_limites_de_rondas():
    services = FakeServices(imagen_falla_una_vez=False, frases_siempre_malas=True)
    _, final = asyncio.run(correr(services))
    assert final["ronda_copy"] == g.MAX_RONDAS_COPY  # se detiene aunque no alcance el umbral
    assert len(final["ganadoras"]) == 3
    assert services.imagenes_generadas == 2


def test_api_exige_token(monkeypatch):
    monkeypatch.setenv("PIPELINE_TOKEN", "secreto")
    import main

    main.app.dependency_overrides[main.get_services] = lambda: FakeServices()
    cliente = TestClient(main.app)
    assert cliente.post("/generate", json=ENTRADA).status_code == 401

    r = cliente.post("/generate", json=ENTRADA, headers={"X-Internal-Token": "secreto"})
    assert r.status_code == 200
    eventos = [json.loads(l[6:]) for l in r.text.split("\n\n") if l.startswith("data: ")]
    assert eventos[-1]["type"] == "result"
    assert len(eventos[-1]["anuncios"]) == 2

    r = cliente.post("/improve-description", json={"nombre": "x"}, headers={"X-Internal-Token": "secreto"})
    assert r.json()["descripcion"] == "Mejorada"
    main.app.dependency_overrides.clear()


def test_curso_sin_foto():
    """Una oferta que no es producto y sin foto: la imagen se crea desde cero."""
    services = FakeServices(imagen_falla_una_vez=False)
    entrada = {
        **ENTRADA,
        "producto": {
            "tipo": "curso",
            "nombre": "Curso de barismo",
            "precio": 1500.0,
            "descripcion": "4 sesiones presenciales",
            "atributos": [],
            "detalles": {"Modalidad": "Presencial", "Fecha de inicio": "10 de enero"},
            "enlace": "https://ejemplo.com/curso",
        },
        "imagen_b64": None,
        "formatos": ["post"],
    }

    async def run():
        final = None
        async for modo, dato in g.build_graph(services).astream(entrada, stream_mode=["custom", "values"]):
            if modo == "values":
                final = dato
        return final

    final = asyncio.run(run())
    assert final["revisiones"]["post"]["aprobado"]
    assert services.sin_foto == 1
    assert "curso" in services.prompt_imagen.lower()
    assert "Fecha de inicio: 10 de enero" in services.ultimo_analista
    res = g.resultado_final(final)
    assert res["anuncios"][0]["formato"] == "post"


def test_precio_legible():
    assert g._precio({"precio": 199.0, "detalles": {"Periodo": "al mes"}}) == "$199 al mes"
    assert g._precio({"precio": 0}) == "Gratis"
    assert g._precio({"precio": None}) is None
