package pe.cevicherialourdes.pedidos.domain.model;

import java.util.Objects;

import pe.cevicherialourdes.shared.domain.model.Dinero;

/**
 * Lo que el pedido necesita saber de un producto de la carta en el momento de registrarlo.
 * El precio ya viene resuelto (con la presentacion, si es bebida) y queda congelado en el detalle (RN-02).
 *
 * @param descripcion nombre para la comanda, con la presentacion si la hay ("Inca Kola 1 L")
 * @param vendible    activo y no agotado
 */
public record ProductoVendible(Long productoId, Long presentacionId, String descripcion, Dinero precio,
                               boolean requiereCocina, boolean esTaper, boolean vendible) {

    public ProductoVendible {
        Objects.requireNonNull(productoId, "productoId");
        Objects.requireNonNull(descripcion, "descripcion");
        Objects.requireNonNull(precio, "precio");
    }
}
