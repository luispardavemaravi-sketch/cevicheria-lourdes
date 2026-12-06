package pe.cevicherialourdes.pedidos.domain.model;

public enum EstadoCuenta {
    ABIERTA,
    PAGADA,
    /** HU-31 (RN-20): inmutable, no suma en ventas. */
    ANULADA
}
