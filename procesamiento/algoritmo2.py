
import json
import os
import spacy
from sentence_transformers import SentenceTransformer
from sklearn.metrics.pairwise import cosine_similarity
import numpy as np
import re
import random
from collections import defaultdict
from typing import List, Tuple, Dict
import pandas as pd
# Cargamos el modelo de lenguaje de spaCy
nlp = spacy.load("es_core_news_sm", disable=["ner", "parser"])
model = SentenceTransformer("all-MiniLM-L6-v2")

STOPWORDS = {"de", "la", "el", "en", "y", "a", "los", "las", "un", "una", "con", "del", "al", "se", "que", "para", "por", "su", "es"}

class MatrizEvolutiva:
    """Matriz de transiciones que evoluciona dinámicamente según la calidad de generaciones"""
    def __init__(self):
        self.matriz_transiciones = defaultdict(lambda: defaultdict(float))
        self.matriz_frecuencias = defaultdict(lambda: defaultdict(int))
        self.historial_generaciones = []
        self.generacion_counter = 0
        self.fitness_history = []
    
    def agregar_transicion(self, palabra_anterior: str, palabra_siguiente: str, peso: float = 1.0):
        """Agrega una transición con peso evolutivo"""
        self.matriz_transiciones[palabra_anterior][palabra_siguiente] += peso
        self.matriz_frecuencias[palabra_anterior][palabra_siguiente] += 1
    
    def obtener_transiciones_ponderadas(self, palabra: str) -> Dict[str, float]:
        """Obtiene transiciones ponderadas por evolución"""
        if palabra not in self.matriz_transiciones:
            return {}
        return dict(self.matriz_transiciones[palabra])
    
    def evolucionar_pesos(self, fitness_score: float, palabras_usadas: List[str]):
        """Evoluciona los pesos según la calidad de la generación"""
        factor_evolución = 1.0 + (fitness_score * 0.5)  # Evoluciona entre 1.0 y 1.5
        
        for i in range(len(palabras_usadas) - 1):
            palabra_ant = palabras_usadas[i]
            palabra_sig = palabras_usadas[i + 1]
            self.matriz_transiciones[palabra_ant][palabra_sig] *= factor_evolución
        
        self.fitness_history.append(fitness_score)
        self.generacion_counter += 1
    
    def normalizar_matriz(self):
        """Normaliza los pesos para mantener estabilidad numérica"""
        for palabra_ant in self.matriz_transiciones:
            total = sum(self.matriz_transiciones[palabra_ant].values())
            if total > 0:
                for palabra_sig in self.matriz_transiciones[palabra_ant]:
                    self.matriz_transiciones[palabra_ant][palabra_sig] /= total
    
    def guardar_pesos_transiciones(self, ruta: str = "pesos_transiciones.json") -> None:
        """Guarda los pesos de transiciones normalizados en un JSON"""
        self.normalizar_matriz()
        datos = {
            palabra_ant: dict(transiciones)
            for palabra_ant, transiciones in self.matriz_transiciones.items()
        }
        with open(ruta, "w", encoding="utf-8") as f:
            json.dump(datos, f, ensure_ascii=False, indent=2)

    def cargar_pesos_transiciones(self, ruta: str = "pesos_transiciones.json") -> None:
        """Carga los pesos de transiciones desde un JSON para usar en generación."""
        with open(ruta, "r", encoding="utf-8") as f:
            datos = json.load(f)

        self.matriz_transiciones = defaultdict(lambda: defaultdict(float))
        for palabra_ant, transiciones in datos.items():
            for palabra_sig, peso in transiciones.items():
                self.matriz_transiciones[palabra_ant][palabra_sig] = float(peso)


def tokenize(text: str) -> list[str]:
    words = re.findall(r"\b[a-zA-ZáéíóúñüÁÉÍÓÚÑÜ]+\b", text.lower())
    return [w for w in words if len(w) > 1]

def evaluar_calidad_texto(texto: str, keywords_objetivo: List[str], corpus: List[str]) -> float:
    """Evalúa la calidad de un texto generado"""
    puntuacion = 0.0
    palabras_texto = set(tokenize(texto))
    
    # 1. Penalización por repetición
    palabras_lista = tokenize(texto)
    repeticiones = 1.0 - (len(set(palabras_lista)) / max(len(palabras_lista), 1)) * 0.3
    puntuacion += repeticiones * 0.2
    
    # 2. Bonus por inclusión de keywords
    keywords_presentes = sum(1 for kw in keywords_objetivo if kw in palabras_texto)
    puntuacion += (keywords_presentes / max(len(keywords_objetivo), 1)) * 0.4
    
    # 3. Similitud con corpus existente
    if corpus:
        texto_vec = model.encode([texto])
        corpus_vecs = model.encode(corpus[:10])  # Limitamos para eficiencia
        similarity = np.max(cosine_similarity(texto_vec, corpus_vecs))
        puntuacion += similarity * 0.4
    
    return min(max(puntuacion, 0.0), 1.0)

class GeneradorMarkov:
    def __init__(self, archivo_csv: str = "salida.csv", columna: str = "sentence", ruta_pesos_json: str = "pesos_transiciones.json"):        # Corpus genérico para generación

        df = pd.read_csv(archivo_csv)

        # Convertir la columna en lista de strings
        self.corpus = df[columna].dropna().astype(str).tolist()

        self.ruta_pesos_json = ruta_pesos_json
        self.matriz_evolutiva = MatrizEvolutiva()
        self.transitions = defaultdict(list)

        if os.path.exists(self.ruta_pesos_json):
            self._cargar_pesos()
        else:
            self._entrenar()
    
    def _entrenar(self):
        """Entrena tanto la matriz clásica como la evolutiva"""
        print("Entrenando matrices de Markov y evolutiva...")
        for frase in self.corpus:
            palabras = tokenize(frase)
            for i in range(len(palabras) - 1):
                self.transitions[palabras[i]].append(palabras[i+1])
                # Agregar a la matriz evolutiva con peso inicial
                self.matriz_evolutiva.agregar_transicion(palabras[i], palabras[i+1], peso=1.0)
        
        self.matriz_evolutiva.normalizar_matriz()
        self.matriz_evolutiva.guardar_pesos_transiciones(self.ruta_pesos_json)

    def _cargar_pesos(self):
        """Carga los pesos desde JSON para evitar reentrenar."""
        self.matriz_evolutiva.cargar_pesos_transiciones(self.ruta_pesos_json)
        for palabra_ant, transiciones in self.matriz_evolutiva.matriz_transiciones.items():
            for palabra_sig in transiciones:
                self.transitions[palabra_ant].append(palabra_sig)
    
    def generar_texto_evolutivo(self, word_weights: List[Tuple[str, float]], 
                               max_len: int = 10, iteraciones: int = 3) -> Dict:
        """Genera texto usando matriz evolutiva con múltiples iteraciones para mejorar"""
        top_keywords = [w for w, p in sorted(word_weights, key=lambda x: x[1], reverse=True)[:2]]
        mejores_generaciones = []
        
        for iteracion in range(iteraciones):
            curr_word = random.choice(top_keywords)
            frase = [curr_word]
            
            for _ in range(max_len - 1):
                # 1. Obtener transiciones de la matriz evolutiva
                trans_evolutivas = self.matriz_evolutiva.obtener_transiciones_ponderadas(curr_word)
                
                # 2. Si no hay transiciones evolutivas, usar matriz de Markov clásica
                if not trans_evolutivas:
                    opciones = self.transitions.get(curr_word, [])
                    if not opciones:
                        curr_word = random.choice(list(self.transitions.keys()))
                        frase.append(curr_word)
                        continue
                else:
                    opciones = list(trans_evolutivas.keys())
                
                # 3. Calcular pesos considerando keywords
                pesos_opciones = []
                dict_weights = dict(word_weights)
                
                for opt in opciones:
                    peso_base = 1.0
                    if opt in trans_evolutivas:
                        peso_base = trans_evolutivas[opt]
                    
                    # Keywords con mayor prioridad
                    peso = peso_base + (dict_weights.get(opt, 0) * 50)
                    pesos_opciones.append(peso)
                
                sum_pesos = sum(pesos_opciones)
                probs = [p / sum_pesos for p in pesos_opciones]
                
                curr_word = np.random.choice(opciones, p=probs)
                frase.append(curr_word)
            
            # Evaluar calidad de la generación
            texto_generado = " ".join(frase).capitalize()
            fitness = evaluar_calidad_texto(texto_generado, top_keywords, self.corpus)
            
            # Evolucionar pesos según calidad
            self.matriz_evolutiva.evolucionar_pesos(fitness, frase)
            
            mejores_generaciones.append({
                "texto": texto_generado,
                "fitness": fitness,
                "iteracion": iteracion + 1
            })
        
        # Retornar la mejor generación
        mejor = max(mejores_generaciones, key=lambda x: x["fitness"])
        
        return {
            "texto": mejor["texto"],
            "fitness": mejor["fitness"],
            "iteracion_ganadora": mejor["iteracion"],
            "todas_generaciones": mejores_generaciones
        }

    def generar_texto(self, word_weights: List[Tuple[str, float]], max_len: int = 10) -> str:
        """Método compatible con la API anterior"""
        resultado = self.generar_texto_evolutivo(word_weights, max_len, iteraciones=1)
        return resultado["texto"]

def keyword_weights(giro, texto, top_k=10, threshold=0.0, **kwargs):
    x_vec = model.encode([giro])
    doc = nlp(texto)
    # Importante: aquí obtenemos las palabras reales de la descripción
    tokens = [t.text.lower() for t in doc if t.pos_ in ["NOUN", "ADJ"] and len(t.text) > 2]
    
    if not tokens: return []
    
    token_vecs = model.encode([f"{giro} {t}" for t in tokens])
    scores = cosine_similarity(token_vecs, x_vec).flatten()
    
    seen = {}
    for t, s in zip(tokens, scores):
        if s >= threshold:
            if t not in seen or s > seen[t]: 
                seen[t] = float(s)
    
    if not seen: return []
    ranked = sorted(seen.items(), key=lambda x: x[1], reverse=True)[:top_k]
    words, scores = zip(*ranked)
    e_x = np.exp(np.array(scores) - np.max(scores))
    probs = e_x / e_x.sum()
    return list(zip(words, probs))

def ejecutar(giro: str, descripcion: str, threshold: float = 0.0, modo_evolutivo: bool = True) -> Dict:
    """
    Ejecuta la generación de texto con matrices evolutivas.
    
    Args:
        giro: Categoría o giro del producto
        descripcion: Descripción del producto
        threshold: Umbral de similitud mínima
        modo_evolutivo: Si True, usa matrices evolutivas con múltiples iteraciones
    
    Returns:
        Diccionario con resultados y estadísticas
    """
    pesos = keyword_weights(giro, descripcion, threshold=threshold)
    if not pesos:
        return {"error": "No se detectaron palabras clave."}

    generador = GeneradorMarkov()
    
    if modo_evolutivo:
        # Usar generación evolutiva (3 iteraciones)
        resultado = generador.generar_texto_evolutivo(pesos, max_len=10, iteraciones=3)
        estadisticas = generador.matriz_evolutiva.obtener_estadisticas()
        
        return {
            "Keywords_Detectadas": [w for w, p in pesos[:3]],
            "Frase_Generada": resultado["texto"],
            "Fitness_Score": resultado["fitness"],
            "Iteracion_Ganadora": resultado["iteracion_ganadora"],
            "Alternativas_Generadas": [
                {"texto": gen["texto"], "fitness": gen["fitness"]} 
                for gen in resultado["todas_generaciones"]
            ],
            "Estadisticas_Evolutivas": estadisticas
        }
    else:
        # Modo clásico para compatibilidad
        resultado = generador.generar_texto(pesos, max_len=10)
        return {
            "Keywords_Detectadas": [w for w, p in pesos[:3]],
            "Frase_Generada": resultado
        }