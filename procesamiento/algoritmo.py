import spacy
from sentence_transformers import SentenceTransformer
from sklearn.metrics.pairwise import cosine_similarity
import numpy as np
import re
import random
from collections import defaultdict

# Cargamos el modelo de lenguaje de spaCy
nlp = spacy.load("es_core_news_sm", disable=["ner", "parser"])
model = SentenceTransformer("all-MiniLM-L6-v2")

STOPWORDS = {"de", "la", "el", "en", "y", "a", "los", "las", "un", "una", "con", "del", "al", "se", "que", "para", "por", "su", "es"}

def tokenize(text: str) -> list[str]:
    words = re.findall(r"\b[a-zA-ZáéíóúñüÁÉÍÓÚÑÜ]+\b", text.lower())
    return [w for w in words if len(w) > 1]

class GeneradorMarkov:
    def __init__(self):
        # Usamos el corpus extendido genérico
        self.corpus = [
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
        self.transitions = defaultdict(list)
        self._entrenar()

    def _entrenar(self):
        for frase in self.corpus:
            palabras = tokenize(frase)
            for i in range(len(palabras) - 1):
                self.transitions[palabras[i]].append(palabras[i+1])

    def generar_texto(self, word_weights, max_len=10):
        """Genera texto inyectando forzosamente las keywords principales"""
        # 1. Obtenemos las 2 keywords con más peso
        top_keywords = [w for w, p in sorted(word_weights, key=lambda x: x[1], reverse=True)[:2]]
        
        # 2. Elegimos una keyword para empezar (aunque no esté en el corpus)
        curr_word = random.choice(top_keywords)
        frase = [curr_word]

        for _ in range(max_len - 1):
            opciones = self.transitions.get(curr_word)
            
            # 3. Si la keyword es nueva y no tiene transiciones, 
            # la conectamos con una palabra aleatoria del corpus para que la frase siga
            if not opciones:
                # Buscamos palabras que suelen iniciar frases o una al azar
                curr_word = random.choice(list(self.transitions.keys()))
                frase.append(curr_word)
                continue
            
            # 4. Elegir siguiente palabra con influencia de las demás keywords
            pesos_opciones = []
            dict_weights = dict(word_weights)
            
            for opt in opciones:
                # Si la opción es otra de nuestras keywords, le damos mucha prioridad
                peso = 1.0 + (dict_weights.get(opt, 0) * 50) 
                pesos_opciones.append(peso)
            
            sum_pesos = sum(pesos_opciones)
            probs = [p / sum_pesos for p in pesos_opciones]
            
            curr_word = np.random.choice(opciones, p=probs)
            frase.append(curr_word)

        return " ".join(frase).capitalize()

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

def ejecutar(giro, descripcion, threshold=0.0):
    pesos = keyword_weights(giro, descripcion, threshold=threshold)
    if not pesos:
        return {"error": "No se detectaron palabras clave."}

    generador = GeneradorMarkov()
    resultado = generador.generar_texto(pesos, max_len=10)
    
    return {
        "Keywords_Detectadas": [w for w, p in pesos[:3]],
        "Frase_Generada": resultado
    }

