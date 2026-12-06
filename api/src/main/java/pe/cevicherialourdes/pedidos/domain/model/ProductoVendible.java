package pe.cevicherialourdes.pedidos.domain.model;

import java.util.Map;
import java.util.Objects;

import pe.cevicherialourdes.shared.domain.model.Dinero;

/**
 * Lo que el pedido necesita saber de un producto de la carta en el momento de registrarlo.
 * El precio ya viene resuelto (con la presentacion, si es bebida) y queda congelado en el detalle (RN-02).
 *
 * @param descripcion nombre para la comanda, con la presentacion si la hay ("Inca Kola 1 L")
 * @param enCarta         activo en la carta (no dado de baja, HU-03)
 * @param agotado         HU-06: marcado agotado por ADMIN o COCINA
 * @param acompanamientos HU-05/HU-09: id -> nombre de los acompanamientos que trae el plato (vacio si no es plato)
 */
public record ProductoVendible(Long productoId, Long presentacionId, String descripcion, Dinero precio,
                               boolean requiereCocina, boolean esTaper, boolean enCarta, boolean agotado,
                               Map<Long, String> acompanamientos) {

    public ProductoVendible {
        Objects.requireNonNull(productoId, "productoId");
        Objects.requireNonNull(descripcion, "descripcion");
        Objects.requireNonNull(precio, "precio");
        acompanamientos = acompanamientos == null ? Map.of() : Map.copyOf(acompanamientos);
    }

    /** No agotado. */
    public ProductoVendible(Long productoId, Long presentacionId, String descripcion, Dinero precio,
                            boolean requiereCocina, boolean esTaper, boolean enCarta,
                            Map<Long, String> acompanamientos) {
        this(productoId, presentacionId, descripcion, precio, requiereCocina, esTaper, enCarta, false,
                acompanamientos);
    }

    /** Producto sin acompanamientos (bebida, taper o plato sin guarniciones), no agotado. */
    public ProductoVendible(Long productoId, Long presentacionId, String descripcion, Dinero precio,
                            boolean requiereCocina, boolean esTaper, boolean enCarta) {
        this(productoId, presentacionId, descripcion, precio, requiereCocina, esTaper, enCarta, false, Map.of());
    }
}
