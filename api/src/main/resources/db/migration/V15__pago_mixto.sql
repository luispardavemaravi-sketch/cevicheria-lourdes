-- HU-20 (RN-07): pago mixto EFECTIVO + YAPE. Maximo una fila de cada metodo por cuenta.
ALTER TABLE pago
    ADD CONSTRAINT ux_pago_cuenta_metodo UNIQUE (cuenta_id, metodo);
