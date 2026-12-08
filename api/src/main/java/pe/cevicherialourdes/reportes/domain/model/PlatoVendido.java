package pe.cevicherialourdes.reportes.domain.model;

import java.util.Objects;

import pe.cevicherialourdes.shared.domain.model.Dinero;

/**
 * HU-26: porciones vendidas de un plato en cuentas PAGADA (RN-09). {@code importe}: cantidad por precio congelado
 * (RN-02). {@code posicion}: 1 = el mas vendido.
 */
public record PlatoVendido(int posicion, Long productoId, String nombre, long cantidad, Dinero importe) {

    public PlatoVendido {
        if (posicion < 1) {
            throw new IllegalArgumentException("La posicion empieza en 1");
        }
        Objects.requireNonNull(productoId, "productoId");
        Objects.requireNonNull(nombre, "nombre");
        Objects.requireNonNull(importe, "importe");
    }
}
