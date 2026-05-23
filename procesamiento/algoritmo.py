"""
generador_markov.py
===================
Genera frases de marketing usando:
  1. keyword_weights   — extrae palabras clave semánticas (sin cambios).
  2. generador_markov  — cadena N-grama (trigramas por defecto) guiada
                         por keywords + sistema de plantillas híbrido.

Arquitectura híbrida
--------------------
                ┌─────────────────────────────┐
  giro +        │  keyword_weights (SLM)       │  → [(palabra, prob), ...]
  descripción   └─────────────────────────────┘
                            │
                            ▼
                ┌─────────────────────────────┐
                │  TemplateEngine              │  → plantilla elegida + slots
                │  (elige plantilla según POS) │
                └─────────────────────────────┘
                            │
                            ▼
                ┌─────────────────────────────┐
                │  MarkovFiller                │  → rellena huecos de
                │  (cadena N-grama + pesos)    │     transición entre slots
                └─────────────────────────────┘
                            │
                            ▼
                    frase final capitalizada

Cada plantilla tiene SLOTS tipados ({sustantivo}, {adjetivo}, {verbo_inf},
{verbo_imp}, {beneficio}, {publico}).  El motor elige las keywords más
adecuadas por POS y rellena; si falta algún slot lo genera con Markov.
"""

import pickle
import random
import re
import numpy as np
import spacy
from collections import defaultdict
from typing import List, Tuple, Dict, Optional

from sentence_transformers import SentenceTransformer
from sklearn.metrics.pairwise import cosine_similarity


# ---------------------------------------------------------------------------
# Modelos globales (se cargan una sola vez)
# ---------------------------------------------------------------------------

_nlp   = spacy.load("es_core_news_sm", disable=["ner", "parser"])
_model = SentenceTransformer("all-MiniLM-L6-v2")


# ---------------------------------------------------------------------------
# Caché del modelo de Markov
# ---------------------------------------------------------------------------

_modelo_cache: Optional[dict] = None
_modelo_ruta_cache: str = ""


def _cargar_modelo(ruta_pkl: str = "modelo_markov.pkl") -> dict:
    global _modelo_cache, _modelo_ruta_cache
    if _modelo_cache is None or _modelo_ruta_cache != ruta_pkl:
        with open(ruta_pkl, "rb") as f:
            _modelo_cache = pickle.load(f)
        _modelo_ruta_cache = ruta_pkl
        print(f"[✓] Modelo cargado desde '{ruta_pkl}'")
    return _modelo_cache


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def _tokenize(text: str) -> List[str]:
    words = re.findall(r"\b[a-zA-ZáéíóúñüÁÉÍÓÚÑÜ]+\b", text.lower())
    return [w for w in words if len(w) > 1]


def _estado_key(palabras: List[str], orden: int, pos: int) -> str:
    """Devuelve la clave de estado N-grama en posición `pos`."""
    return "__".join(palabras[pos:pos + orden])


# ---------------------------------------------------------------------------
# Plantillas de marketing con slots tipados
# ---------------------------------------------------------------------------
# Cada plantilla es una lista de segmentos.
# Segmentos tipo str  → texto literal.
# Segmentos tipo dict → slot a rellenar: {"slot": "<tipo>"}
#
# Tipos de slot
# -------------
#  sustantivo   → keyword NOUN con mayor peso
#  adjetivo     → keyword ADJ con mayor peso
#  verbo_inf    → verbo en infinitivo (de lista fija + Markov fallback)
#  verbo_imp    → verbo imperativo  (de lista fija)
#  beneficio    → keyword NOUN secundaria
#  puente       → 2-4 palabras generadas por Markov para dar fluidez
# ---------------------------------------------------------------------------

PLANTILLAS: List[List] = [
    # 1. Imperativo directo
    [{"slot": "verbo_imp"}, "el mejor", {"slot": "sustantivo"}, {"slot": "adjetivo"},
     "para ti"],

    # 2. Beneficio central
    ["Descubre", {"slot": "sustantivo"}, {"slot": "adjetivo"}, "que",
     {"slot": "verbo_inf"}, "tu vida"],

    # 3. Propuesta de valor
    [{"slot": "sustantivo"}, {"slot": "adjetivo"}, ":", {"slot": "beneficio"},
     "garantizado"],

    # 4. Llamada a la acción con puente
    [{"slot": "verbo_imp"}, {"slot": "sustantivo"}, "y",
     {"slot": "puente"}, {"slot": "beneficio"}],

    # 5. Comparativo
    ["La solución más", {"slot": "adjetivo"}, "en",
     {"slot": "sustantivo"}, "para cada momento"],

    # 6. Storytelling corto
    ["Tu", {"slot": "sustantivo"}, "merece lo mejor",
     "—", {"slot": "verbo_inf"}, "con nosotros"],

    # 7. Urgencia
    [{"slot": "verbo_imp"}, "ahora", "el", {"slot": "sustantivo"},
     "más", {"slot": "adjetivo"}],

    # 8. Social proof implícito
    ["Miles eligen", {"slot": "sustantivo"}, {"slot": "adjetivo"},
     "por su", {"slot": "beneficio"}],

    # 9. Pregunta retórica
    ["¿Buscas", {"slot": "sustantivo"}, {"slot": "adjetivo"},
     "?", {"slot": "verbo_imp"}, "hoy"],

    # 10. Puente libre (más variado, más Markov)
    [{"slot": "verbo_imp"}, {"slot": "puente"}, {"slot": "sustantivo"},
     {"slot": "adjetivo"}],
]

# Verbos imperativos y en infinitivo frecuentes en marketing
_VERBOS_IMP = [
    "descubre", "obtén", "transforma", "logra", "experimenta",
    "elige", "aprovecha", "impulsa", "alcanza", "domina",
    "consigue", "potencia", "explora", "disfruta", "mejora",
]
_VERBOS_INF = [
    "transformar", "mejorar", "potenciar", "optimizar", "elevar",
    "impulsar", "reinventar", "superar", "conquistar", "disfrutar",
]


# ---------------------------------------------------------------------------
# Motor de Markov N-grama
# ---------------------------------------------------------------------------

class MarkovEngine:
    """Envuelve el modelo .pkl y expone métodos de generación."""

    def __init__(self, modelo: dict):
        self.transitions: Dict[str, List[str]] = modelo["transitions"]
        self.matriz: Dict[str, Dict[str, float]] = modelo["matriz_transiciones"]
        self.orden: int = modelo.get("orden", 2)

    # ------------------------------------------------------------------
    def _muestrear(self, opciones: List[str], pesos: List[float]) -> str:
        total = sum(pesos)
        if total == 0:
            return random.choice(opciones)
        probs = [p / total for p in pesos]
        return np.random.choice(opciones, p=probs)

    # ------------------------------------------------------------------
    def siguiente_palabra(self, historial: List[str],
                          dict_pesos_kw: Dict[str, float]) -> Optional[str]:
        """
        Dado el historial de palabras generadas, predice la siguiente
        usando el estado N-grama.  Mezcla pesos evolutivos con refuerzo
        de keywords.
        """
        if len(historial) < self.orden:
            # Estado incompleto → muestrear desde vocabulario general
            todas = list(self.transitions.keys())
            if not todas:
                return None
            clave = random.choice(todas)
        else:
            clave = "__".join(historial[-self.orden:])

        trans = self.matriz.get(clave, {})

        if trans:
            opciones = list(trans.keys())
            pesos = [
                trans[o] + dict_pesos_kw.get(o, 0.0) * 50
                for o in opciones
            ]
        else:
            # Fallback: cadena clásica
            opciones = self.transitions.get(clave, [])
            if not opciones:
                return None
            pesos = [1.0 + dict_pesos_kw.get(o, 0.0) * 50 for o in opciones]

        return self._muestrear(opciones, pesos)

    # ------------------------------------------------------------------
    def generar_puente(self, semilla: Optional[str],
                       dict_pesos_kw: Dict[str, float],
                       largo: int = 3) -> List[str]:
        """
        Genera una secuencia de `largo` palabras de transición usando
        Markov para dar fluidez entre slots de una plantilla.
        """
        if semilla is None or semilla not in {
            k.split("__")[0] for k in self.transitions
        }:
            # Encontrar un estado que empiece por cualquier keyword conocida
            candidatos = [
                k for k in self.transitions
                if k.split("__")[0] in dict_pesos_kw
            ]
            if not candidatos:
                candidatos = list(self.transitions.keys())
            semilla_estado = random.choice(candidatos)
            historial = semilla_estado.split("__")
        else:
            historial = [semilla]

        resultado = list(historial)
        for _ in range(largo):
            siguiente = self.siguiente_palabra(resultado, dict_pesos_kw)
            if siguiente is None:
                break
            resultado.append(siguiente)

        # Devolver solo las palabras nuevas (no el estado semilla)
        return resultado[len(historial):]


# ---------------------------------------------------------------------------
# Motor de plantillas híbrido
# ---------------------------------------------------------------------------

class TemplateEngine:
    """
    Elige una plantilla y rellena sus slots usando:
      - keywords tipadas por POS
      - verbos de lista fija
      - puentes generados por Markov
    """

    def __init__(self, markov: MarkovEngine):
        self.markov = markov

    # ------------------------------------------------------------------
    def _clasificar_keywords(
        self, pesos: List[Tuple[str, float]], texto_original: str
    ) -> Dict[str, List[Tuple[str, float]]]:
        """
        Clasifica las keywords por POS usando spaCy.
        Devuelve dict con listas de (palabra, prob) por categoría.
        """
        doc = _nlp(texto_original)
        pos_map: Dict[str, str] = {
            t.text.lower(): t.pos_ for t in doc if len(t.text) > 2
        }
        clasificadas: Dict[str, List] = defaultdict(list)
        for palabra, prob in pesos:
            pos = pos_map.get(palabra, "NOUN")
            if pos == "NOUN":
                clasificadas["sustantivo"].append((palabra, prob))
            elif pos == "ADJ":
                clasificadas["adjetivo"].append((palabra, prob))
            else:
                clasificadas["sustantivo"].append((palabra, prob))  # fallback
        return clasificadas

    # ------------------------------------------------------------------
    def _elegir(self, lista: List[Tuple[str, float]],
                usado: set) -> Optional[str]:
        """Elige la palabra de mayor peso que no se haya usado ya."""
        for palabra, _ in lista:
            if palabra not in usado:
                return palabra
        return lista[0][0] if lista else None  # si todo usado, repetir el top

    # ------------------------------------------------------------------
    def rellenar(
        self,
        plantilla: List,
        clasificadas: Dict[str, List[Tuple[str, float]]],
        dict_pesos_kw: Dict[str, float],
    ) -> str:
        """Rellena los slots de una plantilla y devuelve la frase."""
        partes: List[str] = []
        usado: set = set()

        # Semilla para puentes: primera keyword de mayor peso
        semilla_puente = (
            clasificadas.get("sustantivo", [("", 0)])[0][0] or None
        )

        for segmento in plantilla:
            if isinstance(segmento, str):
                partes.append(segmento)
                continue

            tipo = segmento["slot"]

            if tipo == "sustantivo":
                kw = self._elegir(clasificadas.get("sustantivo", []), usado)
                if kw:
                    partes.append(kw)
                    usado.add(kw)

            elif tipo == "adjetivo":
                kw = self._elegir(clasificadas.get("adjetivo", []), usado)
                if kw:
                    partes.append(kw)
                    usado.add(kw)
                else:
                    # Fallback: segunda keyword sustantivo como adjetivo descriptivo
                    kw = self._elegir(clasificadas.get("sustantivo", []), usado)
                    if kw:
                        partes.append(kw)
                        usado.add(kw)

            elif tipo == "beneficio":
                # Tercera keyword sustantivo o la primera no usada
                kw = self._elegir(clasificadas.get("sustantivo", []), usado)
                if kw:
                    partes.append(kw)
                    usado.add(kw)

            elif tipo == "verbo_imp":
                partes.append(random.choice(_VERBOS_IMP))

            elif tipo == "verbo_inf":
                partes.append(random.choice(_VERBOS_INF))

            elif tipo == "puente":
                puente = self.markov.generar_puente(
                    semilla_puente, dict_pesos_kw, largo=random.randint(2, 3)
                )
                if puente:
                    partes.append(" ".join(puente))

        # Limpiar puntuación pegada
        frase = " ".join(p for p in partes if p)
        frase = re.sub(r"\s+([,:;?!])", r"\1", frase)
        frase = re.sub(r"\s{2,}", " ", frase).strip()
        return frase.capitalize()


# ---------------------------------------------------------------------------
# Función pública 1: keyword_weights  (sin cambios de API)
# ---------------------------------------------------------------------------

def keyword_weights(
    giro: str,
    texto: str,
    top_k: int = 10,
    threshold: float = 0.0,
) -> List[Tuple[str, float]]:
    """
    Extrae sustantivos y adjetivos relevantes para `giro` desde `texto`.
    Devuelve lista de (palabra, probabilidad) ordenada de mayor a menor.
    """
    giro_vec = _model.encode([giro])
    doc      = _nlp(texto)

    tokens = [
        t.text.lower()
        for t in doc
        if t.pos_ in ("NOUN", "ADJ") and len(t.text) > 2
    ]
    if not tokens:
        return []

    token_vecs = _model.encode([f"{giro} {t}" for t in tokens])
    scores     = cosine_similarity(token_vecs, giro_vec).flatten()

    seen: Dict[str, float] = {}
    for token, score in zip(tokens, scores):
        if score >= threshold:
            if token not in seen or score > seen[token]:
                seen[token] = float(score)

    if not seen:
        return []

    ranked = sorted(seen.items(), key=lambda x: x[1], reverse=True)[:top_k]
    words, raw_scores = zip(*ranked)

    arr   = np.array(raw_scores)
    e_x   = np.exp(arr - arr.max())
    probs = e_x / e_x.sum()

    return list(zip(words, probs.tolist()))


# ---------------------------------------------------------------------------
# Función pública 2: generador_markov  (API idéntica, lógica refactorizada)
# ---------------------------------------------------------------------------

def generador_markov(
    giro: str,
    descripcion: str,
    max_len: int = 12,
    top_keywords: int = 5,
    threshold: float = 0.0,
    ruta_pkl: str = "modelo_markov.pkl",
    plantilla_idx: Optional[int] = None,
) -> str:
    """
    Genera una frase de marketing usando la cadena de Markov N-grama
    combinada con plantillas estructuradas.

    Parámetros
    ----------
    giro           : Categoría del producto (p. ej. "tecnología").
    descripcion    : Descripción libre del producto.
    max_len        : Longitud máxima del puente Markov (tokens).
    top_keywords   : Cuántas keywords extraer.
    threshold      : Umbral de similitud para keyword_weights.
    ruta_pkl       : Ruta al modelo serializado.
    plantilla_idx  : Índice de plantilla (None = aleatorio).

    Retorna
    -------
    Frase de marketing capitalizada.
    """
    # 1. Keywords
    pesos = keyword_weights(giro, descripcion, top_k=top_keywords,
                            threshold=threshold)
    if not pesos:
        return ""

    dict_pesos = dict(pesos)

    # 2. Modelo
    modelo   = _cargar_modelo(ruta_pkl)
    markov   = MarkovEngine(modelo)
    template = TemplateEngine(markov)

    # 3. Clasificar keywords por POS
    clasificadas = template._clasificar_keywords(pesos, descripcion)

    # 4. Elegir plantilla
    idx = plantilla_idx if plantilla_idx is not None else random.randint(0, len(PLANTILLAS) - 1)
    plantilla = PLANTILLAS[idx % len(PLANTILLAS)]

    # 5. Rellenar plantilla con keywords + Markov
    frase = template.rellenar(plantilla, clasificadas, dict_pesos)
    return frase


# ---------------------------------------------------------------------------
# Función extra: generar_batch
# ---------------------------------------------------------------------------

def generar_batch(
    giro: str,
    descripcion: str,
    n: int = 5,
    **kwargs,
) -> List[str]:
    """
    Genera `n` frases distintas para el mismo producto, usando distintas
    plantillas de forma round-robin para máxima variedad.

    Ejemplo
    -------
    >>> frases = generar_batch("cosmética", "crema hidratante con vitamina C", n=5)
    >>> for f in frases: print(f)
    """
    frases = []
    indices = list(range(len(PLANTILLAS)))
    random.shuffle(indices)
    for i in range(n):
        idx = indices[i % len(indices)]
        frase = generador_markov(giro, descripcion, plantilla_idx=idx, **kwargs)
        if frase and frase not in frases:
            frases.append(frase)
    return frases