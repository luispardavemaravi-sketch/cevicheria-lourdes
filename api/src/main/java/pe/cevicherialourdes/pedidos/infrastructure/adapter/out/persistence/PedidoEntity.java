package pe.cevicherialourdes.pedidos.infrastructure.adapter.out.persistence;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

import jakarta.persistence.CascadeType;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.OneToMany;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import pe.cevicherialourdes.pedidos.domain.model.DetallePedido;
import pe.cevicherialourdes.pedidos.domain.model.EstadoPedido;
import pe.cevicherialourdes.pedidos.domain.model.Pedido;

@Entity
@Table(name = "pedido")
class PedidoEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    /** Solo el id: la cuenta es otro agregado. */
    @Column(name = "cuenta_id", nullable = false)
    private Long cuentaId;

    @Column(name = "creado_por", nullable = false)
    private Long creadoPor;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 12)
    private EstadoPedido estado;

    @Column(name = "creado_en", nullable = false)
    private Instant creadoEn;

    @Column(name = "listo_en")
    private Instant listoEn;

    @Column(name = "entregado_en")
    private Instant entregadoEn;

    /** HU-15: bloqueo optimista (V6). */
    @Version
    private Long version;

    @OneToMany(mappedBy = "pedido", cascade = {CascadeType.PERSIST, CascadeType.MERGE})
    private List<DetallePedidoEntity> detalles = new ArrayList<>();

    protected PedidoEntity() {
    }

    static PedidoEntity desde(Pedido p) {
        PedidoEntity e = new PedidoEntity();
        e.id = p.getId();
        e.cuentaId = p.getCuentaId();
        e.creadoPor = p.getCreadoPor();
        e.estado = p.getEstado();
        e.creadoEn = p.getCreadoEn();
        e.listoEn = p.getListoEn();
        e.entregadoEn = p.getEntregadoEn();
        p.getDetalles().forEach(d -> e.detalles.add(DetallePedidoEntity.desde(d, e)));
        return e;
    }

    /**
     * @param original el pedido que se guardo: aporta lo que no esta en la tabla (descripcion, si va a cocina).
     *                 Los detalles conservan el orden de la lista.
     */
    Pedido aDominio(Pedido original) {
        List<DetallePedido> fuente = original.getDetalles();
        List<DetallePedido> resultado = new ArrayList<>(detalles.size());
        for (int i = 0; i < detalles.size(); i++) {
            resultado.add(detalles.get(i).aDominio(fuente.get(i)));
        }
        return Pedido.reconstituir(id, cuentaId, creadoPor, estado, creadoEn, listoEn, entregadoEn, resultado,
                version);
    }

    /** Pedido con las lineas ya leidas aparte (con descripcion de la carta). */
    Pedido aDominio(List<DetallePedido> lineas) {
        return Pedido.reconstituir(id, cuentaId, creadoPor, estado, creadoEn, listoEn, entregadoEn, lineas, version);
    }

    Long getId() {
        return id;
    }

    Long getVersion() {
        return version;
    }

    /** HU-15: solo los campos que cambian con el estado; Hibernate sube la version al hacer flush. */
    void copiarEstado(Pedido p) {
        estado = p.getEstado();
        listoEn = p.getListoEn();
        entregadoEn = p.getEntregadoEn();
    }
}
