const express = require("express");
const path = require("path");
const fs = require("fs");
const sharp = require("sharp");
const { v4: uuidv4 } = require("uuid");
const multer = require("multer");
const pythonService = require("../services/pythonService");

// Importar middlewares y modelos
const { requireAuth } = require("../middleware/auth");
const {
  Usuario,
  Empresa,
  Producto,
  Publicidad,
  Imagen,
} = require("../models/model");

const router = express.Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB
  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith("image/")) {
      cb(null, true);
    } else {
      cb(new Error("Solo se permiten imágenes"));
    }
  },
});

const uploadDir = path.join(__dirname, "../../uploads/productos");
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

module.exports = function (passport) {
  const router = express.Router();

  router.use(requireAuth);

  router.post("/CrearEmpresa", async (req, res) => {
    const {
      nombre,
      telefono_celular,
      calle,
      numero_exterior,
      numero_interior,
      colonia,
      municipio,
      estado,
      pais,
      giro,
      descripcion,
    } = req.body;

    const { id } = req.user;
    console.log("Usuario autenticado:", req.user);
    try {
      await Empresa.create({
        id: uuidv4(),
        nombre,
        telefono_celular,
        calle,
        numero_exterior,
        numero_interior,
        colonia,
        municipio,
        estado,
        pais,
        giro,
        descripcion,
        usuario_id: id,
      });
      res.json({ message: "Empresa creada exitosamente", success: true });
    } catch (err) {
      console.error("Error al crear empresa:", err);
    }
  });

  router.get("/Empresas", async (req, res) => {
    const { id } = req.user;

    try {
      const empresas = await Empresa.findAll({ where: { usuario_id: id } });
      res.json({ empresas });
    } catch (err) {
      console.error("Error al obtener empresas:", err);
    }
  });

  router.get("/Productos/:id", async (req, res) => {
    const empresaId = req.params.id;

    try {
      const productos = await Producto.findAll({
        where: { empresa_id: empresaId },
      });
      res.json({ productos });
    } catch (err) {
      console.error("Error al obtener productos:", err);
    }
  });

  router.post(
    "/RegistrarProducto/:id",
    upload.array("imagenes", 10), // limite opcional
    async (req, res) => {
      const empresaId = req.params.id;
      const { nombre, precio, descripcion } = req.body;
      const files = req.files;

      try {
        const producto = await Producto.create({
          id: uuidv4(),
          nombre,
          precio,
          descripcion,
          empresa_id: empresaId,
        });

        const imagenes = [];

        if (files && files.length > 0) {
          for (const file of files) {
            const imagenProcesada = await sharp(file.buffer)
              .resize(1200, 1200, {
                fit: "inside",
                withoutEnlargement: true,
              })
              .jpeg({ quality: 80 })
              .toBuffer();

            const imagenId = uuidv4();

            await Imagen.create({
              id: imagenId,
              producto_id: producto.id,
              nombre: file.originalname,
              foto: imagenProcesada,
            });

            imagenes.push(imagenId);
          }
        }

        return res.json({
          success: true,
          producto,
          imagenes,
        });
      } catch (err) {
        console.log("Error al crear producto:", err);

        return res.status(500).json({
          success: false,
          error: "Error al crear producto",
        });
      }
    },
  );

  router.post("/Procesar/:id", async (req, res) => {
    const productoId = req.params.id;
    console.log("Procesando producto con ID:", productoId);
    try {
      const producto = await Producto.findByPk(productoId);
      const empresa = await Empresa.findByPk(producto.empresa_id);

      const resultado = await pythonService.procesar({
        giro: empresa.descripcion,
        descripcion: producto.descripcion,
        top_k: 5,
        threshold: 0.0,
      });

      // Extraer solo las palabras clave del resultado
      const palabrasClave = resultado.keywords.map((item) =>
        item[0].toLowerCase(),
      );
      const imagenes = await Imagen.findAll({
        include: {
          model: Producto,
          as: "producto",
          where: { empresa_id: empresa.id },
        },
      });

      // Limpiar nombre y buscar coincidencias con palabras clave
      const imagenesProcesadas = imagenes.reduce((acc, img) => {
        const nombreLimpio = img.nombre
          .replace(/[\/\-_\.]+/g, " ") // reemplaza / - _ . por espacio
          .replace(/\s+/g, " ") // colapsa espacios múltiples
          .trim()
          .toLowerCase();

        const palabrasNombre = nombreLimpio.split(" ");

        const coincidencias = palabrasClave.filter((palabra) =>
          palabrasNombre.some(
            (p) => p.includes(palabra) || palabra.includes(p),
          ),
        );

        if (coincidencias.length > 0) {
          acc.push({
            id: img.id,
            nombre: nombreLimpio,
            coincidencias,
            foto: img.foto.toString("base64"), // bytea → base64 para el frontend
          });
        }

        return acc;
      }, []);

      console.log("Resultado del procesamiento:", resultado);
      console.log("Imágenes con coincidencias:", imagenesProcesadas.length);

      res.json({
        success: true,
        resultado,
        imagenes: imagenesProcesadas,
      });
    } catch (err) {
      console.error("Error al procesar producto:", err);
      res.status(500).json({
        success: false,
        error: err.message,
      });
    }
  });
  return router;
};
