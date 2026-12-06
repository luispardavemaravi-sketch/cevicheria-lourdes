package pe.cevicherialourdes.cocina.domain.model;

import java.util.Objects;

/**
 * HU-17: porciones de un plato en el dia. {@code vendidas} = todas las pedidas que ya estan en cocina;
 * {@code pendientes} = las que aun no salen (pedido PENDIENTE). Preparadas = vendidas - pendientes.
 */
public record PorcionesPlato(Long productoId, String plato, long vendidas, long pendientes) {

    public PorcionesPlato {
        Objects.requireNonNull(productoId, "productoId");
        Objects.requireNonNull(plato, "plato");
        if (vendidas < 0 || pendientes < 0 || pendientes > vendidas) {
            throw new IllegalArgumentException("Porciones incoherentes: " + vendidas + " vendidas, " + pendientes
                    + " pendientes");
        }
    }

    public long preparadas() {
        return vendidas - pendientes;
    }
}
