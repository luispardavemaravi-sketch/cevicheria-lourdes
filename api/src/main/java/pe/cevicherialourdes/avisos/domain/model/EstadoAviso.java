package pe.cevicherialourdes.avisos.domain.model;

/** HU-29: PENDIENTE -> PREPARANDO -> LISTO. */
public enum EstadoAviso {
    PENDIENTE,
    PREPARANDO,
    LISTO;

    /** El unico estado al que se puede pasar desde este; null si ya esta LISTO. */
    public EstadoAviso siguiente() {
        return switch (this) {
            case PENDIENTE -> PREPARANDO;
            case PREPARANDO -> LISTO;
            case LISTO -> null;
        };
    }
}
