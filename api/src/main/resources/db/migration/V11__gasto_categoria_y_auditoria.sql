-- HU-22 / HU-23: categorias cerradas por tipo y auditoria de quien registro el gasto (del JWT) y cuando (Clock).
ALTER TABLE gasto ADD COLUMN registrado_por BIGINT REFERENCES usuario (id);
ALTER TABLE gasto ADD COLUMN registrado_en TIMESTAMPTZ;

-- NOT VALID: obligatorias para toda fila nueva o modificada sin revisar las que ya existan (mismo criterio que V9).
ALTER TABLE gasto ADD CONSTRAINT ck_gasto_registrado
    CHECK (registrado_por IS NOT NULL AND registrado_en IS NOT NULL) NOT VALID;

-- Enum CategoriaGasto: las de DIARIO y las de FIJO no se mezclan.
ALTER TABLE gasto ADD CONSTRAINT ck_gasto_categoria CHECK (
    (tipo = 'DIARIO' AND categoria IN ('PESCADO_MARISCOS', 'POTA', 'VERDURAS', 'ABARROTES', 'BEBIDAS', 'OTROS'))
    OR (tipo = 'FIJO' AND categoria IN ('LOCAL', 'LUZ', 'AGUA', 'GAS', 'OTROS_FIJOS'))) NOT VALID;

-- Un gasto diario pertenece al mes de su fecha; uno fijo no tiene fecha (solo mes).
ALTER TABLE gasto ADD CONSTRAINT ck_gasto_fecha_mes CHECK (
    (tipo = 'DIARIO' AND fecha IS NOT NULL AND mes = to_char(fecha, 'YYYY-MM'))
    OR (tipo = 'FIJO' AND fecha IS NULL)) NOT VALID;

-- HU-25: gastos diarios por dia (dias con ventas y sin gasto).
CREATE INDEX ix_gasto_fecha ON gasto (fecha) WHERE tipo = 'DIARIO';
