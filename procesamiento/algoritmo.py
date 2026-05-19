import spacy
from sentence_transformers import SentenceTransformer
from sklearn.metrics.pairwise import cosine_similarity
import numpy as np
import re
import random
from collections import defaultdict
from typing import List, Tuple, Dict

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
    
    def obtener_estadisticas(self) -> Dict:
        """Retorna estadísticas de evolución"""
        avg_fitness = np.mean(self.fitness_history) if self.fitness_history else 0
        return {
            "generaciones": self.generacion_counter,
            "fitness_promedio": float(avg_fitness),
            "transiciones_unicas": len(self.matriz_transiciones)
        }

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
    def __init__(self, corpus: List[str] = None):
        # Corpus genérico para generación
        self.corpus = corpus or [
    "No es solo un producto es una declaración de estilo profesional",
    "La pieza que faltaba en tu rutina diaria de entrenamiento",
    "Redefine lo que conoces sobre excelencia y rendimiento puro",
    "Lleva tu experiencia al siguiente nivel con innovación constante",
    "Diseñado para quienes no aceptan menos que la perfección absoluta",
    "El secreto mejor guardado de los expertos en alto rendimiento",
    "Donde la innovación se encuentra con el estilo y la fuerza",
    "Tu búsqueda termina aquí con resultados garantizados hoy",
    "Siente la diferencia desde el primer segundo de uso",
    "Un estándar totalmente nuevo para tu bienestar y salud",
    "La solución llega de la mano de tecnología avanzada",
    "Todo lo que necesitas es potencia y resistencia en cada paso",
    "Aprovecha el poder de la suplementación inteligente y pesas",
    "Entrena con intensidad usando herramientas de acero y calidad",
    "Mejora tu enfoque con productos diseñados por profesionales",
    "La versatilidad que buscas para simplificar tu vida cotidiana",
    "Descubre un mundo de posibilidades con tecnología de punta",
    "Calidad premium en cada detalle para resultados excepcionales",
    "El equilibrio perfecto entre elegancia y funcionalidad moderna",
    "Maximiza tu potencial con herramientas de alta precisión",
    "Creado para resistir el paso del tiempo y el uso intenso",
    "La evolución natural de tus herramientas de trabajo diario",
    "Un diseño ergonómico que se adapta a tu forma de vida",
    "Innovación que transforma tu manera de ver el mundo",
    "Rendimiento superior garantizado por estándares de calidad internacional",
    "La opción preferida por quienes buscan eficiencia y rapidez",
    "Un toque de distinción para tus proyectos más ambiciosos",
    "Soluciones inteligentes para desafíos de la vida moderna",
    "Siente la potencia de un diseño pensado para ganar",
    "La comodidad que mereces con la durabilidad que necesitas",
    "Tu aliado estratégico en cada meta que te propongas",
    "Excelencia en materiales para un acabado realmente profesional",
    "Rompe los límites con un desempeño fuera de serie",
    "La combinación ideal de tradición y tecnología de vanguardia",
    "Optimiza cada proceso con la ayuda de expertos",
    "Seguridad y confianza en cada uso para tu tranquilidad",
    "Un producto versátil para personas con un ritmo exigente",
    "Lidera el cambio con herramientas que marcan la diferencia",
    "Estética refinada que no sacrifica la potencia del motor",
    "El siguiente paso en la evolución de tu cuidado personal",
    "Resistencia comprobada en las condiciones más difíciles del entorno",
    "Simplifica tus tareas con un diseño intuitivo y eficaz",
    "La mejor inversión para un futuro lleno de éxitos",
    "Sostenibilidad y estilo unidos en un solo concepto innovador",
    "Alcanza la cima de tu rendimiento con apoyo especializado",
    "Descubre la potencia oculta detrás de una apariencia elegante",
    "Precisión absoluta para quienes cuidan hasta el último detalle",
    "La herramienta definitiva para transformar tu entorno actual",
    "Calidad que se siente al tacto desde el primer momento",
    "Un diseño compacto con una fuerza sorprendente y audaz",
    "La respuesta que esperabas para tus necesidades más urgentes",
    "Flexibilidad total para adaptarse a cualquier situación o reto",
    "Un mundo de eficiencia al alcance de tu mano",
    "Marca tendencia con un estilo que define tu personalidad",
    "El compromiso con la calidad es nuestra razón de ser",
    "Rendimiento constante que nunca te deja a mitad de camino",
    "Una experiencia sensorial completa diseñada para sorprenderte hoy",
    "La armonía perfecta entre ingeniería avanzada y arte visual",
    "Supera tus propias expectativas con un soporte de confianza",
    "Fiabilidad total en cada componente para un uso prolongado",
    "La clave del éxito reside en elegir las mejores herramientas",
    "Transforma lo ordinario en algo extraordinario con un clic",
    "Diseño de vanguardia que anticipa las necesidades del mañana",
    "Potencia tu creatividad con elementos de alta gama profesional",
    "La solución definitiva para optimizar tu tiempo y esfuerzo"
        ]
        self.matriz_evolutiva = MatrizEvolutiva()
        self.transitions = defaultdict(list)
        self._entrenar()
    
    def _entrenar(self):
        """Entrena tanto la matriz clásica como la evolutiva"""
        for frase in self.corpus:
            palabras = tokenize(frase)
            for i in range(len(palabras) - 1):
                self.transitions[palabras[i]].append(palabras[i+1])
                # Agregar a la matriz evolutiva con peso inicial
                self.matriz_evolutiva.agregar_transicion(palabras[i], palabras[i+1], peso=1.0)
        
        self.matriz_evolutiva.normalizar_matriz()
    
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

