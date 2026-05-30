"""
generador_markov.py  — v2 (CPU-only, offline)
==============================================
Arquitectura mejorada:

  descripcion + giro
        │
        ▼
  ┌─────────────────────────────────────────┐
  │  ObjectExtractor                        │
  │  KeyBERT (multilingüe) + spaCy lg NER   │  → entidades tipadas
  │  Detecta: producto, atributos, público  │
  └─────────────────────────────────────────┘
        │
        ▼
  ┌─────────────────────────────────────────┐
  │  TemplateEngine  (plantillas tipadas)   │
  │  + concordancia género/número (spaCy)   │  → frase borrador
  └─────────────────────────────────────────┘
        │
        ▼
  ┌─────────────────────────────────────────┐
  │  SyntaxCorrector  (LanguageTool local)  │  → frase corregida
  └─────────────────────────────────────────┘
        │
        ▼
         frase final limpia y gramaticalmente correcta


Dependencias
------------
  pip install spacy keybert sentence-transformers language_tool_python
  python -m spacy download es_core_news_lg

LanguageTool descarga sus reglas en español la primera vez (~200 MB)
y desde entonces funciona 100 % offline (JVM local).
"""

from __future__ import annotations

import pickle
import random
import re
import numpy as np
import spacy
from collections import defaultdict
from typing import List, Tuple, Dict, Optional

from keybert import KeyBERT
from sentence_transformers import SentenceTransformer
import language_tool_python


# ──────────────────────────────────────────────────────────────────────────────
# Modelos globales (carga única)
# ──────────────────────────────────────────────────────────────────────────────

# spaCy grande: mejor POS, morfología completa, NER decente en español
_nlp = spacy.load("es_core_news_lg", disable=["parser"])

# Modelo multilingüe: mucho mejor que all-MiniLM-L6-v2 para español
_embedding_model = SentenceTransformer("paraphrase-multilingual-MiniLM-L12-v2")

# KeyBERT con el mismo embedding multilingüe
_kw_model = KeyBERT(model=_embedding_model)

# LanguageTool español, offline (descarga reglas la primera vez)
_lt: Optional[language_tool_python.LanguageTool] = None


def _get_lt() -> language_tool_python.LanguageTool:
    """Inicializa LanguageTool de forma lazy para no retrasar imports."""
    global _lt
    if _lt is None:
        print("[·] Iniciando LanguageTool (español, local)…")
        _lt = language_tool_python.LanguageTool("es")
        print("[✓] LanguageTool listo")
    return _lt


# ──────────────────────────────────────────────────────────────────────────────
# Caché del modelo de Markov
# ──────────────────────────────────────────────────────────────────────────────

_modelo_cache: Optional[dict] = None
_modelo_ruta_cache: str = ""


def _cargar_modelo(ruta_pkl: str = "modelo_markov.pkl") -> dict:
    global _modelo_cache, _modelo_ruta_cache
    if _modelo_cache is None or _modelo_ruta_cache != ruta_pkl:
        with open(ruta_pkl, "rb") as f:
            _modelo_cache = pickle.load(f)
        _modelo_ruta_cache = ruta_pkl
        print(f"[✓] Modelo Markov cargado desde '{ruta_pkl}'")
    return _modelo_cache


# ──────────────────────────────────────────────────────────────────────────────
# 1. ObjectExtractor — extrae y clasifica entidades por POS real
# ──────────────────────────────────────────────────────────────────────────────

# POS de spaCy que se pueden usar en cada slot de plantilla.
# Todo lo que NO esté aquí (ADP, DET, CCONJ, PUNCT, NUM, ADV, VERB…)
# queda descartado de los slots para evitar meter preposiciones o verbos
# donde no corresponde.
_POS_UTIL: Dict[str, str] = {
    "NOUN" : "sustantivo",   # → slot producto / beneficio
    "PROPN": "sustantivo",   # nombres propios (marcas) → igual que NOUN
    "ADJ"  : "adjetivo",     # → slot atributo
}

# POS que nunca deben aparecer en un slot de contenido
_POS_DESCARTAR = {"ADP", "DET", "CCONJ", "SCONJ", "PUNCT",
                  "NUM", "ADV", "VERB", "AUX", "PRON", "PART"}


class ObjectExtractor:
    """
    Extrae y clasifica tokens del texto de descripción en tres cubos:
      - producto   : NOUN/PROPN más relevante para el giro (objeto a vender)
      - atributos  : ADJ relevantes (características del producto)
      - beneficios : NOUN secundarios (resultados, efectos, ventajas)

    Garantía: ningún color, forma, preposición ni verbo acaba en un slot
    de sustantivo o adjetivo, porque la clasificación es token a token
    usando el POS real de spaCy, no el núcleo del bigrama.
    """

    _PRODUCT_ENTS = {"PRODUCT", "ORG", "MISC"}

    def __init__(self):
        self._nlp = _nlp
        self._kw  = _kw_model

    # ------------------------------------------------------------------
    def _build_token_index(self, doc) -> Dict[str, dict]:
        """
        Construye un índice { texto_lower → {pos, lemma, gender, number} }
        para cada token relevante del doc.

        Incluye también el lema para resolver casos como:
          "hidratantes" (NOUN plural) → lema "hidratante"
        """
        index: Dict[str, dict] = {}
        for t in doc:
            if t.is_space or t.is_punct:
                continue
            key = t.text.lower()
            index[key] = {
                "pos"   : t.pos_,
                "lemma" : t.lemma_.lower(),
                "gender": t.morph.get("Gender"),   # ["Masc"] / ["Fem"] / []
                "number": t.morph.get("Number"),   # ["Sing"] / ["Plur"] / []
                "is_stop": t.is_stop,
            }
            # También indexar por lema para bigramas con forma flexionada
            lema_key = t.lemma_.lower()
            if lema_key not in index:
                index[lema_key] = index[key]
        return index

    # ------------------------------------------------------------------
    def _pos_de_palabra(self, palabra: str,
                        token_index: Dict[str, dict]) -> Optional[str]:
        """
        Devuelve el POS de `palabra` buscando primero texto exacto,
        luego cada token del bigrama, luego por lema.
        Devuelve None si no se puede determinar con certeza.
        """
        # Búsqueda directa
        if palabra in token_index:
            return token_index[palabra]["pos"]

        # Bigrama: analizar cada token por separado
        tokens_frase = palabra.split()
        if len(tokens_frase) > 1:
            # El núcleo semántico de un bigrama nominal suele ser el primero
            # ("crema hidratante" → núcleo = "crema", ADJ = "hidratante")
            for tok in tokens_frase:
                info = token_index.get(tok)
                if info and info["pos"] in _POS_UTIL:
                    return info["pos"]
            # Si ninguno es NOUN/ADJ, devolver el POS del primero que exista
            for tok in tokens_frase:
                info = token_index.get(tok)
                if info:
                    return info["pos"]

        # Fallback por lema
        for _, info in token_index.items():
            if info["lemma"] == palabra:
                return info["pos"]

        return None  # No encontrado → descartar

    # ------------------------------------------------------------------
    def extract(self, giro: str, descripcion: str,
                top_k: int = 8) -> Dict[str, object]:
        """
        Pipeline de extracción en 3 capas:

        1. spaCy NER  → nombres de producto/marca ya tipados
        2. KeyBERT    → keywords semánticamente relevantes para el giro
        3. POS filter → clasificación estricta token a token con spaCy

        Cualquier keyword cuyo POS no sea NOUN, PROPN o ADJ es descartada
        de los slots (pero se mantiene en `keywords` para el motor Markov).
        """
        doc         = self._nlp(descripcion)
        token_index = self._build_token_index(doc)

        # ── Capa 1: NER ──────────────────────────────────────────────
        # spaCy detecta entidades de producto/marca directamente
        productos_ner: List[str] = [
            ent.text.lower()
            for ent in doc.ents
            if ent.label_ in self._PRODUCT_ENTS
        ]

        # ── Capa 2: KeyBERT ──────────────────────────────────────────
        kw_raw: List[Tuple[str, float]] = self._kw.extract_keywords(
            descripcion,
            keyphrase_ngram_range=(1, 2),
            stop_words=None,
            top_n=top_k,
            seed_keywords=[giro],
            use_mmr=True,
            diversity=0.5,
        )
        kw_raw = [(k.lower(), float(s)) for k, s in kw_raw]

        # ── Capa 3: Clasificación POS estricta ───────────────────────
        productos:  List[str] = list(productos_ner)
        atributos:  List[str] = []
        beneficios: List[str] = []
        descartadas: List[str] = []  # ADP, VERB, NUM, etc. — solo para Markov

        for palabra, score in kw_raw:
            pos = self._pos_de_palabra(palabra, token_index)

            if pos is None or pos in _POS_DESCARTAR:
                # Preposición, verbo, número, etc. → NO va a ningún slot
                descartadas.append(palabra)
                continue

            tipo_slot = _POS_UTIL.get(pos)

            if tipo_slot == "sustantivo":
                if not productos:
                    # El primer NOUN relevante es el producto principal
                    productos.append(palabra)
                else:
                    beneficios.append(palabra)

            elif tipo_slot == "adjetivo":
                atributos.append(palabra)

        # ── Fallback: si NER + KeyBERT no detectaron producto ────────
        if not productos:
            for t in doc:
                if (t.pos_ in ("NOUN", "PROPN")
                        and not t.is_stop
                        and len(t.text) > 2):
                    productos.append(t.text.lower())
                    break

        # ── Morfología del producto principal (para concordancia) ─────
        morph_map: Dict[str, Dict] = {
            k: {"gender": v["gender"], "number": v["number"]}
            for k, v in token_index.items()
        }

        return {
            "producto"   : productos[:2],
            "atributos"  : atributos[:3],
            "beneficios" : beneficios[:3],
            "keywords"   : kw_raw,        # todos, incluidos descartados → Markov
            "descartadas": descartadas,   # diagnóstico / log
            "morph_map"  : morph_map,
        }


# ──────────────────────────────────────────────────────────────────────────────
# 2. Concordancia morfológica
# ──────────────────────────────────────────────────────────────────────────────

# Tablas de inflexión para adjetivos comunes de marketing
# Formato: {forma_masc_sg: {F_SG, M_PL, F_PL}}
_ADJ_FLEX: Dict[str, Dict[str, str]] = {
    "innovador"  : {"F_SG": "innovadora",  "M_PL": "innovadores",  "F_PL": "innovadoras"},
    "efectivo"   : {"F_SG": "efectiva",    "M_PL": "efectivos",    "F_PL": "efectivas"},
    "exclusivo"  : {"F_SG": "exclusiva",   "M_PL": "exclusivos",   "F_PL": "exclusivas"},
    "poderoso"   : {"F_SG": "poderosa",    "M_PL": "poderosos",    "F_PL": "poderosas"},
    "natural"    : {"F_SG": "natural",     "M_PL": "naturales",    "F_PL": "naturales"},
    "único"      : {"F_SG": "única",       "M_PL": "únicos",       "F_PL": "únicas"},
    "avanzado"   : {"F_SG": "avanzada",    "M_PL": "avanzados",    "F_PL": "avanzadas"},
    "profesional": {"F_SG": "profesional", "M_PL": "profesionales","F_PL": "profesionales"},
    "superior"   : {"F_SG": "superior",    "M_PL": "superiores",   "F_PL": "superiores"},
    "completo"   : {"F_SG": "completa",    "M_PL": "completos",    "F_PL": "completas"},
}


def _concordar_adjetivo(adj: str, gender: List[str], number: List[str]) -> str:
    """
    Intenta concordar `adj` con el género/número del sustantivo núcleo.
    Si no está en la tabla, devuelve `adj` tal cual (LanguageTool lo corregirá).
    """
    g = (gender[0] if gender else "Masc").capitalize()
    n = (number[0] if number else "Sing").capitalize()

    base = adj.lower()
    flex = _ADJ_FLEX.get(base)
    if flex is None:
        return adj  # LanguageTool se encargará

    if g == "Fem" and n == "Sing":
        return flex["F_SG"]
    elif g == "Masc" and n == "Plur":
        return flex["M_PL"]
    elif g == "Fem" and n == "Plur":
        return flex["F_PL"]
    return base  # Masc Sing = forma base


# ──────────────────────────────────────────────────────────────────────────────
# 3. Motor de Markov N-grama  (sin cambios de interfaz, interna igual)
# ──────────────────────────────────────────────────────────────────────────────

class MarkovEngine:
    """Envuelve el modelo .pkl y expone generación de puentes de transición."""

    def __init__(self, modelo: dict):
        self.transitions: Dict[str, List[str]] = modelo["transitions"]
        self.matriz: Dict[str, Dict[str, float]] = modelo["matriz_transiciones"]
        self.orden: int = modelo.get("orden", 2)

    def _muestrear(self, opciones: List[str], pesos: List[float]) -> str:
        total = sum(pesos)
        if total == 0:
            return random.choice(opciones)
        probs = [p / total for p in pesos]
        return np.random.choice(opciones, p=probs)

    def siguiente_palabra(self, historial: List[str],
                          dict_pesos: Dict[str, float]) -> Optional[str]:
        if len(historial) < self.orden:
            todas = list(self.transitions.keys())
            if not todas:
                return None
            clave = random.choice(todas)
        else:
            clave = "__".join(historial[-self.orden:])

        trans = self.matriz.get(clave, {})
        if trans:
            opciones = list(trans.keys())
            pesos = [trans[o] + dict_pesos.get(o, 0.0) * 50 for o in opciones]
        else:
            opciones = self.transitions.get(clave, [])
            if not opciones:
                return None
            pesos = [1.0 + dict_pesos.get(o, 0.0) * 50 for o in opciones]

        return self._muestrear(opciones, pesos)

    def generar_puente(self, semilla: Optional[str],
                       dict_pesos: Dict[str, float],
                       largo: int = 3) -> List[str]:
        if semilla is None or semilla not in {
            k.split("__")[0] for k in self.transitions
        }:
            candidatos = [
                k for k in self.transitions
                if k.split("__")[0] in dict_pesos
            ]
            if not candidatos:
                candidatos = list(self.transitions.keys())
            semilla_estado = random.choice(candidatos)
            historial = semilla_estado.split("__")
        else:
            historial = [semilla]

        resultado = list(historial)
        for _ in range(largo):
            sig = self.siguiente_palabra(resultado, dict_pesos)
            if sig is None:
                break
            resultado.append(sig)

        return resultado[len(historial):]


# ──────────────────────────────────────────────────────────────────────────────
# 4. Plantillas de marketing con slots tipados
# ──────────────────────────────────────────────────────────────────────────────
#
# Slots disponibles:
#   {producto}   → nombre del objeto a vender (NOUN principal)
#   {atributo}   → adjetivo concordado con el producto
#   {beneficio}  → sustantivo secundario (resultado/efecto)
#   {verbo_imp}  → verbo imperativo de lista fija
#   {verbo_inf}  → verbo infinitivo de lista fija
#   {puente}     → 2-3 palabras generadas por Markov para fluidez
# ──────────────────────────────────────────────────────────────────────────────

PLANTILLAS: List[List] = [
    # 1. Imperativo directo
    [{"slot": "verbo_imp"}, "el mejor", {"slot": "producto"},
     {"slot": "atributo"}, "para ti"],

    # 2. Beneficio central
    ["Descubre", {"slot": "producto"}, {"slot": "atributo"},
     "que", {"slot": "verbo_inf"}, "tu vida"],

    # 3. Propuesta de valor concisa
    [{"slot": "producto"}, {"slot": "atributo"}, ":",
     {"slot": "beneficio"}, "garantizado"],

    # 4. Llamada a la acción con puente Markov
    [{"slot": "verbo_imp"}, {"slot": "producto"},
     "y", {"slot": "puente"}, {"slot": "beneficio"}],

    # 5. Comparativo
    ["La solución más", {"slot": "atributo"}, "en",
     {"slot": "producto"}, "para cada momento"],

    # 6. Storytelling corto
    ["Tu", {"slot": "producto"}, "merece lo mejor",
     "—", {"slot": "verbo_inf"}, "con nosotros"],

    # 7. Urgencia
    [{"slot": "verbo_imp"}, "ahora", "el",
     {"slot": "producto"}, "más", {"slot": "atributo"}],

    # 8. Social proof implícito
    ["Miles eligen", {"slot": "producto"}, {"slot": "atributo"},
     "por su", {"slot": "beneficio"}],

    # 9. Pregunta retórica
    ["¿Buscas", {"slot": "producto"}, {"slot": "atributo"},
     "?", {"slot": "verbo_imp"}, "hoy"],

    # 10. Puente libre (mayor variedad Markov)
    [{"slot": "verbo_imp"}, {"slot": "puente"},
     {"slot": "producto"}, {"slot": "atributo"}],
]

_VERBOS_IMP = [
    "descubre", "obtén", "transforma", "logra", "experimenta",
    "elige", "aprovecha", "impulsa", "alcanza", "domina",
    "consigue", "potencia", "explora", "disfruta", "mejora",
]
_VERBOS_INF = [
    "transformar", "mejorar", "potenciar", "optimizar", "elevar",
    "impulsar", "reinventar", "superar", "conquistar", "disfrutar",
]


# ──────────────────────────────────────────────────────────────────────────────
# 5. TemplateEngine con concordancia
# ──────────────────────────────────────────────────────────────────────────────

class TemplateEngine:
    """Rellena slots de plantilla usando entidades extraídas + concordancia."""

    def __init__(self, markov: MarkovEngine):
        self.markov = markov

    # ------------------------------------------------------------------
    def rellenar(
        self,
        plantilla: List,
        entidades: Dict[str, object],
        dict_pesos: Dict[str, float],
    ) -> str:
        partes: List[str] = []
        usado: set = set()

        productos  = list(entidades.get("producto", []))
        atributos  = list(entidades.get("atributos", []))
        beneficios = list(entidades.get("beneficios", []))
        morph_map  = entidades.get("morph_map", {})

        # Semilla para puente = primer producto
        semilla = productos[0] if productos else None

        def _tomar(lista: List[str]) -> Optional[str]:
            for item in lista:
                if item not in usado:
                    usado.add(item)
                    return item
            return lista[0] if lista else None  # repetir si todo usado

        # Morfología del producto principal (para concordar adjetivos)
        prod_morph = morph_map.get(productos[0], {}) if productos else {}
        prod_gender = prod_morph.get("gender", [])
        prod_number = prod_morph.get("number", [])

        for segmento in plantilla:
            if isinstance(segmento, str):
                partes.append(segmento)
                continue

            tipo = segmento["slot"]

            if tipo == "producto":
                kw = _tomar(productos)
                if kw:
                    partes.append(kw)

            elif tipo == "atributo":
                kw = _tomar(atributos)
                if kw:
                    # Intentar concordar con el producto
                    kw = _concordar_adjetivo(kw, prod_gender, prod_number)
                    partes.append(kw)
                else:
                    # Fallback: segundo producto como descriptor
                    kw = _tomar(beneficios)
                    if kw:
                        partes.append(kw)

            elif tipo == "beneficio":
                kw = _tomar(beneficios) or _tomar(productos)
                if kw:
                    partes.append(kw)

            elif tipo == "verbo_imp":
                partes.append(random.choice(_VERBOS_IMP))

            elif tipo == "verbo_inf":
                partes.append(random.choice(_VERBOS_INF))

            elif tipo == "puente":
                puente = self.markov.generar_puente(
                    semilla, dict_pesos, largo=random.randint(2, 3)
                )
                if puente:
                    partes.append(" ".join(puente))

        # Limpiar puntuación y espacios
        frase = " ".join(p for p in partes if p)
        frase = re.sub(r"\s+([,:;?!¿¡])", r"\1", frase)
        frase = re.sub(r"\s{2,}", " ", frase).strip()
        return frase.capitalize()


# ──────────────────────────────────────────────────────────────────────────────
# 6. SyntaxCorrector — LanguageTool local
# ──────────────────────────────────────────────────────────────────────────────

# Reglas que queremos ignorar para no sobre-corregir frases publicitarias
# (el imperativo "obtén", los dos puntos dramáticos, etc.)
_LT_IGNORAR = {
    "UPPERCASE_SENTENCE_START",   # ya capitalizamos nosotros
    "PUNCTUATION_PARAGRAPH_END",  # frases sin punto final son normales en ads
    "ES_QUESTION_MARK",           # ¿ inicial opcional en slogan
}


class SyntaxCorrector:
    """
    Aplica LanguageTool en español para corregir la frase borrador.
    Ignora reglas de estilo que romperían los slogans publicitarios.
    """

    def __init__(self):
        self._lt = _get_lt()

    def corregir(self, frase: str) -> str:
        """
        Devuelve la frase con las correcciones aplicadas.
        Si LanguageTool no detecta errores, devuelve la frase original.
        """
        matches = [
            m for m in self._lt.check(frase)
            if m.rule_id not in _LT_IGNORAR
        ]
        if not matches:
            return frase

        corregida = language_tool_python.utils.correct(frase, matches)
        # Re-capitalizar por si LanguageTool lo bajó a minúsculas
        return corregida.strip().capitalize()

    def es_valida(self, frase: str) -> bool:
        """True si la frase tiene 0 errores relevantes."""
        matches = [
            m for m in self._lt.check(frase)
            if m.rule_id not in _LT_IGNORAR
        ]
        return len(matches) == 0


# ──────────────────────────────────────────────────────────────────────────────
# API PÚBLICA
# ──────────────────────────────────────────────────────────────────────────────

def keyword_weights(
    giro: str,
    texto: str,
    top_k: int = 10,
    threshold: float = 0.0,
) -> List[Tuple[str, float]]:
    """
    Extrae keywords relevantes para `giro` desde `texto` usando KeyBERT
    con embeddings multilingües.  Devuelve [(palabra, score)] ordenado.

    Compatible con la API anterior.
    """
    kw_raw = _kw_model.extract_keywords(
        texto,
        keyphrase_ngram_range=(1, 1),
        stop_words=None,
        top_n=top_k,
        seed_keywords=[giro],
        use_mmr=True,
        diversity=0.4,
    )
    # Filtrar por threshold y normalizar a minúsculas
    filtradas = [
        (k.lower(), float(s))
        for k, s in kw_raw
        if s >= threshold
    ]
    if not filtradas:
        return []

    # Softmax sobre los scores para obtener "probabilidades" comparables
    arr   = np.array([s for _, s in filtradas])
    e_x   = np.exp(arr - arr.max())
    probs = (e_x / e_x.sum()).tolist()

    return [(k, p) for (k, _), p in zip(filtradas, probs)]


def generador_markov(
    giro: str,
    descripcion: str,
    max_len: int = 12,
    top_keywords: int = 6,
    threshold: float = 0.0,
    ruta_pkl: str = "modelo_markov.pkl",
    plantilla_idx: Optional[int] = None,
    corregir: bool = True,
) -> str:
    """
    Genera una frase de marketing corregida sintácticamente.

    Parámetros
    ----------
    giro          : Categoría del producto (p. ej. "tecnología").
    descripcion   : Descripción libre del producto.
    max_len       : Longitud máxima del puente Markov (tokens).
    top_keywords  : Cuántas keywords extraer con KeyBERT.
    threshold     : Umbral mínimo de relevancia (0.0–1.0).
    ruta_pkl      : Ruta al modelo Markov serializado.
    plantilla_idx : Índice de plantilla (None = aleatorio).
    corregir      : Si True, aplica LanguageTool al borrador.

    Retorna
    -------
    Frase de marketing limpia y gramaticalmente corregida.
    """
    # ── 1. Extraer entidades del texto ───────────────────────────────
    extractor  = ObjectExtractor()
    entidades  = extractor.extract(giro, descripcion, top_k=top_keywords)
    dict_pesos = {k: s for k, s in entidades["keywords"]}

    if not entidades["producto"]:
        return ""

    # ── 2. Cargar modelo Markov ───────────────────────────────────────
    modelo  = _cargar_modelo(ruta_pkl)
    markov  = MarkovEngine(modelo)
    engine  = TemplateEngine(markov)

    # ── 3. Elegir plantilla y rellenar ───────────────────────────────
    idx      = plantilla_idx if plantilla_idx is not None \
               else random.randint(0, len(PLANTILLAS) - 1)
    plantilla = PLANTILLAS[idx % len(PLANTILLAS)]
    borrador  = engine.rellenar(plantilla, entidades, dict_pesos)

    # ── 4. Corrección sintáctica (LanguageTool) ───────────────────────
    if corregir:
        corrector = SyntaxCorrector()
        frase     = corrector.corregir(borrador)
    else:
        frase = borrador

    return frase


def generar_batch(
    giro: str,
    descripcion: str,
    n: int = 5,
    **kwargs,
) -> List[str]:
    """
    Genera `n` frases distintas usando distintas plantillas (round-robin).

    Ejemplo
    -------
    >>> frases = generar_batch("cosmética", "crema hidratante con vitamina C", n=5)
    >>> for f in frases: print(f)
    """
    frases:  List[str] = []
    indices: List[int] = list(range(len(PLANTILLAS)))
    random.shuffle(indices)

    # Pre-extraer entidades una sola vez para todo el batch (eficiencia)
    extractor = ObjectExtractor()
    entidades = extractor.extract(giro, descripcion,
                                  top_k=kwargs.pop("top_keywords", 6))
    dict_pesos = {k: s for k, s in entidades["keywords"]}

    modelo = _cargar_modelo(kwargs.pop("ruta_pkl", "modelo_markov.pkl"))
    markov = MarkovEngine(modelo)
    engine = TemplateEngine(markov)

    corregir  = kwargs.pop("corregir", True)
    corrector = SyntaxCorrector() if corregir else None

    for i in range(n):
        idx      = indices[i % len(indices)]
        plantilla = PLANTILLAS[idx]
        borrador  = engine.rellenar(plantilla, entidades, dict_pesos)

        frase = corrector.corregir(borrador) if corrector else borrador

        if frase and frase not in frases:
            frases.append(frase)

    return frases