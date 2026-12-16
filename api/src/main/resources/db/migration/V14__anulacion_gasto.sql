-- HU-33 (B-06): anulacion logica y auditada de gastos del mes operativo actual.
ALTER TABLE gasto
    ADD COLUMN anulado BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN motivo_anulacion VARCHAR(120),
    ADD COLUMN anulado_por BIGINT REFERENCES usuario (id),
    ADD COLUMN anulado_en TIMESTAMPTZ,
    ADD CONSTRAINT ck_gasto_anulacion CHECK (
        (anulado = FALSE AND motivo_anulacion IS NULL AND anulado_por IS NULL AND anulado_en IS NULL)
        OR (anulado = TRUE AND motivo_anulacion IS NOT NULL AND anulado_por IS NOT NULL AND anulado_en IS NOT NULL)
    );
