// Cifrado de tokens de redes sociales en la base de datos (AES-256-GCM).
// La llave sale de TOKEN_ENCRYPTION_KEY (64 caracteres hex). Si falta, se deriva
// de SESSION_SECRET: funciona, pero cambiar SESSION_SECRET obliga a reconectar las cuentas.
const crypto = require("crypto");

let llave;
function obtenerLlave() {
  if (llave) return llave;
  const hex = process.env.TOKEN_ENCRYPTION_KEY;
  if (hex) {
    if (!/^[0-9a-fA-F]{64}$/.test(hex)) throw new Error("TOKEN_ENCRYPTION_KEY debe tener 64 caracteres hexadecimales");
    llave = Buffer.from(hex, "hex");
  } else {
    llave = Buffer.from(crypto.hkdfSync("sha256", process.env.SESSION_SECRET || "", "adbrain", "tokens-redes", 32));
  }
  return llave;
}

function cifrar(texto) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", obtenerLlave(), iv);
  const datos = Buffer.concat([cipher.update(texto, "utf8"), cipher.final()]);
  return ["v1", iv.toString("base64"), cipher.getAuthTag().toString("base64"), datos.toString("base64")].join(".");
}

/** Error de un token que ya no se puede leer (p. ej. cambió la llave): hay que reconectar la cuenta. */
class TokenIlegible extends Error {
  constructor() {
    super("No se pudo leer la conexión guardada: vuelve a conectar la cuenta");
    this.reconectar = true;
  }
}

function descifrar(valor) {
  try {
    const [version, iv, tag, datos] = String(valor).split(".");
    if (version !== "v1" || !iv || !tag || !datos) throw new Error("formato");
    const decipher = crypto.createDecipheriv("aes-256-gcm", obtenerLlave(), Buffer.from(iv, "base64"));
    decipher.setAuthTag(Buffer.from(tag, "base64"));
    return Buffer.concat([decipher.update(Buffer.from(datos, "base64")), decipher.final()]).toString("utf8");
  } catch {
    throw new TokenIlegible();
  }
}

// URL firmada y temporal para que Instagram descargue la imagen del anuncio
function firmar(texto) {
  return crypto.createHmac("sha256", obtenerLlave()).update(texto).digest("base64url");
}

function firmaValida(texto, firma) {
  const esperada = Buffer.from(firmar(texto));
  const recibida = Buffer.from(String(firma));
  return esperada.length === recibida.length && crypto.timingSafeEqual(esperada, recibida);
}

module.exports = { cifrar, descifrar, firmar, firmaValida, TokenIlegible };
