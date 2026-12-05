-- Issue #14: Idempotency-Key en los POST que crean pedidos o cobran. Un reintento del mozo (red inestable,
-- doble toque) con la misma clave devuelve la respuesta guardada en vez de crear otro pedido o pago.
-- La fila se reserva (EN_PROCESO) antes de ejecutar y se completa con la respuesta 2xx; vence a las 24 h.
CREATE TABLE solicitud_idempotente (
    clave        UUID         PRIMARY KEY,
    huella       VARCHAR(64)  NOT NULL CHECK (char_length(huella) = 64),
    estado       VARCHAR(12)  NOT NULL CHECK (estado IN ('EN_PROCESO', 'COMPLETADA')),
    status_http  SMALLINT     CHECK (status_http BETWEEN 200 AND 299),
    content_type VARCHAR(100),
    cuerpo       TEXT,
    creada_en    TIMESTAMPTZ  NOT NULL,
    expira_en    TIMESTAMPTZ  NOT NULL,
    CONSTRAINT ck_solicitud_completa CHECK ((estado = 'COMPLETADA') = (status_http IS NOT NULL)),
    CONSTRAINT ck_solicitud_expira CHECK (expira_en > creada_en)
);

-- Limpieza periodica de vencidas.
CREATE INDEX ix_solicitud_idempotente_expira ON solicitud_idempotente (expira_en);
