"""Servicio de agentes de AdBrain (FastAPI + LangGraph).

Solo lo consume el backend de Node: todas las rutas (menos /health) exigen el
encabezado X-Internal-Token igual a PIPELINE_TOKEN.

    uvicorn main:app --port 5000
"""

from __future__ import annotations

import json
import logging
import os
import secrets
from functools import lru_cache
from typing import Literal

from dotenv import load_dotenv
from fastapi import Depends, FastAPI, Header, HTTPException
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field

from adbrain_agents.graph import build_graph, mejorar_descripcion, resultado_final, revisar_anuncio
from adbrain_agents.services import RealServices, Services

load_dotenv()
log = logging.getLogger("adbrain")
app = FastAPI(title="AdBrain agentes", docs_url=None, redoc_url=None)


@lru_cache
def get_services() -> Services:
    return RealServices()


def verificar_token(x_internal_token: str = Header(default="")) -> None:
    esperado = os.getenv("PIPELINE_TOKEN", "")
    if not esperado:
        raise HTTPException(503, "PIPELINE_TOKEN no está configurado en procesamiento/.env")
    if not secrets.compare_digest(x_internal_token, esperado):
        raise HTTPException(401, "Token interno inválido")


# ── modelos de entrada ────────────────────────────────────────────────────────


TipoOferta = Literal["producto", "servicio", "suscripcion", "curso", "evento", "comunidad", "promocion", "otro"]


class Producto(BaseModel):
    """Lo que se anuncia: producto, servicio, suscripción, curso, evento, comunidad…"""

    tipo: TipoOferta = "producto"
    nombre: str = Field(max_length=200)
    precio: float | None = Field(default=None, ge=0)
    descripcion: str = Field(default="", max_length=2000)
    atributos: list[str] = Field(default_factory=list, max_length=12)
    detalles: dict[str, str] = Field(default_factory=dict, max_length=12)
    enlace: str | None = Field(default=None, max_length=500)


class Voz(BaseModel):
    cercania: int = 60
    humor: int = 40
    premium: int = 50


class Empresa(BaseModel):
    nombre: str
    giro: str
    descripcion: str = ""
    direccion: str | None = None
    telefono: str | None = None
    instagram: str | None = None
    colores: list[str] = Field(default_factory=list)
    tipografia: str = "moderna"
    voz: Voz = Field(default_factory=Voz)
    palabras_si: list[str] = Field(default_factory=list)
    palabras_no: list[str] = Field(default_factory=list)


class GenerarRequest(BaseModel):
    producto: Producto
    empresa: Empresa
    imagen_b64: str | None = Field(default=None, max_length=15_000_000)  # opcional: sin foto se crea desde cero
    logo_b64: str | None = Field(default=None, max_length=5_000_000)
    formatos: list[Literal["post", "historia", "facebook", "whatsapp"]] = Field(min_length=1, max_length=4)
    objetivo: str = Field(default="Vender", max_length=40)
    tono: str = Field(default="Cercano", max_length=40)
    mostrar_precio: bool = False
    promocion: str | None = Field(default=None, max_length=120)
    idea_diseno: str | None = Field(default=None, max_length=400)


class RevisarRequest(BaseModel):
    imagen_b64: str = Field(max_length=15_000_000)
    mime: str = "image/png"
    instruccion: str = Field(max_length=500)
    frase: str = Field(max_length=200)
    formato: Literal["post", "historia", "facebook", "whatsapp"] = "post"
    marca: dict = Field(default_factory=dict)


class MejorarRequest(BaseModel):
    nombre: str = Field(max_length=200)
    descripcion: str = Field(default="", max_length=2000)
    giro: str = ""
    negocio: str = ""
    tipo: TipoOferta = "producto"


# ── rutas ─────────────────────────────────────────────────────────────────────


@app.get("/health")
def health():
    return {"status": "ok"}


def _sse(evento: dict) -> str:
    return f"data: {json.dumps(evento, ensure_ascii=False)}\n\n"


@app.post("/generate", dependencies=[Depends(verificar_token)])
async def generate(req: GenerarRequest, services: Services = Depends(get_services)):
    grafo = build_graph(services)
    estado_inicial = {**req.model_dump(), "formatos": list(dict.fromkeys(req.formatos))}

    async def eventos():
        final = None
        try:
            async for modo, dato in grafo.astream(estado_inicial, stream_mode=["custom", "values"]):
                if modo == "custom":
                    yield _sse(dato)
                else:
                    final = dato
            yield _sse(resultado_final(final))
        except Exception as err:  # el error llega al usuario como evento, no como 500 a medias
            log.exception("Fallo en el pipeline")
            yield _sse({"type": "error", "message": f"Un agente falló: {err}"})

    return StreamingResponse(eventos(), media_type="text/event-stream", headers={"Cache-Control": "no-cache"})


@app.post("/revise", dependencies=[Depends(verificar_token)])
async def revise(req: RevisarRequest, services: Services = Depends(get_services)):
    try:
        return await revisar_anuncio(
            services, req.imagen_b64, req.mime, req.instruccion, req.frase, req.formato, req.marca
        )
    except Exception as err:
        log.exception("Fallo al revisar imagen")
        raise HTTPException(502, f"No se pudo aplicar el cambio: {err}") from err


@app.post("/improve-description", dependencies=[Depends(verificar_token)])
async def improve_description(req: MejorarRequest, services: Services = Depends(get_services)):
    try:
        return await mejorar_descripcion(
            services, req.nombre, req.descripcion, req.giro, req.negocio, req.tipo
        )
    except Exception as err:
        log.exception("Fallo al mejorar descripción")
        raise HTTPException(502, f"No se pudo mejorar la descripción: {err}") from err


if __name__ == "__main__":
    import uvicorn

    uvicorn.run("main:app", host="127.0.0.1", port=int(os.getenv("PORT", "5000")), reload=True)
