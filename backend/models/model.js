const path = require("path");
require("dotenv").config({ path: path.resolve(__dirname, "../.env") });

const { Sequelize, DataTypes } = require("sequelize");
const bcrypt = require("bcryptjs");

const sequelize = new Sequelize({
  username: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  host: process.env.DB_HOST,
  port: process.env.DB_PORT,
  dialect: process.env.DB_DIALECT,
});

const Usuario = sequelize.define(
  "Usuario",
  {
    id: {
      type: DataTypes.STRING(36),
      primaryKey: true,
      field: "id",
    },
    password: {
      type: DataTypes.STRING(128),
      allowNull: false,
      field: "password",
      validate: {
        notNull: { msg: "La contraseña es requerida" },
        notEmpty: { msg: "La contraseña no puede estar vacía" },
      },
    },
    last_login: {
      type: DataTypes.DATE,
      allowNull: true,
      field: "last_login",
    },
    correo: {
      type: DataTypes.STRING(254),
      allowNull: false,
      unique: true,
      field: "correo",
      validate: {
        notNull: { msg: "El correo es requerido" },
        notEmpty: { msg: "El correo no puede estar vacío" },
        isEmail: { msg: "Debe ser un correo válido" },
      },
    },
    is_active: {
      type: DataTypes.BOOLEAN,
      defaultValue: true,
      field: "is_active",
    },
    date_joined: {
      type: DataTypes.DATE,
      defaultValue: DataTypes.NOW,
      field: "date_joined",
    },
  },
  {
    tableName: "usuario",
    timestamps: false,
  },
);

const Empresa = sequelize.define(
  "Empresa",
  {
    id: {
      type: DataTypes.STRING(36),
      primaryKey: true,
      autoIncrement: true,
      field: "id",
    },
    nombre: {
      type: DataTypes.STRING(200),
      allowNull: false,
      field: "nombre",
      validate: {
        notNull: { msg: "El nombre es requerido" },
        notEmpty: { msg: "El nombre no puede estar vacío" },
        len: {
          args: [1, 200],
          msg: "El nombre debe tener entre 1 y 200 caracteres",
        },
      },
    },
    telefono_celular: {
      type: DataTypes.INTEGER,
      allowNull: false,
      field: "telefono_celular",
      validate: {
        notNull: { msg: "El teléfono es requerido" },
        isInt: { msg: "El teléfono debe ser un número entero" },
      },
    },
    calle: {
      type: DataTypes.STRING(250),
      allowNull: false,
      field: "calle",
      validate: {
        notNull: { msg: "La calle es requerida" },
        notEmpty: { msg: "La calle no puede estar vacía" },
      },
    },
    numero_exterior: {
      type: DataTypes.INTEGER,
      allowNull: false,
      field: "numero_exterior",
      validate: {
        notNull: { msg: "El número exterior es requerido" },
        isInt: { msg: "El número exterior debe ser un entero" },
      },
    },
    numero_interior: {
      type: DataTypes.INTEGER,
      allowNull: false,
      field: "numero_interior",
      validate: {
        notNull: { msg: "El número interior es requerido" },
        isInt: { msg: "El número interior debe ser un entero" },
      },
    },
    colonia: {
      type: DataTypes.STRING(250),
      allowNull: false,
      field: "colonia",
      validate: {
        notNull: { msg: "La colonia es requerida" },
        notEmpty: { msg: "La colonia no puede estar vacía" },
      },
    },
    municipio: {
      type: DataTypes.STRING(250),
      allowNull: false,
      field: "municipio",
      validate: {
        notNull: { msg: "El municipio es requerido" },
        notEmpty: { msg: "El municipio no puede estar vacío" },
      },
    },
    estado: {
      type: DataTypes.STRING(150),
      allowNull: false,
      field: "estado",
      validate: {
        notNull: { msg: "El estado es requerido" },
        notEmpty: { msg: "El estado no puede estar vacío" },
      },
    },
    pais: {
      type: DataTypes.STRING(150),
      allowNull: false,
      field: "pais",
      validate: {
        notNull: { msg: "El país es requerido" },
        notEmpty: { msg: "El país no puede estar vacío" },
      },
    },
    giro: {
      type: DataTypes.STRING(150),
      allowNull: false,
      field: "giro",
      validate: {
        notNull: { msg: "El giro es requerido" },
        notEmpty: { msg: "El giro no puede estar vacío" },
      },
    },
    descripcion: {
      type: DataTypes.STRING(500),
      allowNull: false,
      field: "descripcion",
      validate: {
        notNull: { msg: "La descripción es requerida" },
        notEmpty: { msg: "La descripción no puede estar vacía" },
        len: {
          args: [1, 500],
          msg: "La descripción debe tener entre 1 y 500 caracteres",
        },
      },
    },
    usuario_id: {
      type: DataTypes.STRING(36),
      allowNull: false,
      field: "usuario_id",
      references: {
        model: "usuario",
        key: "id",
      },
      validate: {
        notNull: { msg: "El usuario es requerido" },
      },
    },
  },
  {
    tableName: "empresa",
    timestamps: false,
    indexes: [
      {
        unique: false,
        fields: ["usuario_id"],
      },
    ],
  },
);

const Producto = sequelize.define(
  "Producto",
  {
    id: {
      type: DataTypes.STRING(36),
      primaryKey: true,
      autoIncrement: true,
      field: "id",
    },
    nombre: {
      type: DataTypes.STRING(200),
      allowNull: false,
      field: "nombre",
      validate: {
        notNull: { msg: "El nombre es requerido" },
        notEmpty: { msg: "El nombre no puede estar vacío" },
        len: {
          args: [1, 200],
          msg: "El nombre debe tener entre 1 y 200 caracteres",
        },
      },
    },
    precio: {
      type: DataTypes.FLOAT,
      allowNull: false,
      field: "precio",
      validate: {
        notNull: { msg: "El precio es requerido" },
        isFloat: { msg: "El precio debe ser un número" },
        min: {
          args: [0],
          msg: "El precio no puede ser negativo",
        },
      },
    },
    descripcion: {
      type: DataTypes.STRING(1000),
      allowNull: true,
      field: "descripcion",
      validate: {
        len: {
          args: [0, 1000],
          msg: "La descripción no puede exceder los 1000 caracteres",
        },
      },
    },
    empresa_id: {
      type: DataTypes.STRING(36),
      allowNull: false,
      field: "empresa_id",
      references: {
        model: "empresa",
        key: "id",
      },
      validate: {
        notNull: { msg: "La empresa es requerida" },
      },
    },
  },
  {
    tableName: "producto",
    timestamps: false,
    indexes: [
      {
        unique: false,
        fields: ["empresa_id"],
      },
    ],
  },
);

const Imagen = sequelize.define(
  "Imagen",
  {
    id: {
      type: DataTypes.STRING(36),
      primaryKey: true,
      field: "id",
    },
    foto: {
      type: DataTypes.BLOB,
      allowNull: false,
      field: "foto",
      get() {
        const rawValue = this.getDataValue("foto");
        return rawValue ? rawValue.toString("base64") : null;
      },
    },
    nombre: {
      type: DataTypes.STRING(200),
      allowNull: false,
      field: "nombre",
      validate: {
        notNull: { msg: "El nombre es requerido" },
        notEmpty: { msg: "El nombre no puede estar vacío" },
        len: {
          args: [1, 200],
          msg: "El nombre debe tener entre 1 y 200 caracteres",
        },
      },
    },
    producto_id: {
      type: DataTypes.STRING(36),
      allowNull: false,
      field: "producto_id",
      references: {
        model: "producto",
        key: "id",
      },
      validate: {
        notNull: { msg: "El producto es requerido" },
      },
    },
  },
  {
    tableName: "imagen",
    timestamps: false,
  },
);

const Publicidad = sequelize.define(
  "Publicidad",
  {
    id: {
      type: DataTypes.STRING(36),
      primaryKey: true,
      autoIncrement: true,
      field: "id",
    },
    medio: {
      type: DataTypes.BLOB,
      allowNull: true,
      field: "medio",
      get() {
        const rawValue = this.getDataValue("medio");
        return rawValue ? rawValue.toString("base64") : null;
      },
    },
    texto: {
      type: DataTypes.TEXT,
      allowNull: true,
      field: "texto",
    },
    producto_id: {
      type: DataTypes.STRING(36),
      allowNull: false,
      field: "producto_id",
      references: {
        model: "producto",
        key: "id",
      },
      validate: {
        notNull: { msg: "El producto es requerido" },
      },
    },
    foto_id: {
      type: DataTypes.STRING(36),
      allowNull: false,
      field: "foto_id",
      references: {
        model: "imagen",
        key: "id",
      },
      validate: {
        notNull: { msg: "La imagen es requerida" },
      },
    },
  },
  {
    tableName: "publicidad",
    timestamps: false,
    indexes: [
      {
        unique: false,
        fields: ["producto_id"],
      },
    ],
  },
);

Usuario.prototype.validarContrasena = async function (contrasena) {
  const result = await bcrypt.compare(contrasena, this.password);
  console.log("Comparando contraseñas: ", result);
  return result;
};

// Definir relaciones
// Usuario 1 --- N Empresa
Usuario.hasMany(Empresa, {
  foreignKey: "usuario_id",
  as: "empresas",
  onDelete: "CASCADE",
});
Empresa.belongsTo(Usuario, {
  foreignKey: "usuario_id",
  as: "usuario",
  onDelete: "CASCADE",
});

// Empresa 1 --- N Producto
Empresa.hasMany(Producto, {
  foreignKey: "empresa_id",
  as: "productos",
  onDelete: "CASCADE",
});
Producto.belongsTo(Empresa, {
  foreignKey: "empresa_id",
  as: "empresa",
  onDelete: "CASCADE",
});

// Producto 1 --- N Publicidad
Producto.hasMany(Publicidad, {
  foreignKey: "producto_id",
  as: "publicidades",
  onDelete: "CASCADE",
});
Publicidad.belongsTo(Producto, {
  foreignKey: "producto_id",
  as: "producto",
  onDelete: "CASCADE",
});

Producto.hasMany(Imagen, {
  foreignKey: "producto_id",
  as: "imagenes",
  onDelete: "CASCADE",
});

Imagen.belongsTo(Producto, {
  foreignKey: "producto_id",
  as: "producto",
  onDelete: "CASCADE",
});
module.exports = {
  sequelize,
  Usuario,
  Empresa,
  Producto,
  Imagen,
  Publicidad,
};
