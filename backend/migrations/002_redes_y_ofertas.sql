-- Tipos de oferta (no solo productos) y publicación en Instagram / Facebook.
BEGIN;

ALTER TABLE producto
  ADD COLUMN IF NOT EXISTS tipo VARCHAR(20) NOT NULL DEFAULT 'producto',
  ADD COLUMN IF NOT EXISTS detalles JSONB NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS enlace VARCHAR(500);
ALTER TABLE producto ALTER COLUMN precio DROP NOT NULL;

CREATE TABLE IF NOT EXISTS cuenta_social (
    id VARCHAR(36) PRIMARY KEY,
    empresa_id VARCHAR(36) NOT NULL REFERENCES empresa (id) ON DELETE CASCADE,
    red VARCHAR(20) NOT NULL,
    externo_id VARCHAR(64) NOT NULL,
    pagina_id VARCHAR(64),
    nombre VARCHAR(200) NOT NULL,
    usuario VARCHAR(100),
    avatar_url TEXT,
    seguidores INTEGER,
    token_cifrado TEXT NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (empresa_id, red, externo_id)
);

CREATE TABLE IF NOT EXISTS publicacion_social (
    id VARCHAR(36) PRIMARY KEY,
    publicidad_id VARCHAR(36) NOT NULL REFERENCES publicidad (id) ON DELETE CASCADE,
    cuenta_id VARCHAR(36) NOT NULL REFERENCES cuenta_social (id) ON DELETE CASCADE,
    red VARCHAR(20) NOT NULL,
    estado VARCHAR(20) NOT NULL,
    programada_para TIMESTAMP NOT NULL,
    publicada_en TIMESTAMP,
    externo_id VARCHAR(100),
    permalink TEXT,
    caption TEXT,
    error TEXT,
    intentos INTEGER NOT NULL DEFAULT 0,
    metricas JSONB,
    metricas_en TIMESTAMP,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS publicacion_social_publicidad_id ON publicacion_social (publicidad_id);
CREATE INDEX IF NOT EXISTS publicacion_social_cuenta_id ON publicacion_social (cuenta_id);
CREATE INDEX IF NOT EXISTS publicacion_social_cola ON publicacion_social (estado, programada_para);

COMMIT;
