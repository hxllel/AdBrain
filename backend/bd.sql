-- Esquema completo de AdBrain (instalación desde cero).
-- Para una base existente usa migrations/ en orden (001, 002…).

DROP TABLE IF EXISTS session;
DROP TABLE IF EXISTS publicacion_social;
DROP TABLE IF EXISTS cuenta_social;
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
    giro VARCHAR(150) NOT NULL,
    descripcion VARCHAR(500) NOT NULL DEFAULT '',
    telefono VARCHAR(30),
    direccion VARCHAR(300),
    instagram VARCHAR(100),
    colores JSONB NOT NULL DEFAULT '[]',
    tipografia VARCHAR(30) NOT NULL DEFAULT 'moderna',
    voz JSONB NOT NULL DEFAULT '{"cercania":60,"humor":40,"premium":50}',
    palabras_si JSONB NOT NULL DEFAULT '[]',
    palabras_no JSONB NOT NULL DEFAULT '[]',
    logo BYTEA,
    usuario_id VARCHAR(36) NOT NULL REFERENCES usuario (id) ON DELETE CASCADE,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX empresa_usuario_id ON empresa (usuario_id);

CREATE TABLE producto (
    id VARCHAR(36) PRIMARY KEY,
    tipo VARCHAR(20) NOT NULL DEFAULT 'producto',
    nombre VARCHAR(200) NOT NULL,
    precio FLOAT,
    descripcion TEXT NOT NULL DEFAULT '',
    atributos JSONB NOT NULL DEFAULT '[]',
    detalles JSONB NOT NULL DEFAULT '{}',
    enlace VARCHAR(500),
    empresa_id VARCHAR(36) NOT NULL REFERENCES empresa (id) ON DELETE CASCADE,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX producto_empresa_id ON producto (empresa_id);

CREATE TABLE imagen (
    id VARCHAR(36) PRIMARY KEY,
    foto BYTEA NOT NULL,
    nombre VARCHAR(200) NOT NULL,
    producto_id VARCHAR(36) NOT NULL REFERENCES producto (id) ON DELETE CASCADE
);

CREATE TABLE publicidad (
    id VARCHAR(36) PRIMARY KEY,
    medio BYTEA,
    mime VARCHAR(40) NOT NULL DEFAULT 'image/png',
    texto TEXT,
    caption TEXT,
    formato VARCHAR(20) NOT NULL DEFAULT 'post',
    objetivo VARCHAR(40),
    tono VARCHAR(40),
    puntaje FLOAT,
    revision JSONB,
    frases JSONB NOT NULL DEFAULT '[]',
    estado VARCHAR(20) NOT NULL DEFAULT 'borrador',
    producto_id VARCHAR(36) NOT NULL REFERENCES producto (id) ON DELETE CASCADE,
    foto_id VARCHAR(36) REFERENCES imagen (id) ON DELETE SET NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX publicidad_producto_id ON publicidad (producto_id);

CREATE TABLE cuenta_social (
    id VARCHAR(36) PRIMARY KEY,
    empresa_id VARCHAR(36) NOT NULL REFERENCES empresa (id) ON DELETE CASCADE,
    red VARCHAR(20) NOT NULL,
    externo_id VARCHAR(128) NOT NULL,
    pagina_id VARCHAR(64),
    nombre VARCHAR(200) NOT NULL,
    usuario VARCHAR(100),
    avatar_url TEXT,
    seguidores INTEGER,
    token_cifrado TEXT NOT NULL,
    token_expira TIMESTAMP,
    refresh_cifrado TEXT,
    refresh_expira TIMESTAMP,
    estadisticas JSONB,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (empresa_id, red, externo_id)
);

CREATE TABLE publicacion_social (
    id VARCHAR(36) PRIMARY KEY,
    publicidad_id VARCHAR(36) NOT NULL REFERENCES publicidad (id) ON DELETE CASCADE,
    cuenta_id VARCHAR(36) NOT NULL REFERENCES cuenta_social (id) ON DELETE CASCADE,
    red VARCHAR(20) NOT NULL,
    estado VARCHAR(20) NOT NULL,
    programada_para TIMESTAMP NOT NULL,
    publicada_en TIMESTAMP,
    externo_id VARCHAR(100),
    envio_id VARCHAR(100),
    opciones JSONB,
    permalink TEXT,
    caption TEXT,
    error TEXT,
    intentos INTEGER NOT NULL DEFAULT 0,
    metricas JSONB,
    metricas_en TIMESTAMP,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX cuenta_social_red_externo ON cuenta_social (red, externo_id);
CREATE INDEX publicacion_social_publicidad_id ON publicacion_social (publicidad_id);
CREATE INDEX publicacion_social_cuenta_id ON publicacion_social (cuenta_id);
CREATE INDEX publicacion_social_cola ON publicacion_social (estado, programada_para);

-- Tabla de sesiones (connect-pg-simple). El backend también la crea si falta.
CREATE TABLE session (
    sid VARCHAR NOT NULL PRIMARY KEY,
    sess JSON NOT NULL,
    expire TIMESTAMP(6) NOT NULL
);
CREATE INDEX "IDX_session_expire" ON session (expire);
