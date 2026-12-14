-- =====================================================================
-- AgroTech · Migración 007 · Cambio de estado de la cuenta para la sincronización (R-09, AT-04-003)
-- Suspender o reactivar a un productor no toca sus productos: el pull incremental (GET /sync/pull)
-- no retiraba ni reponía su catálogo en la copia local. usuario.actualizado_en no sirve como señal:
-- cambia también con cada edición del perfil o inicio de sesión y reenviaría catálogos completos.
-- estado_cambiado_en solo cambia cuando cambia usuario.estado.
-- =====================================================================

ALTER TABLE usuario ADD COLUMN estado_cambiado_en TIMESTAMPTZ NOT NULL DEFAULT now();

CREATE FUNCTION fn_usuario_estado_cambiado() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.estado IS DISTINCT FROM OLD.estado THEN
    NEW.estado_cambiado_en := now();
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER tg_usuario_estado_cambiado BEFORE UPDATE OF estado ON usuario
  FOR EACH ROW EXECUTE FUNCTION fn_usuario_estado_cambiado();

-- GET /sync/pull: productores cuya cuenta cambió de estado después de la marca.
CREATE INDEX ix_usuario_estado_cambiado ON usuario (estado_cambiado_en);
