-- HU-02 / issue #10: cada JWT lleva la version de credenciales del usuario (claim "ver"). Desactivar, cambiar PIN o
-- cambiar rol la incrementa y los tokens anteriores dejan de servir en el siguiente request (REST o STOMP CONNECT).
ALTER TABLE usuario ADD COLUMN version_credenciales BIGINT NOT NULL DEFAULT 0
    CONSTRAINT ck_usuario_version_credenciales CHECK (version_credenciales >= 0);

-- HU-02: listar usuarios paginado por nombre.
CREATE INDEX ix_usuario_nombre ON usuario (nombre, id);
