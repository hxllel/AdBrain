"""
entrenar_markov.py
==================
Entrena una cadena de Markov de ORDEN N (por defecto trigramas, N=2)
y guarda el modelo en .pkl.

Cambios respecto a la versión original
---------------------------------------
- Estado = tupla de N palabras (trigrama por defecto).
- MatrizEvolutiva usa claves compuestas "w1__w2" en lugar de palabra simple.
- guardar_modelo incluye el campo `orden` para que el generador lo lea.
- load_csv_robust sigue igual (robusto ante CSV mal formados).
"""

from os import path
import re
import json
import pickle
import argparse
import numpy as np
import pandas as pd
from collections import defaultdict
from typing import List, Dict, Tuple


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def tokenize(text: str) -> List[str]:
    """Tokeniza texto a minúsculas, conservando caracteres hispanohablantes."""
    words = re.findall(r"\b[a-zA-ZáéíóúñüÁÉÍÓÚÑÜ]+\b", text.lower())
    return [w for w in words if len(w) > 1]


def estado_key(estado: Tuple[str, ...]) -> str:
    """Convierte una tupla de estado en clave de string para dicts/JSON."""
    return "__".join(estado)


# ---------------------------------------------------------------------------
# Matriz Evolutiva  (compatible con estados N-gramas)
# ---------------------------------------------------------------------------

class MatrizEvolutiva:
    """
    Matriz de transiciones que evoluciona dinámicamente según la calidad
    de las generaciones.  Soporta claves compuestas (N-gramas).
    """

    def __init__(self):
        self.matriz_transiciones: Dict[str, Dict[str, float]] = defaultdict(
            lambda: defaultdict(float)
        )
        self.matriz_frecuencias: Dict[str, Dict[str, int]] = defaultdict(
            lambda: defaultdict(int)
        )
        self.fitness_history: List[float] = []
        self.generacion_counter: int = 0

    # ------------------------------------------------------------------
    def agregar_transicion(self, estado: str, palabra_siguiente: str,
                           peso: float = 1.0) -> None:
        """estado puede ser una clave simple o compuesta ("w1__w2")."""
        self.matriz_transiciones[estado][palabra_siguiente] += peso
        self.matriz_frecuencias[estado][palabra_siguiente] += 1

    # ------------------------------------------------------------------
    def normalizar_matriz(self) -> None:
        """Normaliza cada fila para que los pesos sumen 1."""
        for estado in self.matriz_transiciones:
            total = sum(self.matriz_transiciones[estado].values())
            if total > 0:
                for sig in self.matriz_transiciones[estado]:
                    self.matriz_transiciones[estado][sig] /= total

    # ------------------------------------------------------------------
    def evolucionar_pesos(self, fitness_score: float,
                          palabras_usadas: List[str],
                          orden: int = 2) -> None:
        """Refuerza las transiciones que aparecieron en una generación de calidad."""
        factor = 1.0 + (fitness_score * 0.5)
        for i in range(len(palabras_usadas) - orden):
            estado = estado_key(tuple(palabras_usadas[i:i + orden]))
            siguiente = palabras_usadas[i + orden]
            self.matriz_transiciones[estado][siguiente] *= factor
        self.fitness_history.append(fitness_score)
        self.generacion_counter += 1

    # ------------------------------------------------------------------
    def obtener_transiciones_ponderadas(self, estado: str) -> Dict[str, float]:
        return dict(self.matriz_transiciones.get(estado, {}))

    # ------------------------------------------------------------------
    def guardar_json(self, ruta: str = "pesos_transiciones.json") -> None:
        self.normalizar_matriz()
        datos = {k: dict(v) for k, v in self.matriz_transiciones.items()}
        with open(ruta, "w", encoding="utf-8") as f:
            json.dump(datos, f, ensure_ascii=False, indent=2)
        print(f"[✓] Pesos JSON guardados en '{ruta}'")


# ---------------------------------------------------------------------------
# Entrenamiento
# ---------------------------------------------------------------------------

def entrenar(corpus: List[str], orden: int = 2) -> tuple:
    """
    Recorre el corpus y construye:
      - transitions       : dict[tuple[str] -> list[str]]   cadena N-grama
      - matriz_evolutiva  : MatrizEvolutiva normalizada

    orden=2 → trigramas (estado = 2 palabras, predice la 3ª).
    orden=1 → bigramas  (comportamiento original).

    Devuelve (transitions, matriz_evolutiva, orden).
    """
    transitions: Dict[Tuple, List[str]] = defaultdict(list)
    matriz_evolutiva = MatrizEvolutiva()

    print(f"[→] Entrenando con {len(corpus)} frases (orden={orden})...")
    for frase in corpus:
        palabras = tokenize(frase)
        if len(palabras) <= orden:
            continue  # frase demasiado corta para este orden
        for i in range(len(palabras) - orden):
            estado = tuple(palabras[i:i + orden])
            siguiente = palabras[i + orden]
            transitions[estado].append(siguiente)
            matriz_evolutiva.agregar_transicion(estado_key(estado), siguiente, peso=1.0)

    matriz_evolutiva.normalizar_matriz()
    print(f"[✓] Entrenamiento completo. Estados únicos: {len(transitions)}")
    return dict(transitions), matriz_evolutiva, orden


# ---------------------------------------------------------------------------
# Guardado del modelo
# ---------------------------------------------------------------------------

def guardar_modelo(transitions: dict, matriz_evolutiva: MatrizEvolutiva,
                   corpus: List[str], orden: int, ruta_pkl: str) -> None:
    """Serializa el modelo en un archivo .pkl."""
    # Convertir claves tuple a string para serialización limpia
    transitions_serializable = {
        estado_key(k): v for k, v in transitions.items()
    }
    modelo = {
        "transitions": transitions_serializable,
        "matriz_transiciones": {
            k: dict(v)
            for k, v in matriz_evolutiva.matriz_transiciones.items()
        },
        "orden": orden,
        "corpus_muestra": corpus[:200],
    }
    with open(ruta_pkl, "wb") as f:
        pickle.dump(modelo, f)
    print(f"[✓] Modelo guardado en '{ruta_pkl}' (orden={orden})")


# ---------------------------------------------------------------------------
# CLI
# ---------------------------------------------------------------------------

def main():
    parser = argparse.ArgumentParser(
        description="Entrena cadena de Markov N-grama y guarda modelo .pkl"
    )
    parser.add_argument("--csv",     default="salida.txt",        help="Ruta al CSV de corpus")
    parser.add_argument("--columna", default="sentence",          help="Columna con texto")
    parser.add_argument("--salida",  default="modelo_markov.pkl", help="Ruta de salida .pkl")
    parser.add_argument("--orden",   default=2, type=int,         help="Orden N (default=2 → trigramas)")
    parser.add_argument("--json",    default="",                  help="(Opcional) Exportar también a JSON")
    args = parser.parse_args()

    # ------------------------------------------------------------------
    # Cargar corpus (robusto frente a CSV mal formado / archivos planos)
    # ------------------------------------------------------------------
    def load_csv_robust(path_archivo: str) -> pd.DataFrame:
        with open(path_archivo, "r", encoding="utf-8-sig") as f:
            lineas = [line.strip() for line in f if line.strip()]
        if not lineas:
            raise ValueError("Archivo vacío")
        encabezado = lineas[0]
        frases = lineas[1:]
        return pd.DataFrame({encabezado: frases})

    df = load_csv_robust(args.csv)
    print(df.columns.tolist())
    corpus: List[str] = df[args.columna].dropna().astype(str).tolist()
    print(f"[→] {len(corpus)} frases cargadas desde '{args.csv}' (columna '{args.columna}')")

    # Entrenar
    transitions, matriz_evolutiva, orden = entrenar(corpus, orden=args.orden)

    # Guardar .pkl
    guardar_modelo(transitions, matriz_evolutiva, corpus, orden, args.salida)

    # (Opcional) exportar JSON legible
    if args.json:
        matriz_evolutiva.guardar_json(args.json)


if __name__ == "__main__":
    main()