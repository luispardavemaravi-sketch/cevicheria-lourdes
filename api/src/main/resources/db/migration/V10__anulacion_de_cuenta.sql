-- HU-31 / RN-20: anular una cuenta ABIERTA (ADMIN, motivo obligatorio). ANULADA es inmutable y no suma en ventas.
-- Auditoria: quien (JWT), cuando (Clock) y por que.
ALTER TABLE cuenta ADD COLUMN anulada_por BIGINT REFERENCES usuario (id);
ALTER TABLE cuenta ADD COLUMN anulada_en TIMESTAMPTZ;
ALTER TABLE cuenta ADD COLUMN motivo_anulacion VARCHAR(200);

-- Los CHECK de estado de V1 no tienen nombre propio: se buscan por su definicion para no depender del nombre
-- que les puso PostgreSQL. Son los dos que mencionan "estado" (el de valores y el de pagada_en).
DO $$
DECLARE
  r record;
BEGIN
  FOR r IN SELECT conname FROM pg_constraint
           WHERE conrelid = 'cuenta'::regclass AND contype = 'c' AND pg_get_constraintdef(oid) LIKE '%estado%'
  LOOP
    EXECUTE format('ALTER TABLE cuenta DROP CONSTRAINT %I', r.conname);
  END LOOP;
END $$;

ALTER TABLE cuenta ADD CONSTRAINT ck_cuenta_estado CHECK (estado IN ('ABIERTA', 'PAGADA', 'ANULADA'));
ALTER TABLE cuenta ADD CONSTRAINT ck_cuenta_estado_fechas CHECK (
     (estado = 'ABIERTA' AND pagada_en IS NULL AND anulada_en IS NULL)
  OR (estado = 'PAGADA'  AND pagada_en IS NOT NULL AND anulada_en IS NULL)
  OR (estado = 'ANULADA' AND pagada_en IS NULL AND anulada_en IS NOT NULL AND anulada_por IS NOT NULL
      AND motivo_anulacion IS NOT NULL AND char_length(btrim(motivo_anulacion)) > 0));
