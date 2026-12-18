-- Migra una base creada con el bd.sql anterior al esquema v2 sin perder datos.
BEGIN;

ALTER TABLE empresa
  ADD COLUMN IF NOT EXISTS telefono VARCHAR(30),
  ADD COLUMN IF NOT EXISTS direccion VARCHAR(300),
  ADD COLUMN IF NOT EXISTS instagram VARCHAR(100),
  ADD COLUMN IF NOT EXISTS colores JSONB NOT NULL DEFAULT '[]',
  ADD COLUMN IF NOT EXISTS tipografia VARCHAR(30) NOT NULL DEFAULT 'moderna',
  ADD COLUMN IF NOT EXISTS voz JSONB NOT NULL DEFAULT '{"cercania":60,"humor":40,"premium":50}',
  ADD COLUMN IF NOT EXISTS palabras_si JSONB NOT NULL DEFAULT '[]',
  ADD COLUMN IF NOT EXISTS palabras_no JSONB NOT NULL DEFAULT '[]',
  ADD COLUMN IF NOT EXISTS logo BYTEA,
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- Pasar los campos de dirección antiguos a "direccion" y el teléfono a texto
UPDATE empresa SET
  direccion = concat_ws(', ',
    nullif(trim(concat_ws(' ', calle, numero_exterior::text, CASE WHEN numero_interior IS NOT NULL THEN 'int. ' || numero_interior END)), ''),
    colonia, municipio, estado, pais),
  telefono = telefono_celular::text
WHERE direccion IS NULL;

ALTER TABLE empresa
  DROP COLUMN IF EXISTS calle,
  DROP COLUMN IF EXISTS numero_exterior,
  DROP COLUMN IF EXISTS numero_interior,
  DROP COLUMN IF EXISTS colonia,
  DROP COLUMN IF EXISTS municipio,
  DROP COLUMN IF EXISTS estado,
  DROP COLUMN IF EXISTS pais,
  DROP COLUMN IF EXISTS telefono_celular;
ALTER TABLE empresa ALTER COLUMN descripcion SET DEFAULT '';

ALTER TABLE producto
  ADD COLUMN IF NOT EXISTS atributos JSONB NOT NULL DEFAULT '[]',
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE producto ALTER COLUMN descripcion SET DEFAULT '';

ALTER TABLE publicidad
  ADD COLUMN IF NOT EXISTS mime VARCHAR(40) NOT NULL DEFAULT 'image/png',
  ADD COLUMN IF NOT EXISTS caption TEXT,
  ADD COLUMN IF NOT EXISTS formato VARCHAR(20) NOT NULL DEFAULT 'post',
  ADD COLUMN IF NOT EXISTS objetivo VARCHAR(40),
  ADD COLUMN IF NOT EXISTS tono VARCHAR(40),
  ADD COLUMN IF NOT EXISTS puntaje FLOAT,
  ADD COLUMN IF NOT EXISTS revision JSONB,
  ADD COLUMN IF NOT EXISTS frases JSONB NOT NULL DEFAULT '[]',
  ADD COLUMN IF NOT EXISTS estado VARCHAR(20) NOT NULL DEFAULT 'borrador',
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP;

CREATE TABLE IF NOT EXISTS session (
  sid VARCHAR NOT NULL PRIMARY KEY,
  sess JSON NOT NULL,
  expire TIMESTAMP(6) NOT NULL
);
CREATE INDEX IF NOT EXISTS "IDX_session_expire" ON session (expire);

COMMIT;
