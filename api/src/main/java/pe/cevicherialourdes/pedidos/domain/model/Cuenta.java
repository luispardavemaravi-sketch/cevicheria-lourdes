package pe.cevicherialourdes.pedidos.domain.model;

import java.time.Instant;
import java.util.List;
import java.util.Objects;

import pe.cevicherialourdes.shared.domain.exception.ConflictoNegocioException;
import pe.cevicherialourdes.shared.domain.exception.ReglaNegocioException;
import pe.cevicherialourdes.shared.domain.model.Dinero;

/**
 * Lo que se cobra al final (mesa, RN-04) o antes de cocinar (para llevar, RN-03). Acumula el total de sus
 * pedidos: el total siempre lo calcula el backend.
 * <p>
 * {@code version} es la del bloqueo optimista (regla 11): el dominio solo la transporta.
 */
public final class Cuenta {

    public static final int CLIENTE_MAX = 30;
    public static final int MOTIVO_MAX = 200;

    private final Long id;
    private final TipoCuenta tipo;
    private NumeroMesa mesa;
    private final String clienteNombre;
    private EstadoCuenta estado;
    private Dinero total;
    private final Instant abiertaEn;
    private Instant pagadaEn;
    private Anulacion anulacion;
    private final Long version;

    /** HU-31: quien anulo (del JWT), cuando (Clock) y por que. */
    public record Anulacion(Long por, Instant en, String motivo) {
        public Anulacion {
            Objects.requireNonNull(por, "por");
            Objects.requireNonNull(en, "en");
            Objects.requireNonNull(motivo, "motivo");
        }
    }

    private Cuenta(Long id, TipoCuenta tipo, NumeroMesa mesa, String clienteNombre, EstadoCuenta estado,
                   Dinero total, Instant abiertaEn, Instant pagadaEn, Long version) {
        this.id = id;
        this.tipo = Objects.requireNonNull(tipo, "tipo");
        this.mesa = mesa;
        this.clienteNombre = clienteNombre;
        this.estado = Objects.requireNonNull(estado, "estado");
        this.total = Objects.requireNonNull(total, "total");
        this.abiertaEn = Objects.requireNonNull(abiertaEn, "abiertaEn");
        this.pagadaEn = pagadaEn;
        this.version = version;
    }

    /** HU-07: la mesa debe estar libre; eso lo verifica el caso de uso (y el indice unico de V1, RN-13). */
    public static Cuenta abrirEnMesa(NumeroMesa mesa, Instant ahora) {
        return new Cuenta(null, TipoCuenta.MESA, Objects.requireNonNull(mesa, "mesa"), null, EstadoCuenta.ABIERTA,
                Dinero.CERO, ahora, null, null);
    }

    /**
     * HU-08: cuenta para llevar a nombre del cliente (obligatorio, maximo 30). Queda ABIERTA = pendiente de pago;
     * sus pedidos no van a cocina hasta pagarse (RN-03, se cierra en HU-19).
     */
    public static Cuenta abrirParaLlevar(String cliente, Instant ahora) {
        return new Cuenta(null, TipoCuenta.PARA_LLEVAR, null, normalizarCliente(cliente), EstadoCuenta.ABIERTA,
                Dinero.CERO, ahora, null, null);
    }

    /** Recorta y colapsa espacios: "  Rosa   Diaz " queda "Rosa Diaz". */
    static String normalizarCliente(String cliente) {
        String limpio = cliente == null ? "" : cliente.strip().replaceAll("\\s+", " ");
        if (limpio.isEmpty() || limpio.length() > CLIENTE_MAX) {
            throw new ReglaNegocioException("CLIENTE_INVALIDO",
                    "El nombre del cliente es obligatorio (maximo " + CLIENTE_MAX + " caracteres)");
        }
        return limpio;
    }

    public static Cuenta reconstituir(Long id, TipoCuenta tipo, NumeroMesa mesa, String clienteNombre,
                                      EstadoCuenta estado, Dinero total, Instant abiertaEn, Long version) {
        return reconstituir(id, tipo, mesa, clienteNombre, estado, total, abiertaEn, null, version);
    }

    /** @param pagadaEn null mientras esta ABIERTA */
    public static Cuenta reconstituir(Long id, TipoCuenta tipo, NumeroMesa mesa, String clienteNombre,
                                      EstadoCuenta estado, Dinero total, Instant abiertaEn, Instant pagadaEn,
                                      Long version) {
        return reconstituir(id, tipo, mesa, clienteNombre, estado, total, abiertaEn, pagadaEn, null, version);
    }

    /** @param anulacion solo en ANULADA */
    public static Cuenta reconstituir(Long id, TipoCuenta tipo, NumeroMesa mesa, String clienteNombre,
                                      EstadoCuenta estado, Dinero total, Instant abiertaEn, Instant pagadaEn,
                                      Anulacion anulacion, Long version) {
        Cuenta c = new Cuenta(Objects.requireNonNull(id, "id"), tipo, mesa, clienteNombre, estado, total, abiertaEn,
                pagadaEn, version);
        c.anulacion = anulacion;
        return c;
    }

    /**
     * HU-31 (RN-20): solo una cuenta ABIERTA se anula (PAGADA -> 409 CUENTA_PAGADA, RN-09; ANULADA -> 409
     * CUENTA_ANULADA). Queda ANULADA, inmutable y fuera de las ventas. En MESA libera la mesa (RN-13).
     *
     * @param motivo obligatorio, maximo {@value #MOTIVO_MAX} (422 MOTIVO_REQUERIDO / MOTIVO_INVALIDO)
     * @param por    usuario autenticado (del JWT, nunca del cuerpo)
     */
    public void anular(String motivo, Long por, Instant ahora) {
        Objects.requireNonNull(por, "por");
        Objects.requireNonNull(ahora, "ahora");
        exigirAbierta();
        String limpio = motivo == null ? "" : motivo.strip().replaceAll("\\s+", " ");
        if (limpio.isEmpty()) {
            throw new ReglaNegocioException("MOTIVO_REQUERIDO", "Indica el motivo de la anulacion");
        }
        if (limpio.length() > MOTIVO_MAX) {
            throw new ReglaNegocioException("MOTIVO_INVALIDO",
                    "El motivo admite como maximo " + MOTIVO_MAX + " caracteres");
        }
        estado = EstadoCuenta.ANULADA;
        anulacion = new Anulacion(por, ahora, limpio);
    }

    /**
     * HU-34: cambia la cuenta abierta de mesa a otra mesa libre. Solo cuentas de MESA (422 CUENTA_NO_ES_DE_MESA)
     * en estado ABIERTA (409 CUENTA_PAGADA / CUENTA_ANULADA) y mesa distinta (422 MESA_DESTINO_IGUAL).
     * Devuelve la mesa de origen para notificar el cambio en /topic/mesas y /topic/cocina.
     */
    public NumeroMesa cambiarMesa(NumeroMesa destino) {
        Objects.requireNonNull(destino, "destino");
        if (tipo != TipoCuenta.MESA) {
            throw new ReglaNegocioException("CUENTA_NO_ES_DE_MESA",
                    "Solo las cuentas de mesa se pueden cambiar de mesa");
        }
        exigirAbierta();
        if (destino.equals(mesa)) {
            throw new ReglaNegocioException("MESA_DESTINO_IGUAL",
                    "La cuenta ya esta en la mesa " + destino.valor());
        }
        NumeroMesa origen = mesa;
        mesa = destino;
        return origen;
    }

    /**
     * HU-19: la cuenta se puede cobrar. RN-09: una cuenta PAGADA es inmutable -> 409 CUENTA_PAGADA.
     */
    public void exigirPorCobrar() {
        exigirAbierta();
        if (!total.esPositivo()) {
            throw new ReglaNegocioException("CUENTA_SIN_CONSUMO", "La cuenta " + id + " no tiene nada que cobrar");
        }
    }

    /**
     * HU-19: queda PAGADA (RN-09: ya no cambia). En MESA eso libera la mesa (RN-04, RN-13); en PARA_LLEVAR sus
     * pedidos entran a la cola de cocina (RN-03, {@link #estaEnCocina()}).
     */
    public void pagar(Instant ahora) {
        exigirPorCobrar();
        estado = EstadoCuenta.PAGADA;
        pagadaEn = Objects.requireNonNull(ahora, "ahora");
    }

    /**
     * Crea un pedido dentro de esta cuenta y suma su subtotal al total. La cuenta ya debe estar guardada (tener id).
     * RN-09: una cuenta pagada no admite mas pedidos. RN-05: el taper solo se cobra en cuentas de MESA.
     */
    public Pedido registrarPedido(Long creadoPor, List<DetallePedido> detalles, Instant ahora) {
        if (id == null) {
            throw new IllegalStateException("La cuenta debe guardarse antes de registrar pedidos");
        }
        exigirAbierta();
        if (tipo == TipoCuenta.PARA_LLEVAR && detalles != null && detalles.stream().anyMatch(DetallePedido::esTaper)) {
            throw new ReglaNegocioException("TAPER_SOLO_EN_MESA",
                    "El taper solo se cobra en cuentas de mesa; para llevar ya va incluido");
        }
        Pedido pedido = Pedido.nuevo(id, creadoPor, detalles, ahora);
        total = total.sumar(pedido.subtotal());
        return pedido;
    }

    /**
     * HU-10: la cuenta puede recibir un pedido nuevo. RN-18: solo cuentas de MESA (para llevar se hace un pedido
     * aparte); RN-09: no si ya esta pagada. Se llama antes de consultar la carta para fallar rapido.
     */
    public void exigirQueAdmitaNuevosPedidos() {
        if (tipo != TipoCuenta.MESA) {
            throw new ReglaNegocioException("CUENTA_NO_ES_DE_MESA",
                    "Solo las cuentas de mesa admiten nuevos pedidos; para llevar registra un pedido nuevo");
        }
        exigirAbierta();
    }

    /**
     * HU-13 (RN-05): el taper solo se cobra en cuentas de MESA; en PARA_LLEVAR -> 422 TAPER_SOLO_EN_MESA (antes que
     * RN-09: aunque este pagada, la respuesta es la misma). Va como un pedido aparte que nace ENTREGADO (RN-06,
     * RN-17) y suma al total.
     */
    public Pedido agregarTaper(Long creadoPor, DetallePedido taper, Instant ahora) {
        exigirQueAdmitaTaper();
        Objects.requireNonNull(taper, "taper");
        if (!taper.esTaper()) {
            throw new IllegalArgumentException("El detalle no es un taper");
        }
        return agregarPedido(creadoPor, List.of(taper), ahora);
    }

    /** HU-13: RN-05 (422 TAPER_SOLO_EN_MESA) y luego RN-09/RN-20 (409 CUENTA_PAGADA / CUENTA_ANULADA). */
    public void exigirQueAdmitaTaper() {
        if (tipo != TipoCuenta.MESA) {
            throw new ReglaNegocioException("TAPER_SOLO_EN_MESA",
                    "El taper solo se cobra en cuentas de mesa; para llevar ya va incluido");
        }
        exigirAbierta();
    }

    /** HU-10: nuevo pedido en una cuenta de mesa ya abierta (misma cuenta, el total se acumula). */
    public Pedido agregarPedido(Long creadoPor, List<DetallePedido> detalles, Instant ahora) {
        exigirQueAdmitaNuevosPedidos();
        return registrarPedido(creadoPor, detalles, ahora);
    }

    /**
     * RN-03: el pedido de esta cuenta ya esta en la cola de cocina: siempre en mesa; para llevar, solo pagada.
     */
    public boolean estaEnCocina() {
        return (tipo == TipoCuenta.MESA && estado != EstadoCuenta.ANULADA) || estado == EstadoCuenta.PAGADA;
    }

    /**
     * HU-12: la cuenta admite que se anulen sus items. RN-09: PAGADA es inmutable (409 CUENTA_PAGADA); RN-20:
     * ANULADA tambien (409 CUENTA_ANULADA).
     */
    public void exigirModificable() {
        exigirAbierta();
    }

    /**
     * HU-12 (RN-10): descuenta del total el importe de un item anulado. El total lo sigue calculando el backend y
     * nunca queda negativo.
     */
    public void quitarConsumo(Dinero importe) {
        Objects.requireNonNull(importe, "importe");
        exigirAbierta();
        Dinero nuevo = total.restar(importe);
        if (nuevo.esNegativo()) {
            throw new IllegalStateException("El total de la cuenta " + id + " quedaria negativo");
        }
        total = nuevo;
    }

    private void exigirAbierta() {
        if (estado == EstadoCuenta.PAGADA) {
            throw new ConflictoNegocioException("CUENTA_PAGADA", "La cuenta " + id + " ya esta pagada");
        }
        if (estado == EstadoCuenta.ANULADA) {
            throw new ConflictoNegocioException("CUENTA_ANULADA", "La cuenta " + id + " esta anulada (RN-20)");
        }
    }

    /**
     * RN-03: un pedido de mesa entra a la cola al registrarse (se cobra al final, RN-04); uno para llevar,
     * solo cuando la cuenta ya esta pagada.
     */
    public boolean admiteCocinaSinPago() {
        return tipo == TipoCuenta.MESA;
    }

    public Long getId() {
        return id;
    }

    public TipoCuenta getTipo() {
        return tipo;
    }

    /** null en PARA_LLEVAR. */
    public NumeroMesa getMesa() {
        return mesa;
    }

    /** null en MESA. */
    public String getClienteNombre() {
        return clienteNombre;
    }

    public EstadoCuenta getEstado() {
        return estado;
    }

    public Dinero getTotal() {
        return total;
    }

    public Instant getAbiertaEn() {
        return abiertaEn;
    }

    /** null mientras esta ABIERTA. */
    public Instant getPagadaEn() {
        return pagadaEn;
    }

    /** Solo en ANULADA; null en otro estado. */
    public Anulacion getAnulacion() {
        return anulacion;
    }

    public Long getVersion() {
        return version;
    }
}
