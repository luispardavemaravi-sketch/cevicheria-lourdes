-- B-05: deja activos exactamente los 9 insumos de la cuadricula, en este orden, sin borrar filas
-- (aviso_insumo.insumo_id referencia insumo por FK). Compara sin mayusculas como ux_insumo_nombre_ci (V7).

UPDATE insumo
SET activo = FALSE,
    orden = CASE WHEN orden < 10 THEN orden + 10 ELSE orden END
WHERE lower(nombre) NOT IN (
  'ceviche',
  'jugo de ceviche',
  'pescado de ceviche',
  'cancha',
  'camote',
  'chicharrón',
  'cebolla',
  'fideos',
  'arroz con mariscos'
);

INSERT INTO insumo (nombre, orden, activo) VALUES
  ('Ceviche',            1, TRUE),
  ('Jugo de ceviche',    2, TRUE),
  ('Pescado de ceviche', 3, TRUE),
  ('Cancha',             4, TRUE),
  ('Camote',             5, TRUE),
  ('Chicharrón',         6, TRUE),
  ('Cebolla',            7, TRUE),
  ('Fideos',             8, TRUE),
  ('Arroz con mariscos', 9, TRUE)
ON CONFLICT (lower(nombre)) DO UPDATE
SET nombre = EXCLUDED.nombre,
    orden  = EXCLUDED.orden,
    activo = TRUE;
