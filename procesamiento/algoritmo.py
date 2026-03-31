from sentence_transformers import SentenceTransformer
from sklearn.metrics.pairwise import cosine_similarity
import numpy as np
import re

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