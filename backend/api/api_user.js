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
    const {
      include_address = false,
      include_phone = false,
      design_idea = "",
    } = req.body || {};
    console.log("Procesando producto con ID:", productoId, {
      include_address,
      include_phone,
      design_idea,
    });
    try {
      const producto = await Producto.findByPk(productoId);
      const empresa = await Empresa.findByPk(producto.empresa_id);

      // Construir dirección legible a partir de campos de la empresa
      const addressParts = [];
      if (empresa.calle) addressParts.push(empresa.calle);
      if (empresa.numero_exterior)
        addressParts.push(String(empresa.numero_exterior));
      if (empresa.numero_interior)
        addressParts.push(String(empresa.numero_interior));
      if (empresa.colonia) addressParts.push(empresa.colonia);
      if (empresa.municipio) addressParts.push(empresa.municipio);
      if (empresa.estado) addressParts.push(empresa.estado);
      if (empresa.pais) addressParts.push(empresa.pais);
      const addressStr = addressParts.filter(Boolean).join(", ");

      // Intentar obtener teléfono del usuario, fallback a teléfono de la empresa
      let phoneStr = null;
      try {
        const usuario = await Usuario.findByPk(req.user.id);
        phoneStr =
          usuario?.telefono ||
          usuario?.telefono_celular ||
          usuario?.phone ||
          empresa?.telefono_celular ||
          null;
      } catch (e) {
        phoneStr = empresa?.telefono_celular || null;
      }

      const resultado = await pythonService.procesar({
        giro: empresa.descripcion,
        descripcion: producto.descripcion,
        top_k: 5,
        threshold: 0.0,
        include_address: !!include_address,
        include_phone: !!include_phone,
        design_idea: design_idea || null,
        address: include_address ? addressStr : null,
        phone: include_phone ? phoneStr : null,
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
      const imagenesCoincidentes = imagenes.reduce((acc, img) => {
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
      console.log("Imágenes con coincidencias:", imagenesCoincidentes.length);

      let imagenGenerada = null;
      if (imagenesCoincidentes.length > 0) {
        const imagenGeneradaData = await pythonService.procesarImagen(
          imagenesCoincidentes[0].foto,
          {
            frases: resultado.frases ?? [],
            design_idea: design_idea || null,
            address: include_address ? addressStr : null,
            phone: include_phone ? phoneStr : null,
            include_address: !!include_address,
            include_phone: !!include_phone,
          },
        );
        imagenGenerada = imagenGeneradaData?.imagen_generada ?? null;
      }

      res.json({
        success: true,
        resultado,
        imagenes_coincidencias: imagenesCoincidentes,
        imagen_generada: imagenGenerada,
      });
    } catch (err) {
      console.error("Error al procesar producto:", err);
      res.status(500).json({
        success: false,
        error: err.message,
      });
    }
  });

  // Ruta para eliminar una empresa
  router.delete("/Empresa/:id", async (req, res) => {
    const empresaId = req.params.id;
    const userId = req.user.id;

    try {
      const empresa = await Empresa.findByPk(empresaId);

      if (!empresa) {
        return res
          .status(404)
          .json({ success: false, error: "Empresa no encontrada" });
      }

      if (empresa.usuario_id !== userId) {
        return res.status(403).json({
          success: false,
          error: "No tienes permiso para eliminar esta empresa",
        });
      }

      // Eliminar productos asociados y sus imágenes
      const productos = await Producto.findAll({
        where: { empresa_id: empresaId },
      });
      for (const producto of productos) {
        await Imagen.destroy({ where: { producto_id: producto.id } });
      }
      await Producto.destroy({ where: { empresa_id: empresaId } });

      // Eliminar la empresa
      await empresa.destroy();

      res.json({ success: true, message: "Empresa eliminada exitosamente" });
    } catch (err) {
      console.error("Error al eliminar empresa:", err);
      res
        .status(500)
        .json({ success: false, error: "Error al eliminar empresa" });
    }
  });

  // Ruta para editar una empresa
  router.put("/Empresa/:id", async (req, res) => {
    const empresaId = req.params.id;
    const userId = req.user.id;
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

    try {
      const empresa = await Empresa.findByPk(empresaId);

      if (!empresa) {
        return res
          .status(404)
          .json({ success: false, error: "Empresa no encontrada" });
      }

      if (empresa.usuario_id !== userId) {
        return res.status(403).json({
          success: false,
          error: "No tienes permiso para editar esta empresa",
        });
      }

      await empresa.update({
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
      });

      res.json({
        success: true,
        message: "Empresa actualizada exitosamente",
        empresa,
      });
    } catch (err) {
      console.error("Error al actualizar empresa:", err);
      res
        .status(500)
        .json({ success: false, error: "Error al actualizar empresa" });
    }
  });

  // Ruta para eliminar un producto
  router.delete("/Producto/:id", async (req, res) => {
    const productoId = req.params.id;
    const userId = req.user.id;

    console.log("DELETE /Producto/:id LLAMADO");
    console.log("productoId:", productoId);
    console.log("userId:", userId);
    console.log("req.user:", req.user);

    try {
      const producto = await Producto.findByPk(productoId);

      if (!producto) {
        return res
          .status(404)
          .json({ success: false, error: "Producto no encontrado" });
      }

      // Verificar que el usuario es el dueño de la empresa
      const empresa = await Empresa.findByPk(producto.empresa_id);
      if (empresa.usuario_id !== userId) {
        return res.status(403).json({
          success: false,
          error: "No tienes permiso para eliminar este producto",
        });
      }

      // Eliminar imágenes asociadas
      await Imagen.destroy({ where: { producto_id: productoId } });

      // Eliminar el producto
      await producto.destroy();

      res.json({ success: true, message: "Producto eliminado exitosamente" });
    } catch (err) {
      console.error("Error al eliminar producto:", err);
      res
        .status(500)
        .json({ success: false, error: "Error al eliminar producto" });
    }
  });

  // Ruta para editar un producto
  router.put(
    "/Producto/:id",
    upload.array("imagenes", 10),
    async (req, res) => {
      const productoId = req.params.id;
      const userId = req.user.id;
      const { nombre, precio, descripcion } = req.body;
      const files = req.files;

      try {
        const producto = await Producto.findByPk(productoId);

        if (!producto) {
          return res
            .status(404)
            .json({ success: false, error: "Producto no encontrado" });
        }

        // Verificar que el usuario es el dueño de la empresa
        const empresa = await Empresa.findByPk(producto.empresa_id);
        if (empresa.usuario_id !== userId) {
          return res.status(403).json({
            success: false,
            error: "No tienes permiso para editar este producto",
          });
        }

        // Actualizar datos del producto
        await producto.update({
          nombre,
          precio,
          descripcion,
        });

        // Si hay nuevas imágenes, procesarlas
        if (files && files.length > 0) {
          for (const file of files) {
            const imagenProcesada = await sharp(file.buffer)
              .resize(1200, 1200, {
                fit: "inside",
                withoutEnlargement: true,
              })
              .jpeg({ quality: 80 })
              .toBuffer();

            await Imagen.create({
              id: uuidv4(),
              producto_id: producto.id,
              nombre: file.originalname,
              foto: imagenProcesada,
            });
          }
        }

        res.json({
          success: true,
          message: "Producto actualizado exitosamente",
          producto,
        });
      } catch (err) {
        console.error("Error al actualizar producto:", err);
        res
          .status(500)
          .json({ success: false, error: "Error al actualizar producto" });
      }
    },
  );

  return router;
};

function generarImagen(imagen, texto) {}
