DROP TABLE IF EXISTS publicidad;

DROP TABLE IF EXISTS imagen;

DROP TABLE IF EXISTS producto;

DROP TABLE IF EXISTS empresa;

DROP TABLE IF EXISTS usuario;

CREATE TABLE usuario (
    id VARCHAR(36) PRIMARY KEY,
    password VARCHAR(128) NOT NULL,
    last_login TIMESTAMP,
    correo VARCHAR(254) NOT NULL UNIQUE,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    date_joined TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE empresa (
    id VARCHAR(36) PRIMARY KEY,
    nombre VARCHAR(200) NOT NULL,
    telefono_celular INTEGER NOT NULL,
    calle VARCHAR(250) NOT NULL,
    numero_exterior INTEGER NOT NULL,
    numero_interior INTEGER NOT NULL,
    colonia VARCHAR(250) NOT NULL,
    municipio VARCHAR(250) NOT NULL,
    estado VARCHAR(150) NOT NULL,
    pais VARCHAR(150) NOT NULL,
    giro VARCHAR(150) NOT NULL,
    descripcion VARCHAR(500) NOT NULL,
    usuario_id VARCHAR(36) NOT NULL,
    CONSTRAINT fk_empresa_usuario FOREIGN KEY (usuario_id) REFERENCES usuario (id) ON DELETE CASCADE DEFERRABLE INITIALLY DEFERRED
);

CREATE TABLE producto (
    id VARCHAR(36) PRIMARY KEY,
    nombre VARCHAR(200) NOT NULL,
    precio FLOAT NOT NULL,
    descripcion TEXT NOT NULL,
    empresa_id VARCHAR(36) NOT NULL,
    CONSTRAINT fk_producto_empresa FOREIGN KEY (empresa_id) REFERENCES empresa (id) ON DELETE CASCADE DEFERRABLE INITIALLY DEFERRED
);

CREATE TABLE imagen (
    id VARCHAR(36) PRIMARY KEY,
    foto BYTEA NOT NULL,
    nombre VARCHAR(200) NOT NULL,
    producto_id VARCHAR(36) NOT NULL,
    CONSTRAINT fk_imagen_producto FOREIGN KEY (producto_id) REFERENCES producto (id) ON DELETE CASCADE DEFERRABLE INITIALLY DEFERRED
);

CREATE TABLE publicidad (
    id VARCHAR(36) PRIMARY KEY,
    medio BYTEA,
    texto TEXT,
    producto_id VARCHAR(36) NOT NULL,
    CONSTRAINT fk_publicidad_producto FOREIGN KEY (producto_id) REFERENCES producto (id) ON DELETE CASCADE DEFERRABLE INITIALLY DEFERRED
);

INSERT INTO usuario (id,password,correo)
VALUES (
  '11111111-2222-3333-4444-555555555555',
  '$2b$10$PvtPk2czfO7J0vdvGlqKJengZnL5wPkStZFdNbidd7UP6qOXSJcba',
  'test@adbrain.com'
=======
    foto_id VARCHAR(36),
    CONSTRAINT fk_publicidad_producto FOREIGN KEY (producto_id) REFERENCES producto (id) ON DELETE CASCADE DEFERRABLE INITIALLY DEFERRED,
    CONSTRAINT fk_publicidad_imagen FOREIGN KEY (foto_id) REFERENCES imagen (id) ON DELETE SET NULL DEFERRABLE INITIALLY DEFERRED
>>>>>>> 8e421fcb3e3a4f45355a475d268a8835d2b23ebc
);