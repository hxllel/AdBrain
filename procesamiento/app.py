from flask import Flask, request, jsonify
from flask_cors import CORS 
import traceback 
import json 
from algoritmo import keyword_weights, generador_markov, generar_batch
from openai import OpenAI
from dotenv import load_dotenv
import os
from google import genai
from google.genai import types
from PIL import Image 
import io
import base64

load_dotenv()
api_key = os.getenv("API_KEY")
api_key_gemini = os.getenv("API_KEY_GEMINI")

app = Flask(__name__)
client = OpenAI(api_key=api_key)
gemini_client = genai.Client(api_key=api_key_gemini)

CORS(app)

@app.route("/health", methods=["GET"])
def health():
    return jsonify({"status": "ok"}), 200 

@app.route("/keywords", methods=["POST"])
def keywords(): 
    try:
        data = request.get_json()
        giro = data["giro"]
        descripcion = data["descripcion"]
        # Opcionales que pueden venir desde el frontend/backend
        address = data.get("address")
        phone = data.get("phone")
        design_idea = data.get("design_idea")
        top_k = int(data.get("top_k", 10))
        threshold = float(data.get("threshold", 0.0))
        keywords = keyword_weights(giro, descripcion, top_k=top_k, threshold=threshold)
        frases = generar_batch(giro, descripcion, 3)
        # Construir prompt base para generar frases y añadir información opcional si se proporcionó
        extra_info = ""
        if address:
            extra_info += f"\nIncluye la siguiente dirección en las frases cuando tenga sentido: {address}."
        if phone:
            extra_info += f"\nIncluye el siguiente teléfono en las frases cuando tenga sentido: {phone}."

        base_prompt = f'''
Eres un experto en marketing digital y tu tarea es generar frases publicitarias completas, creativas y atractivas para promocionar un producto o servicio.
El producto o servicio que deseas promocionar es el siguiente: {descripcion} y el giro del negocio es: {giro}.
Tu respuesta debe contener SOLO una clave JSON llamada `frases`.
Esa clave debe ser una lista de 3 frases publicitarias COMPLETAS pero basadas en las tres frases que se te proporcionan mas adelante, cada una en forma de oración.
No devuelvas keywords, no devuelvas etiquetas, no devuelvas listas de palabras claves sueltas.
Usa las ideas de ejemplo que ya tienes para guiarte, pero transforma esas ideas en frases completas:
{frases[0]} {frases[1]} {frases[2]}
Devuelve con formato json únicamente las frases completas en una lista bajo la clave `frases`.
'''

        respuesta = client.responses.create(
            model="gpt-5",
            input=base_prompt + extra_info,
        )

        texto = respuesta.output_text 
        print("Respuesta del modelo:", texto)
        
        texto_limpio = texto.strip()
        if texto_limpio.startswith("```"):
            texto_limpio = texto_limpio.split("\n", 1)[1]
            texto_limpio = texto_limpio.rsplit("```", 1)[0].strip()

        frases_gpt = json.loads(texto_limpio)

        # Normalizar: admite lista o dict con clave "frases"/"phrases"/etc.
        if isinstance(frases_gpt, list):
            frases_finales = frases_gpt
        elif isinstance(frases_gpt, dict):
            for key in ("frases", "phrases", "slogans", "frase"):
                val = frases_gpt.get(key)
                if val:
                    frases_finales = val if isinstance(val, list) else [str(val)]
                    break
            else:
                frases_finales = list(frases_gpt.values())
        else:
            frases_finales = [str(frases_gpt)]

        return jsonify({"keywords": keywords, "frases": frases_finales}), 200
    except Exception as e:
        traceback.print_exc()
        return jsonify({"error": str(e)}), 500


@app.route("/generate-image", methods=["POST"])
def generar_imagen():
    try:
        data = request.get_json()

        # --- 1. Extraer y validar imagen base64 ---
        imagen_b64 = data.get("imagen")
        if not imagen_b64:
            return jsonify({"error": "Se requiere el campo 'imagen' en base64"}), 400

        # Remover prefijo data URI si viene con él (ej: "data:image/png;base64,...")
        if "," in imagen_b64:
            imagen_b64 = imagen_b64.split(",", 1)[1]

        imagen_bytes = base64.b64decode(imagen_b64)
        pil_image = Image.open(io.BytesIO(imagen_bytes)).convert("RGB")

        # --- 2. Extraer y validar texto/frases del JSON ---
        texto_raw = data.get("texto")
        if not texto_raw:
            return jsonify({"error": "Se requiere el campo 'texto' con las frases en JSON"}), 400

        # Manejar texto como dict (ya parseado) o como string JSON
        if isinstance(texto_raw, str):
            try:
                texto_json = json.loads(texto_raw)
            except json.JSONDecodeError:
                return jsonify({"error": "El campo 'texto' no es un JSON válido"}), 400
        elif isinstance(texto_raw, dict):
            texto_json = texto_raw
        else:
            return jsonify({"error": "El campo 'texto' debe ser un objeto JSON o string JSON"}), 400

        # Extraer frases del JSON — admite lista o dict con clave "frases"/"phrases"
        frases = []
        if isinstance(texto_json, list):
            frases = [str(f) for f in texto_json]
        elif isinstance(texto_json, dict):
            for key in ("frases", "phrases", "frase", "phrase", "slogans"):
                val = texto_json.get(key)
                if val:
                    frases = val if isinstance(val, list) else [str(val)]
                    break
            if not frases:
                # Tomar todos los valores string del dict como fallback
                frases = [str(v) for v in texto_json.values() if isinstance(v, str)]

        if not frases:
            return jsonify({"error": "No se encontraron frases válidas en el JSON de texto"}), 400

        frase_principal = frases[0]
        frases_extra = frases[1:] if len(frases) > 1 else []
        # Extraer campos opcionales desde el JSON de texto (pueden venir junto a las frases)
        design_idea = None
        address = None
        phone = None
        if isinstance(texto_json, dict):
            design_idea = texto_json.get("design_idea")
            address = texto_json.get("address")
            phone = texto_json.get("phone")

        # --- 3. Construir prompt optimizado para imagen publicitaria ---
        # Añadir instrucciones opcionales al prompt (incluir dirección/teléfono/idea de diseño)
        extra_instructions = ""
        if design_idea:
            extra_instructions += f"\nIdea de diseño sugerida: {design_idea}."
        if address:
            extra_instructions += f"\nIncluye la dirección siguiente en la imagen/texto cuando sea legible: {address}."
        if phone:
            extra_instructions += f"\nIncluye el teléfono siguiente en la imagen/texto cuando sea legible: {phone}."

        prompt_publicitario = f"""Eres un experto en diseño gráfico y marketing. Genera una imagen publicitaria profesional y atractiva basada en la imagen proporcionada. Usa simplemente una frase de las proporcionadas, pero puedes usar caracteristicas de las frases de apoyo, quiero que sea profesional, moderno, atractivo, que llame la atención y que transmita el mensaje de forma clara, tanto con el texto como con los elementos presentados.

FRASE PRINCIPAL (texto destacado en la imagen):
"{frase_principal}"

{"FRASES SECUNDARIAS (elementos de apoyo visual):" + chr(10) + chr(10).join(f'- "{f}"' for f in frases_extra) if frases_extra else ""}

INSTRUCCIONES DE DISEÑO:
- Integra la frase principal como elemento tipográfico dominante y legible
- Mantén coherencia visual con los colores y estética de la imagen original
- Aplica un estilo publicitario moderno: composición equilibrada, jerarquía visual clara
- El texto debe contrastar con el fondo para garantizar legibilidad
- Añade efectos visuales sutiles (iluminación, profundidad) que refuercen el mensaje
- El resultado debe verse como material de marketing profesional listo para publicar
- Preserva los elementos visuales clave del producto/servicio de la imagen original""" + extra_instructions

        # --- 4. Llamar a Gemini con imagen + prompt ---
        response = gemini_client.models.generate_content(
            model="gemini-3-pro-image-preview",
            contents=[
                types.Content(
                    role="user",
                    parts=[
                        types.Part.from_bytes(
                            data=imagen_bytes,
                            mime_type="image/png"
                        ),
                        types.Part.from_text(text=prompt_publicitario),
                    ]
                )
            ],
            config=types.GenerateContentConfig(
                response_modalities=["IMAGE", "TEXT"],
            )
        )

        # --- 5. Extraer imagen generada de la respuesta ---
        imagen_generada_b64 = None
        texto_respuesta = None

        for part in response.candidates[0].content.parts:
            if part.inline_data is not None:
                # Imagen generada por Gemini
                imagen_generada_b64 = base64.b64encode(part.inline_data.data).decode("utf-8")
                mime_type = part.inline_data.mime_type  # ej: "image/png"
            elif hasattr(part, "text") and part.text:
                texto_respuesta = part.text

        if not imagen_generada_b64:
            return jsonify({
                "error": "Gemini no devolvió una imagen generada",
                "detalle": texto_respuesta
            }), 500

        return jsonify({
            "imagen_generada": f"data:{mime_type};base64,{imagen_generada_b64}",
            "frase_usada": frase_principal,
            "frases_extras": frases_extra,
            "nota": texto_respuesta
        }), 200

    except Exception as e:
        traceback.print_exc()
        return jsonify({"error": str(e)}), 500


if __name__ == "__main__":
    app.run(host='0.0.0.0', port=5000, debug=True)