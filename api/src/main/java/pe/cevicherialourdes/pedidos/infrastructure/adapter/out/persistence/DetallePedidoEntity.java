package pe.cevicherialourdes.pedidos.infrastructure.adapter.out.persistence;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;

import jakarta.persistence.CollectionTable;
import jakarta.persistence.Column;
import jakarta.persistence.ElementCollection;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import pe.cevicherialourdes.pedidos.domain.model.AcompanamientoQuitado;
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

    /** HU-09. */
    @Column(length = 80)
    private String nota;

    /** HU-09: solo los ids; el nombre se lee del catalogo de acompanamientos cuando se necesita. */
    @ElementCollection
    @CollectionTable(name = "detalle_sin_acompanamiento", joinColumns = @JoinColumn(name = "detalle_id"))
    @Column(name = "acompanamiento_id", nullable = false)
    private Set<Long> sinAcompanamientos = new HashSet<>();

    @Column(nullable = false)
    private boolean anulado;

    /** HU-12 (RN-10): auditoria de la anulacion; el CHECK de V1 exige los tres cuando anulado = TRUE. */
    @Column(name = "motivo_anulacion", length = 120)
    private String motivoAnulacion;

    @Column(name = "anulado_por")
    private Long anuladoPor;

    @Column(name = "anulado_en")
    private Instant anuladoEn;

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
        e.nota = d.getNota();
        d.getSinAcompanamientos().forEach(a -> e.sinAcompanamientos.add(a.id()));
        e.anulado = false;
        return e;
    }

    Long pedidoId() {
        return pedido.getId();
    }

    /** HU-12: anulacion logica; la linea se conserva para auditoria. */
    void anular(String motivo, Long por, Instant en) {
        anulado = true;
        motivoAnulacion = motivo;
        anuladoPor = por;
        anuladoEn = en;
    }

    DetallePedido aDominio(DetallePedido original) {
        var nombres = original.getSinAcompanamientos().stream()
                .collect(Collectors.toMap(AcompanamientoQuitado::id, Function.identity()));
        List<AcompanamientoQuitado> quitados = sinAcompanamientos.stream().map(nombres::get).toList();
        return DetallePedido.reconstituir(id, productoId, presentacionId, original.getDescripcion(), cantidad,
                Dinero.de(precioUnitario), original.requiereCocina(), original.esTaper(), nota, quitados);
    }
}
