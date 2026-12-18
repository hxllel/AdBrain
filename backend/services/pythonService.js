// Cliente del servicio de agentes (FastAPI + LangGraph en /procesamiento).
// Todas las llamadas llevan el token interno: el servicio no acepta peticiones sin él.

const BASE_URL = process.env.PYTHON_SERVICE_URL || "http://localhost:5000";
const TOKEN = process.env.PIPELINE_TOKEN || "";

class PythonServiceError extends Error {
  constructor(message, status = 502) {
    super(message);
    this.status = status;
  }
}

const headers = () => ({ "Content-Type": "application/json", "X-Internal-Token": TOKEN });

async function postJson(path, body, timeoutMs = 180000) {
  let resp;
  try {
    resp = await fetch(`${BASE_URL}${path}`, {
      method: "POST",
      headers: headers(),
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (err) {
    throw new PythonServiceError("El servicio de agentes no responde. ¿Está corriendo?");
  }
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) throw new PythonServiceError(data.detail || data.error || "Error en el servicio de agentes");
  return data;
}

/**
 * Ejecuta el pipeline y entrega cada evento SSE a onEvent(evento).
 * Termina cuando el servicio cierra el stream o al abortar la señal.
 */
async function generar(payload, onEvent, signal) {
  let resp;
  try {
    resp = await fetch(`${BASE_URL}/generate`, {
      method: "POST",
      headers: headers(),
      body: JSON.stringify(payload),
      signal,
    });
  } catch (err) {
    if (signal?.aborted) return;
    throw new PythonServiceError("El servicio de agentes no responde. ¿Está corriendo?");
  }
  if (!resp.ok || !resp.body) {
    const data = await resp.json().catch(() => ({}));
    throw new PythonServiceError(data.detail || "No se pudo iniciar la generación");
  }

  const decoder = new TextDecoder();
  let buffer = "";
  for await (const chunk of resp.body) {
    buffer += decoder.decode(chunk, { stream: true });
    let corte;
    while ((corte = buffer.indexOf("\n\n")) !== -1) {
      const bloque = buffer.slice(0, corte);
      buffer = buffer.slice(corte + 2);
      const data = bloque
        .split("\n")
        .filter((l) => l.startsWith("data:"))
        .map((l) => l.slice(5).trimStart())
        .join("\n");
      if (data) await onEvent(JSON.parse(data));
    }
  }
}

module.exports = {
  PythonServiceError,
  generar,
  mejorarDescripcion: (body) => postJson("/improve-description", body, 60000),
  revisarImagen: (body) => postJson("/revise", body),
};
