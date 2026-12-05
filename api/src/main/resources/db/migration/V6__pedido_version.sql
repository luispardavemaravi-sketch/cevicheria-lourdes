-- HU-15: bloqueo optimista en pedido. Cocina lo marca LISTO (y puede deshacerlo) mientras ADMIN puede anular
-- items (HU-12) o el mozo marcarlo ENTREGADO (HU-16): el segundo que escriba sobre una version vieja recibe 409.
ALTER TABLE pedido ADD COLUMN version BIGINT NOT NULL DEFAULT 0;
