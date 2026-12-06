package pe.cevicherialourdes.reportes.domain.model;

import java.util.Objects;

import pe.cevicherialourdes.shared.domain.model.Dinero;

/**
 * Lo vendido de un producto (y presentacion, si es bebida) en cuentas PAGADA. {@code importe} = suma de cantidad por
 * precio congelado (RN-02).
 */
public record VentaProducto(Long productoId, Long presentacionId, String descripcion, String categoria, long cantidad,
                            Dinero importe) {

    public VentaProducto {
        Objects.requireNonNull(productoId, "productoId");
        Objects.requireNonNull(descripcion, "descripcion");
        Objects.requireNonNull(importe, "importe");
    }
}
