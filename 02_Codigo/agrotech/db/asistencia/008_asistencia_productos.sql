-- Activación explícita de la asistencia, después de las migraciones base.
CREATE TABLE asistencia_borrador (
  id uuid PRIMARY KEY,
  productor uuid NOT NULL REFERENCES usuario(id_usuario),
  portada uuid,
  actualizado timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE asistencia_solicitud (
  id uuid PRIMARY KEY,
  borrador uuid NOT NULL REFERENCES asistencia_borrador(id),
  productor uuid NOT NULL REFERENCES usuario(id_usuario),
  tipo text NOT NULL CHECK (tipo IN ('imagen', 'texto')),
  nombre text NOT NULL,
  clave text NOT NULL,
  proveedor text NOT NULL CHECK (proveedor IN ('simulado', 'cloudflare')),
  estado text NOT NULL CHECK (estado IN ('pendiente', 'lista', 'fallida', 'vencida')),
  consumo boolean NOT NULL DEFAULT false,
  creada timestamptz NOT NULL DEFAULT now(),
  imagen uuid REFERENCES asistencia_solicitud(id),
  reutilizable boolean NOT NULL DEFAULT false,
  texto jsonb,
  error text,
  variante boolean NOT NULL DEFAULT false
);

ALTER TABLE asistencia_borrador
  ADD CONSTRAINT asistencia_borrador_portada_fk FOREIGN KEY (portada) REFERENCES asistencia_solicitud(id);
CREATE INDEX asistencia_cuota ON asistencia_solicitud (tipo, proveedor, creada, productor) WHERE consumo;
CREATE INDEX asistencia_biblioteca ON asistencia_solicitud (productor, clave, creada DESC) WHERE reutilizable;
CREATE INDEX asistencia_borradores_productor ON asistencia_borrador (productor, actualizado DESC);
CREATE INDEX asistencia_imagen_referencia ON asistencia_solicitud (imagen) WHERE imagen IS NOT NULL;
