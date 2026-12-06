package pe.cevicherialourdes.pedidos.domain.model;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Objects;

import pe.cevicherialourdes.shared.domain.exception.ConflictoNegocioException;
import pe.cevicherialourdes.shared.domain.exception.ReglaNegocioException;
import pe.cevicherialourdes.shared.domain.model.Dinero;

/**
 * Lo que el mozo anota de una vez para una cuenta (HU-07). Una cuenta de mesa puede tener varios (HU-10).
 * <p>
 * RN-17: el estado inicial lo decide {@link #nuevo}: si ninguna linea requiere cocina (solo bebidas o taper,
 * RN-06) el pedido nace ENTREGADO, con {@code entregadoEn = creadoEn} y {@code listoEn = null} (nunca paso
 * por cocina); si alguna la requiere, nace PENDIENTE y va a la cola.
 * <p>
 * HU-15: cocina lo marca LISTO solo desde PENDIENTE y puede deshacerlo dentro de {@link #VENTANA_DESHACER},
 * medida con la hora que da el {@code Clock} del backend (nunca la del cliente). {@code version} es la del
 * bloqueo optimista: quien guarde sobre una version vieja pierde (409).
 */
public final class Pedido {

    public static final int MAX_LINEAS = 30;
    public static final Duration VENTANA_DESHACER = Duration.ofSeconds(10);

    private final Long id;
    private final Long cuentaId;
    private final Long creadoPor;
    private EstadoPedido estado;
    private final Instant creadoEn;
    private Instant listoEn;
    private Instant entregadoEn;
    private final List<DetallePedido> detalles;
    private final Long version;

    private Pedido(Long id, Long cuentaId, Long creadoPor, EstadoPedido estado, Instant creadoEn, Instant listoEn,
                   Instant entregadoEn, List<DetallePedido> detalles, Long version) {
        this.id = id;
        this.cuentaId = Objects.requireNonNull(cuentaId, "cuentaId");
        this.creadoPor = Objects.requireNonNull(creadoPor, "creadoPor");
        this.estado = Objects.requireNonNull(estado, "estado");
        this.creadoEn = Objects.requireNonNull(creadoEn, "creadoEn");
        this.listoEn = listoEn;
        this.entregadoEn = entregadoEn;
        this.detalles = List.copyOf(detalles);
        this.version = version;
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
            return new Pedido(null, cuentaId, creadoPor, EstadoPedido.PENDIENTE, ahora, null, null, detalles, null);
        }
        return new Pedido(null, cuentaId, creadoPor, EstadoPedido.ENTREGADO, ahora, null, ahora, detalles, null);
    }

    public static Pedido reconstituir(Long id, Long cuentaId, Long creadoPor, EstadoPedido estado, Instant creadoEn,
                                      Instant listoEn, Instant entregadoEn, List<DetallePedido> detalles) {
        return reconstituir(id, cuentaId, creadoPor, estado, creadoEn, listoEn, entregadoEn, detalles, 0L);
    }

    public static Pedido reconstituir(Long id, Long cuentaId, Long creadoPor, EstadoPedido estado, Instant creadoEn,
                                      Instant listoEn, Instant entregadoEn, List<DetallePedido> detalles,
                                      Long version) {
        return new Pedido(Objects.requireNonNull(id, "id"), cuentaId, creadoPor, estado, creadoEn, listoEn,
                entregadoEn, detalles, Objects.requireNonNull(version, "version"));
    }

    /** HU-15: solo desde PENDIENTE; si no, 409 PEDIDO_NO_PENDIENTE (ya lo marco otro, o se entrego/anulo). */
    public void marcarListo(Instant ahora) {
        Objects.requireNonNull(ahora, "ahora");
        if (estado != EstadoPedido.PENDIENTE) {
            throw new ConflictoNegocioException("PEDIDO_NO_PENDIENTE",
                    "El pedido " + id + " no esta pendiente (esta " + estado + ")");
        }
        estado = EstadoPedido.LISTO;
        listoEn = ahora;
    }

    /**
     * HU-15: vuelve a PENDIENTE si se marco LISTO hace como mucho {@link #VENTANA_DESHACER} (10 s inclusive).
     * 409 PEDIDO_NO_LISTO si no esta LISTO; 409 DESHACER_EXPIRADO si ya paso la ventana.
     */
    public void deshacerListo(Instant ahora) {
        Objects.requireNonNull(ahora, "ahora");
        if (estado != EstadoPedido.LISTO) {
            throw new ConflictoNegocioException("PEDIDO_NO_LISTO",
                    "El pedido " + id + " no esta listo (esta " + estado + ")");
        }
        if (ahora.isAfter(deshacerHasta())) {
            throw new ConflictoNegocioException("DESHACER_EXPIRADO",
                    "Ya pasaron mas de " + VENTANA_DESHACER.toSeconds() + " s desde que se marco listo");
        }
        estado = EstadoPedido.PENDIENTE;
        listoEn = null;
    }

    /**
     * HU-31: al anular la cuenta, un pedido aun PENDIENTE sale de la cola (queda ANULADO). Lo ya preparado (LISTO,
     * ENTREGADO) no se revierte.
     *
     * @return true si se anulo
     */
    public boolean anularSiPendiente() {
        if (estado != EstadoPedido.PENDIENTE) {
            return false;
        }
        estado = EstadoPedido.ANULADO;
        return true;
    }

    /** Hasta cuando se puede deshacer el LISTO; null si no esta LISTO. */
    public Instant deshacerHasta() {
        return estado == EstadoPedido.LISTO && listoEn != null ? listoEn.plus(VENTANA_DESHACER) : null;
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

    /** null si aun no se guardo. */
    public Long getVersion() {
        return version;
    }
}
