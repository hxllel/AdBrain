const axios = require("axios");

class PythonService {
  constructor() {
    this.baseURL = "http://localhost:5000";
    this.client = axios.create({
      baseURL: this.baseURL,
      timeout: 30000, // Aumenta el timeout porque el procesamiento puede tomar tiempo
    });
  }

  async procesar(data, frases) {
    try {
      const response = await this.client.post("/keywords", data, frases);
      return response.data;
    } catch (error) {
      console.error(
        "Error al procesar datos con el servicio de Python:",
        error.message,
      );
      if (error.response) {
        console.error("Respuesta del servicio:", error.response.data);
      }
      throw error;
    }
  }

  async verificarEstado() {
    try {
      const response = await this.client.get("/health");
      return response.data;
    } catch (error) {
      console.error(
        "Error al verificar estado del servicio de Python:",
        error.message,
      );
      throw error;
    }
  }
}

module.exports = new PythonService(); // ✅ Corregido: "module" no "modeule"
