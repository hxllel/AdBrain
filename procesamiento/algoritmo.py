from sentence_transformers import SentenceTransformer
from sklearn.metrics.pairwise import cosine_similarity
import numpy as np
import re
import random

model = SentenceTransformer("all-MiniLM-L6-v2")

STOPWORDS = {
    "de", "la", "el", "en", "y", "a", "los", "las", "un", "una",
    "con", "del", "al", "se", "que", "para", "por", "su", "es",
    "the", "a", "an", "of", "in", "and", "to", "for", "with",
    "is", "are", "that", "this", "it", "its", "on", "at",
}

def tokenize(text: str) -> list[str]:
    words = re.findall(r"\b[a-zA-ZáéíóúñüÁÉÍÓÚÑÜ]+\b", text.lower())
    return [w for w in words if w not in STOPWORDS and len(w) > 2]


def keyword_weights(x: str, y: str, top_k: int = 10, threshold: float = 0.0) -> list[tuple[str, float]]:
    """
    Devuelve las palabras más importantes de `y` según el giro de `x`.

    Args:
        x: Descripción del giro de la empresa.
        y: Descripción del producto.
        top_k: Máximo de palabras a devolver.
        threshold: Score mínimo para incluir una palabra (0.0 = sin filtro).

    Returns:
        Lista de (palabra, score) ordenada de mayor a menor.
    """
    # Embedding semántico del giro
    x_vec = model.encode([x])                      # shape (1, D)

    # Tokens del producto
    tokens = tokenize(y)
    if not tokens:
        return []

    # Cada token en su contexto dentro de y
    # Opción A: embed token aislado (rápido)
    # token_vecs = model.encode(tokens)
    
    # Opción B: embed el token dentro de la oración de y (más preciso)
    contexts = [f"{y} [SEP] {t}" for t in tokens]
    token_vecs = model.encode(contexts)            # shape (N, D)

    # Similitud coseno de cada token contra x
    scores = cosine_similarity(token_vecs, x_vec).flatten()  # shape (N,)

    # Deduplicar: si un token aparece varias veces, conservar el mayor score
    seen: dict[str, float] = {}
    for token, score in zip(tokens, scores):
        if token not in seen or score > seen[token]:
            seen[token] = float(score)

    # Filtrar + ordenar
    ranked = sorted(
        [(w, s) for w, s in seen.items() if s >= threshold],
        key=lambda t: t[1],
        reverse=True,
    )
    return ranked[:top_k]

def elegir_varias_palabras(palabras, n=2):
    words = [w for w, _ in palabras]
    weights = np.array([s for _, s in palabras])
    weights = weights / weights.sum()

    seleccion = random.choices(words, weights=weights, k=n)
    return " y ".join(set(seleccion))  # evita duplicados


def frases(palabras):
    
    atributos = [
    "especial", "único", "perfecto", "ideal", "irresistible",
    "auténtico", "diferente", "inolvidable"
    ]

    momentos = [
    "hoy", "ahora", "en este momento", "cuando quieras",
    "en cualquier ocasión"
    ]

    resultados = [
    "marcar la diferencia", "sorprender", "destacar",
    "hacerlo memorable", "dejar huella"
    ]

    acciones = [
    "elige", "descubre", "consigue", "encuentra", "lleva contigo"
    ]

# FRASES PRINCIPALES 1
    principal_1 = [
    "Haz de cada detalle algo {atributo} con {objeto}",
    "Convierte cualquier momento en algo {atributo} con {objeto}",
    "Encuentra eso que lo hace {atributo} con {objeto}",
    "Dale un toque {atributo} a tu día con {objeto}",
    "Lo que necesitas para algo {atributo} es {objeto}",
    "Pequeños detalles, grandes cosas {atributo} con {objeto}",
    "Eleva lo cotidiano a algo {atributo} con {objeto}",
    "Un toque {atributo} para cada ocasión con {objeto}"
    ]

    # FRASES PRINCIPALES 2
    principal_2 = [
    "perfecto para {resultado}",
    "pensado para {resultado}",
    "hecho para {resultado}",
    "ideal para {resultado}",
    "listo para {resultado}",
    "diseñado para {resultado}",
    "creado para {resultado}"
    ]

    # FRASES PRINCIPALES 3
    principal_3 = [
    "Transforma tu experiencia con {objeto}",
    "La calidad que mereces en {objeto}",
    "Eso que siempre buscaste es {objeto}",
    "Innova con {objeto}, destaca del resto",
    "Tu mejor versión comienza con {objeto}",
    "Lujo accesible, descúbrelo en {objeto}",
    "Cambia tu perspectiva con {objeto}",
    "Vive diferente, elige {objeto}",
    "Donde la calidad y el estilo se encuentran en {objeto}",
    "Redescubre lo que amas con {objeto}",
    "El secreto del éxito está en {objeto}",
    "Máxima satisfacción garantizada con {objeto}",
    "Revoluciona tu rutina con {objeto}",
    "Belleza en cada detalle de {objeto}",
    "La inversión perfecta es {objeto}"
    ]

    # FOOTERS (más tipo call-to-action)
    footers = [
    "Hazlo tuyo {momento} con {objeto}",
    "Es momento de {accion} con {objeto}",
    "No esperes más",
    "Haz que pase {momento} con {objeto}",
    "Atrévete a {accion} con {objeto}",
    "Empieza {momento} con {objeto}",
    "Dale ese toque hoy"
    ]
    p1 = random.choice(principal_1)
    p2 = random.choice(principal_2)
    p3 = random.choice(principal_3)
    f = random.choice(footers)
    objeto = elegir_varias_palabras(palabras, n=2)

    frase = [
        p1.format(
            atributo=random.choice(atributos),
            objeto=objeto
        ),
        p2.format(
            resultado=random.choice(resultados),
            objeto=objeto
        ),
        p3.format(
            objeto=objeto
        ),
        f.format(
            momento=random.choice(momentos),
            accion=random.choice(acciones),
            objeto=objeto
        )
    ]

    print("Frase generada:", frase)
    return frase