"""Acceso a modelos: texto (LangChain, cualquier proveedor) e imagen (Gemini).

Los nodos del grafo solo dependen de la interfaz `Services`, así las pruebas
pueden usar una implementación falsa sin llamar a ninguna API.
"""

from __future__ import annotations

import base64
import os
from typing import Any, Protocol, TypeVar

from pydantic import BaseModel

T = TypeVar("T", bound=BaseModel)

ASPECTOS = {"post": "1:1", "historia": "9:16", "facebook": "4:5", "whatsapp": "9:16"}

# Rol de agente -> variable de entorno con el modelo ("proveedor:modelo")
ROLES = {
    "analista": ("ANALYST_MODEL", "openai:gpt-6-luna"),
    "copywriter": ("COPY_MODEL", "openai:gpt-6-luna"),
    "critico": ("CRITIC_MODEL", "openai:gpt-6-luna"),
    "arte": ("ART_MODEL", "openai:gpt-6-luna"),
    "revisor": ("REVIEW_MODEL", "openai:gpt-6-luna"),
}


def imagen_block(b64: str, mime: str = "image/jpeg") -> dict:
    """Bloque de imagen en el formato estándar de LangChain (sirve para cualquier proveedor)."""
    return {"type": "image", "base64": b64, "mime_type": mime}


class Services(Protocol):
    async def structured(self, rol: str, schema: type[T], system: str, user: str | list[dict]) -> T: ...

    async def generate_image(
        self, prompt: str, imagen_b64: str | None, formato: str, logo_b64: str | None = None
    ) -> tuple[str, str]:
        """Devuelve (base64, mime)."""
        ...

    async def edit_image(self, prompt: str, imagen_b64: str, mime: str, formato: str | None = None) -> tuple[str, str]: ...


class RealServices:
    def __init__(self) -> None:
        from google import genai

        # Compatibilidad con los nombres de variables anteriores del proyecto
        if not os.getenv("OPENAI_API_KEY") and os.getenv("API_KEY"):
            os.environ["OPENAI_API_KEY"] = os.environ["API_KEY"]
        google_key = os.getenv("GOOGLE_API_KEY") or os.getenv("API_KEY_GEMINI")

        self._genai = genai.Client(api_key=google_key)
        self._image_model = os.getenv("IMAGE_MODEL", "gemini-3-pro-image")
        self._models: dict[str, Any] = {}

    def _model(self, rol: str):
        if rol not in self._models:
            from langchain.chat_models import init_chat_model

            env, default = ROLES[rol]
            self._models[rol] = init_chat_model(os.getenv(env, default))
        return self._models[rol]

    async def structured(self, rol, schema, system, user):
        from langchain_core.messages import HumanMessage, SystemMessage

        llm = self._model(rol).with_structured_output(schema)
        return await llm.ainvoke([SystemMessage(system), HumanMessage(content=user)])

    async def _imagen(self, partes: list, aspecto: str | None) -> tuple[str, str]:
        from google.genai import types

        config = types.GenerateContentConfig(
            response_modalities=["IMAGE", "TEXT"],
            image_config=types.ImageConfig(aspect_ratio=aspecto) if aspecto else None,
        )
        resp = await self._genai.aio.models.generate_content(model=self._image_model, contents=partes, config=config)
        nota = ""
        for cand in resp.candidates or []:
            for part in (cand.content.parts if cand.content else None) or []:
                if part.inline_data is not None and part.inline_data.data:
                    return base64.b64encode(part.inline_data.data).decode(), part.inline_data.mime_type or "image/png"
                if part.text:
                    nota = part.text
        raise RuntimeError(f"El modelo de imagen no devolvió una imagen. {nota}".strip())

    async def generate_image(self, prompt, imagen_b64, formato, logo_b64=None):
        from google.genai import types

        partes = []
        if imagen_b64:  # sin foto (curso, comunidad…) la imagen se crea desde cero
            partes.append(types.Part.from_bytes(data=base64.b64decode(imagen_b64), mime_type="image/jpeg"))
        if logo_b64:
            partes.append(types.Part.from_bytes(data=base64.b64decode(logo_b64), mime_type="image/png"))
        partes.append(types.Part.from_text(text=prompt))
        return await self._imagen(partes, ASPECTOS.get(formato))

    async def edit_image(self, prompt, imagen_b64, mime, formato=None):
        from google.genai import types

        partes = [
            types.Part.from_bytes(data=base64.b64decode(imagen_b64), mime_type=mime),
            types.Part.from_text(text=prompt),
        ]
        return await self._imagen(partes, ASPECTOS.get(formato) if formato else None)
