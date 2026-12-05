package pe.cevicherialourdes.pedidos.domain.model;

import java.util.Objects;

import pe.cevicherialourdes.shared.domain.exception.ReglaNegocioException;
import pe.cevicherialourdes.shared.domain.model.Dinero;

/**
 * Una linea del pedido. El precio unitario se congela al registrarla (RN-02): si despues cambia la carta,
 * la cuenta no cambia.
 * <p>
 * {@code descripcion}, {@code requiereCocina} y {@code esTaper} vienen de la carta al momento de pedir; no se
 * guardan en {@code detalle_pedido} (se leen del producto cuando se necesitan).
 */
public final class DetallePedido {

    public static final int CANTIDAD_MAXIMA = 99;

    private final Long id;
    private final Long productoId;
    private final Long presentacionId;
    private final String descripcion;
    private final int cantidad;
    private final Dinero precioUnitario;
    private final boolean requiereCocina;
    private final boolean esTaper;

    private DetallePedido(Long id, Long productoId, Long presentacionId, String descripcion, int cantidad,
                          Dinero precioUnitario, boolean requiereCocina, boolean esTaper) {
        this.id = id;
        this.productoId = Objects.requireNonNull(productoId, "productoId");
        this.presentacionId = presentacionId;
        this.descripcion = descripcion;
        this.cantidad = cantidad;
        this.precioUnitario = Objects.requireNonNull(precioUnitario, "precioUnitario");
        this.requiereCocina = requiereCocina;
        this.esTaper = esTaper;
    }

    public static DetallePedido nuevo(ProductoVendible producto, int cantidad) {
        Objects.requireNonNull(producto, "producto");
        if (!producto.vendible()) {
            throw new ReglaNegocioException("PRODUCTO_NO_DISPONIBLE",
                    "'" + producto.descripcion() + "' no esta disponible (agotado o fuera de la carta)");
        }
        if (cantidad < 1 || cantidad > CANTIDAD_MAXIMA) {
            throw new ReglaNegocioException("CANTIDAD_INVALIDA",
                    "La cantidad debe estar entre 1 y " + CANTIDAD_MAXIMA);
        }
        return new DetallePedido(null, producto.productoId(), producto.presentacionId(), producto.descripcion(),
                cantidad, producto.precio(), producto.requiereCocina(), producto.esTaper());
    }

    public static DetallePedido reconstituir(Long id, Long productoId, Long presentacionId, String descripcion,
                                             int cantidad, Dinero precioUnitario, boolean requiereCocina,
                                             boolean esTaper) {
        return new DetallePedido(Objects.requireNonNull(id, "id"), productoId, presentacionId, descripcion, cantidad,
                precioUnitario, requiereCocina, esTaper);
    }

    /** precio unitario x cantidad. */
    public Dinero importe() {
        return precioUnitario.multiplicar(cantidad);
    }

    public Long getId() {
        return id;
    }

    public Long getProductoId() {
        return productoId;
    }

    public Long getPresentacionId() {
        return presentacionId;
    }

    public String getDescripcion() {
        return descripcion;
    }

    public int getCantidad() {
        return cantidad;
    }

    public Dinero getPrecioUnitario() {
        return precioUnitario;
    }

    /** RN-06: bebidas y taper no van a la cola de cocina. */
    public boolean requiereCocina() {
        return requiereCocina;
    }

    public boolean esTaper() {
        return esTaper;
    }
}
