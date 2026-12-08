package pe.cevicherialourdes.pedidos.domain.model;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Objects;

import pe.cevicherialourdes.shared.domain.exception.ConflictoNegocioException;
import pe.cevicherialourdes.shared.domain.exception.RecursoNoEncontradoException;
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
    /** RN-10: lo que admite {@code detalle_pedido.motivo_anulacion} (V1). */
    public static final int MOTIVO_ANULACION_MAX = 120;

    private final Long id;
    private final Long cuentaId;
    private final Long creadoPor;
    private EstadoPedido estado;
    private final Instant creadoEn;
    private Instant listoEn;
    private Instant entregadoEn;
    /** Solo las lineas vigentes (no anuladas). */
    private List<DetallePedido> detalles;
    private final Long version;

    /**
     * HU-12 (RN-10): lo que se anulo, para auditarlo y descontarlo de la cuenta.
     *
     * @param motivo         ya normalizado
     * @param por            usuario autenticado (del JWT)
     * @param salioDeCocina     el pedido estaba en la cola (PENDIENTE) y ya no le queda nada que cocinar
     * @param quitadoDeComanda  el pedido sigue en la cola y la linea anulada se cocinaba (estaba en la comanda);
     *                          excluyente con {@code salioDeCocina}
     */
    public record ItemAnulado(Long pedidoId, Long detalleId, Dinero importe, String motivo, Long por, Instant en,
                              boolean salioDeCocina, boolean quitadoDeComanda) {
        public ItemAnulado {
            Objects.requireNonNull(detalleId, "detalleId");
            Objects.requireNonNull(importe, "importe");
            Objects.requireNonNull(motivo, "motivo");
            Objects.requireNonNull(por, "por");
            Objects.requireNonNull(en, "en");
            if (salioDeCocina && quitadoDeComanda) {
                throw new IllegalArgumentException("El pedido no puede salir de cocina y seguir en ella");
            }
        }
    }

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
     * HU-16: el mozo lo llevo a la mesa (o se lo dio al cliente). Solo desde LISTO; si no, 409 PEDIDO_NO_LISTO
     * (aun en cocina, ya entregado o anulado).
     */
    public void marcarEntregado(Instant ahora) {
        Objects.requireNonNull(ahora, "ahora");
        if (estado != EstadoPedido.LISTO) {
            throw new ConflictoNegocioException("PEDIDO_NO_LISTO",
                    "El pedido " + id + " no esta listo (esta " + estado + ")");
        }
        estado = EstadoPedido.ENTREGADO;
        entregadoEn = ahora;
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

    /** HU-12: true si la linea esta vigente en este pedido. */
    public boolean tieneItem(Long detalleId) {
        return detalles.stream().anyMatch(d -> Objects.equals(d.getId(), detalleId));
    }

    /**
     * HU-12 (RN-10): anulacion logica de una linea, con motivo obligatorio (maximo {@value #MOTIVO_ANULACION_MAX}).
     * El precio no se toca (RN-02): el importe anulado se descuenta de la cuenta en {@link Cuenta#quitarConsumo}.
     * <ul>
     *   <li>Si no le queda ninguna linea, el pedido queda ANULADO.</li>
     *   <li>Si estaba PENDIENTE y solo le quedan lineas que no se cocinan (bebidas, taper, RN-06), sale de la cola
     *       y queda ENTREGADO, igual que si hubiera nacido asi (RN-17).</li>
     *   <li>LISTO o ENTREGADO conservan su estado: lo ya preparado no se revierte.</li>
     * </ul>
     * 404 ITEM_NO_ENCONTRADO si la linea no esta vigente en el pedido; 409 PEDIDO_ANULADO; 422 MOTIVO_REQUERIDO /
     * MOTIVO_INVALIDO.
     */
    public ItemAnulado anularItem(Long detalleId, String motivo, Long por, Instant ahora) {
        Objects.requireNonNull(por, "por");
        Objects.requireNonNull(ahora, "ahora");
        if (estado == EstadoPedido.ANULADO) {
            throw new ConflictoNegocioException("PEDIDO_ANULADO", "El pedido " + id + " esta anulado");
        }
        DetallePedido item = detalles.stream().filter(d -> Objects.equals(d.getId(), detalleId)).findFirst()
                .orElseThrow(() -> new RecursoNoEncontradoException("ITEM_NO_ENCONTRADO",
                        "El pedido " + id + " no tiene el item " + detalleId));
        String limpio = motivo == null ? "" : motivo.strip().replaceAll("\\s+", " ");
        if (limpio.isEmpty()) {
            throw new ReglaNegocioException("MOTIVO_REQUERIDO", "Indica el motivo de la anulacion");
        }
        if (limpio.length() > MOTIVO_ANULACION_MAX) {
            throw new ReglaNegocioException("MOTIVO_INVALIDO",
                    "El motivo admite como maximo " + MOTIVO_ANULACION_MAX + " caracteres");
        }
        boolean estabaEnCola = estado == EstadoPedido.PENDIENTE;
        detalles = detalles.stream().filter(d -> d != item).toList();
        if (detalles.isEmpty()) {
            estado = EstadoPedido.ANULADO;
        } else if (estabaEnCola && detalles.stream().noneMatch(DetallePedido::requiereCocina)) {
            estado = EstadoPedido.ENTREGADO;
            entregadoEn = ahora;
        }
        boolean sigueEnCola = estado == EstadoPedido.PENDIENTE;
        return new ItemAnulado(id, detalleId, item.importe(), limpio, por, ahora, estabaEnCola && !sigueEnCola,
                sigueEnCola && item.requiereCocina());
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
