-- Varias cuentas por red y por empresa, TikTok y tokens que vencen.
BEGIN;

ALTER TABLE cuenta_social
  ALTER COLUMN externo_id TYPE VARCHAR(128),
  ADD COLUMN IF NOT EXISTS token_expira TIMESTAMP,
  ADD COLUMN IF NOT EXISTS refresh_cifrado TEXT,
  ADD COLUMN IF NOT EXISTS refresh_expira TIMESTAMP,
  ADD COLUMN IF NOT EXISTS estadisticas JSONB;

ALTER TABLE publicacion_social
  ADD COLUMN IF NOT EXISTS envio_id VARCHAR(100),
  ADD COLUMN IF NOT EXISTS opciones JSONB;

-- Para revisar rápido si una cuenta ya está conectada en otra empresa
CREATE INDEX IF NOT EXISTS cuenta_social_red_externo ON cuenta_social (red, externo_id);

COMMIT;
