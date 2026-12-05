-- Auditoria de caja y cobro: quien abrio y cerro la caja (HU-18, HU-21) y quien cobro cada pago (HU-19).
-- Siempre el usuario autenticado del JWT, nunca un dato del cuerpo. Las fechas ya existen desde V1 y salen
-- del Clock: caja.abierta_en, caja.cerrada_en, pago.registrado_en (= cobrado en).
ALTER TABLE caja ADD COLUMN abierta_por BIGINT REFERENCES usuario (id);
ALTER TABLE caja ADD COLUMN cerrada_por BIGINT REFERENCES usuario (id);
ALTER TABLE pago ADD COLUMN cobrado_por BIGINT REFERENCES usuario (id);

-- Obligatorias para toda fila nueva o modificada. NOT VALID: no se revisan las filas que ya existan (anteriores
-- a esta migracion no hay de quien tomar el usuario), asi la migracion no falla en una base con datos.
ALTER TABLE caja ADD CONSTRAINT ck_caja_abierta_por CHECK (abierta_por IS NOT NULL) NOT VALID;
ALTER TABLE caja ADD CONSTRAINT ck_caja_cerrada_por
    CHECK ((estado = 'ABIERTA' AND cerrada_por IS NULL) OR (estado = 'CERRADA' AND cerrada_por IS NOT NULL)) NOT VALID;
ALTER TABLE pago ADD CONSTRAINT ck_pago_cobrado_por CHECK (cobrado_por IS NOT NULL) NOT VALID;
