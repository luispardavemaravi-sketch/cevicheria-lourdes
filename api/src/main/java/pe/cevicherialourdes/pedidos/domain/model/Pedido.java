package pe.cevicherialourdes.pedidos.domain.model;

import java.time.Instant;
import java.util.List;
import java.util.Objects;

import pe.cevicherialourdes.shared.domain.exception.ReglaNegocioException;
import pe.cevicherialourdes.shared.domain.model.Dinero;

/**
 * Lo que el mozo anota de una vez para una cuenta (HU-07). Una cuenta de mesa puede tener varios (HU-10).
 * <p>
 * RN-17: el estado inicial lo decide {@link #nuevo}: si ninguna linea requiere cocina (solo bebidas o taper,
 * RN-06) el pedido nace ENTREGADO, con {@code entregadoEn = creadoEn} y {@code listoEn = null} (nunca paso
 * por cocina); si alguna la requiere, nace PENDIENTE y va a la cola.
 */
public final class Pedido {

    public static final int MAX_LINEAS = 30;

    private final Long id;
    private final Long cuentaId;
    private final Long creadoPor;
    private final EstadoPedido estado;
    private final Instant creadoEn;
    private final Instant listoEn;
    private final Instant entregadoEn;
    private final List<DetallePedido> detalles;

    private Pedido(Long id, Long cuentaId, Long creadoPor, EstadoPedido estado, Instant creadoEn, Instant listoEn,
                   Instant entregadoEn, List<DetallePedido> detalles) {
        this.id = id;
        this.cuentaId = Objects.requireNonNull(cuentaId, "cuentaId");
        this.creadoPor = Objects.requireNonNull(creadoPor, "creadoPor");
        this.estado = Objects.requireNonNull(estado, "estado");
        this.creadoEn = Objects.requireNonNull(creadoEn, "creadoEn");
        this.listoEn = listoEn;
        this.entregadoEn = entregadoEn;
        this.detalles = List.copyOf(detalles);
    }

    /** Solo lo llama {@link Cuenta#registrarPedido}: un pedido siempre nace dentro de una cuenta abierta. */
    static Pedido nuevo(Long cuentaId, Long creadoPor, List<DetallePedido> detalles, Instant ahora) {
        if (detalles == null || detalles.isEmpty()) {
            throw new ReglaNegocioException("PEDIDO_VACIO", "El pedido debe tener al menos un item");
        }
        if (detalles.size() > MAX_LINEAS) {
            throw new ReglaNegocioException("PEDIDO_DEMASIADO_GRANDE",
                    "Un pedido admite como maximo " + MAX_LINEAS + " items");
        }
        Objects.requireNonNull(ahora, "ahora");
        boolean vaACocina = detalles.stream().anyMatch(DetallePedido::requiereCocina);
        if (vaACocina) {
            return new Pedido(null, cuentaId, creadoPor, EstadoPedido.PENDIENTE, ahora, null, null, detalles);
        }
        return new Pedido(null, cuentaId, creadoPor, EstadoPedido.ENTREGADO, ahora, null, ahora, detalles);
    }

    public static Pedido reconstituir(Long id, Long cuentaId, Long creadoPor, EstadoPedido estado, Instant creadoEn,
                                      Instant listoEn, Instant entregadoEn, List<DetallePedido> detalles) {
        return new Pedido(Objects.requireNonNull(id, "id"), cuentaId, creadoPor, estado, creadoEn, listoEn,
                entregadoEn, detalles);
    }

    /** Suma de los importes de sus lineas. */
    public Dinero subtotal() {
        return detalles.stream().map(DetallePedido::importe).reduce(Dinero.CERO, Dinero::sumar);
    }

    /** RN-06: solo estas lineas aparecen en la comanda. */
    public List<DetallePedido> detallesDeCocina() {
        return detalles.stream().filter(DetallePedido::requiereCocina).toList();
    }

    public boolean vaACocina() {
        return estado == EstadoPedido.PENDIENTE;
    }

    public Long getId() {
        return id;
    }

    public Long getCuentaId() {
        return cuentaId;
    }

    public Long getCreadoPor() {
        return creadoPor;
    }

    public EstadoPedido getEstado() {
        return estado;
    }

    public Instant getCreadoEn() {
        return creadoEn;
    }

    public Instant getListoEn() {
        return listoEn;
    }

    public Instant getEntregadoEn() {
        return entregadoEn;
    }

    public List<DetallePedido> getDetalles() {
        return detalles;
    }
}
