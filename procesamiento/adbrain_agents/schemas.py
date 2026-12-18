"""Salidas estructuradas que devuelve cada agente."""

from __future__ import annotations

from pydantic import BaseModel, Field


class Analisis(BaseModel):
    atributos: list[str] = Field(description="6 a 8 atributos concretos y verificables del producto")
    beneficios: list[str] = Field(description="3 a 5 beneficios para el cliente")
    publico: str = Field(description="Público objetivo probable, en una frase")
    diferenciador: str = Field(description="Lo que lo distingue de la competencia")
    descripcion_visual: str = Field(description="Qué se ve en la foto: producto, colores, fondo, encuadre")


class Brief(BaseModel):
    mensaje_central: str
    angulos: list[str] = Field(description="3 o 4 ángulos creativos distintos para las frases")
    instrucciones_tono: str
    cta: str = Field(description="Llamado a la acción corto")
    restricciones: list[str] = Field(description="Cosas que las frases NO deben hacer")


class Frases(BaseModel):
    frases: list[str]


class EvalFrase(BaseModel):
    indice: int = Field(description="Índice de la frase evaluada, empezando en 0")
    gancho: float = Field(description="0-10: ¿llama la atención y se recuerda?")
    claridad: float = Field(description="0-10: ¿se entiende a la primera?")
    tono_marca: float = Field(description="0-10: ¿suena como la marca según el brief?")
    beneficio: float = Field(description="0-10: ¿comunica un beneficio concreto?")
    longitud: float = Field(description="0-10: ¿es corta para leerse sobre una imagen?")
    comentario: str = Field(description="Una frase: por qué ese puntaje y cómo mejorarla")


class Evaluacion(BaseModel):
    evaluaciones: list[EvalFrase]


class DireccionFormato(BaseModel):
    formato: str
    composicion: str = Field(description="Cómo se acomodan producto, texto y fondo")
    posicion_texto: str
    paleta: list[str] = Field(description="Colores en #RRGGBB")
    estilo_tipografico: str
    elementos: list[str] = Field(description="Elementos visuales de apoyo")
    texto_secundario: str | None = Field(default=None, description="Texto pequeño opcional (CTA, promoción, contacto)")


class DireccionArte(BaseModel):
    formatos: list[DireccionFormato]


class RevisionVisual(BaseModel):
    texto_legible: bool
    texto_correcto: bool = Field(description="La frase principal aparece completa y sin errores ortográficos")
    producto_fiel: bool = Field(description="El producto se parece al de la foto original")
    usa_marca: bool = Field(description="Respeta los colores de la marca")
    legibilidad: float = Field(description="0-10")
    problemas: list[str] = Field(description="Problemas concretos a corregir; vacío si no hay")


class Caption(BaseModel):
    caption: str = Field(description="Texto de la publicación, 2 a 4 frases, sin hashtags")
    hashtags: list[str] = Field(description="3 a 6 hashtags relevantes, con #")


class MejoraDescripcion(BaseModel):
    descripcion: str
    atributos: list[str]
