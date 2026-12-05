-- HU-30: nombres de insumo unicos sin importar mayusculas ("Cebolla" = "cebolla"), igual que V3 y V5.
-- El indice tambien evita duplicados si dos administradores guardan la lista a la vez.
CREATE UNIQUE INDEX ux_insumo_nombre_ci ON insumo (lower(nombre));
