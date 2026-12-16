package pe.cevicherialourdes.caja.domain.model;

/** HU-19 / HU-20: modalidad solicitada al cobrar una cuenta. MIXTO persiste dos filas en pago (EFECTIVO + YAPE). */
public enum ModalidadCobro {
    EFECTIVO,
    YAPE,
    MIXTO
}
