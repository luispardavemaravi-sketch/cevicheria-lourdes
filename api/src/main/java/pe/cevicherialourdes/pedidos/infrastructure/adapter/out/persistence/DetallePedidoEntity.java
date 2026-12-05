package pe.cevicherialourdes.pedidos.infrastructure.adapter.out.persistence;

import java.math.BigDecimal;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import pe.cevicherialourdes.pedidos.domain.model.DetallePedido;
import pe.cevicherialourdes.shared.domain.model.Dinero;

@Entity
@Table(name = "detalle_pedido")
class DetallePedidoEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "pedido_id", nullable = false)
    private PedidoEntity pedido;

    @Column(name = "producto_id", nullable = false)
    private Long productoId;

    @Column(name = "presentacion_id")
    private Long presentacionId;

    @Column(nullable = false)
    private short cantidad;

    /** RN-02: precio congelado al registrar. */
    @Column(name = "precio_unitario", nullable = false, precision = 8, scale = 2)
    private BigDecimal precioUnitario;

    @Column(nullable = false)
    private boolean anulado;

    protected DetallePedidoEntity() {
    }

    static DetallePedidoEntity desde(DetallePedido d, PedidoEntity pedido) {
        DetallePedidoEntity e = new DetallePedidoEntity();
        e.id = d.getId();
        e.pedido = pedido;
        e.productoId = d.getProductoId();
        e.presentacionId = d.getPresentacionId();
        e.cantidad = (short) d.getCantidad();
        e.precioUnitario = d.getPrecioUnitario().monto();
        e.anulado = false;
        return e;
    }

    DetallePedido aDominio(DetallePedido original) {
        return DetallePedido.reconstituir(id, productoId, presentacionId, original.getDescripcion(), cantidad,
                Dinero.de(precioUnitario), original.requiereCocina(), original.esTaper());
    }
}
