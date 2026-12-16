package pe.cevicherialourdes.caja.domain.model;

import java.time.Instant;
import java.util.List;
import java.util.Objects;

import pe.cevicherialourdes.shared.domain.exception.ReglaNegocioException;
import pe.cevicherialourdes.shared.domain.model.Dinero;

/**
 * HU-19. Un pago por el total de la cuenta (el monto lo pone el backend, nunca el cliente).
 * <ul>
 *   <li>EFECTIVO: recibido obligatorio y &ge; total (RN-08); el vuelto se calcula aqui con {@link Dinero}.</li>
 *   <li>YAPE: numero de operacion opcional; sin recibido ni vuelto.</li>
 * </ul>
 */
public final class Pago {

    public static final int NRO_OPERACION_MAX = 20;

    private final Long id;
    private final Long cuentaId;
    private final Long cajaId;
    private final MetodoPago metodo;
    private final Dinero monto;
    private final Dinero recibido;
    private final Dinero vuelto;
    private final String nroOperacion;
    private final Long cobradoPor;
    private final Instant registradoEn;

    private Pago(Long id, Long cuentaId, Long cajaId, MetodoPago metodo, Dinero monto, Dinero recibido,
                 Dinero vuelto, String nroOperacion, Long cobradoPor, Instant registradoEn) {
        this.id = id;
        this.cuentaId = Objects.requireNonNull(cuentaId, "cuentaId");
        this.cajaId = Objects.requireNonNull(cajaId, "cajaId");
        this.metodo = Objects.requireNonNull(metodo, "metodo");
        this.monto = Objects.requireNonNull(monto, "monto");
        this.recibido = recibido;
        this.vuelto = vuelto;
        this.nroOperacion = nroOperacion;
        this.cobradoPor = cobradoPor;
        this.registradoEn = Objects.requireNonNull(registradoEn, "registradoEn");
    }

    /**
     * HU-19 / HU-20: registra un cobro simple (EFECTIVO o YAPE) o MIXTO (EFECTIVO + YAPE, RN-07 y RN-08).
     * Devuelve 1 pago en cobro simple y 2 pagos [EFECTIVO, YAPE] en cobro mixto.
     */
    public static List<Pago> registrarCobro(CuentaPorCobrar cuenta, Long cajaId, ModalidadCobro modalidad,
                                            Dinero recibido, String nroOperacion, Dinero montoEfectivo,
                                            Dinero montoYape, Long cobradoPor, Instant ahora) {
        Objects.requireNonNull(cuenta, "cuenta");
        Objects.requireNonNull(modalidad, "modalidad");
        Objects.requireNonNull(cobradoPor, "cobradoPor");
        Dinero total = cuenta.total();
        if (!total.esPositivo()) {
            throw new ReglaNegocioException("CUENTA_SIN_CONSUMO",
                    "La cuenta " + cuenta.id() + " no tiene nada que cobrar");
        }
        if (modalidad != ModalidadCobro.MIXTO) {
            if (montoEfectivo != null || montoYape != null) {
                throw new ReglaNegocioException("MONTO_SOLO_EN_MIXTO",
                        "montoEfectivo y montoYape solo aplican al pago MIXTO");
            }
            return switch (modalidad) {
                case EFECTIVO -> List.of(enEfectivo(cuenta.id(), cajaId, total, recibido, nroOperacion, cobradoPor,
                        ahora));
                case YAPE -> List.of(conYape(cuenta.id(), cajaId, total, recibido, nroOperacion, cobradoPor, ahora));
                case MIXTO -> throw new IllegalStateException();
            };
        }
        if (montoEfectivo == null || !montoEfectivo.esPositivo() || montoYape == null || !montoYape.esPositivo()) {
            throw new ReglaNegocioException("MONTO_MIXTO_INVALIDO",
                    "En pago mixto debes indicar montoEfectivo y montoYape mayores que 0");
        }
        Dinero suma = montoEfectivo.sumar(montoYape);
        if (!suma.equals(total)) {
            throw new ReglaNegocioException("SUMA_PAGOS_NO_COINCIDE",
                    "La suma S/ " + suma + " debe coincidir exactamente con el total S/ " + total + " (RN-07)");
        }
        if (recibido == null) {
            throw new ReglaNegocioException("RECIBIDO_REQUERIDO",
                    "En efectivo indica cuanto entrego el cliente (RN-08)");
        }
        if (!recibido.esMayorOIgualQue(montoEfectivo)) {
            throw new ReglaNegocioException("EFECTIVO_INSUFICIENTE",
                    "Recibido S/ " + recibido + " es menor que el monto en efectivo S/ " + montoEfectivo + " (RN-08)");
        }
        String nro = validarNroOperacion(nroOperacion);
        Pago parteEfectivo = new Pago(null, cuenta.id(), cajaId, MetodoPago.EFECTIVO, montoEfectivo, recibido,
                recibido.restar(montoEfectivo), null, cobradoPor, ahora);
        Pago parteYape = new Pago(null, cuenta.id(), cajaId, MetodoPago.YAPE, montoYape, null, null, nro, cobradoPor,
                ahora);
        return List.of(parteEfectivo, parteYape);
    }

    /**
     * @param recibido     solo en EFECTIVO
     * @param nroOperacion solo en YAPE (opcional); en blanco = sin numero
     * @param cobradoPor   usuario autenticado (del JWT, nunca del cuerpo)
     */
    public static Pago registrar(CuentaPorCobrar cuenta, Long cajaId, MetodoPago metodo, Dinero recibido,
                                 String nroOperacion, Long cobradoPor, Instant ahora) {
        Objects.requireNonNull(cuenta, "cuenta");
        Objects.requireNonNull(metodo, "metodo");
        Objects.requireNonNull(cobradoPor, "cobradoPor");
        Dinero total = cuenta.total();
        if (!total.esPositivo()) {
            throw new ReglaNegocioException("CUENTA_SIN_CONSUMO", "La cuenta " + cuenta.id() + " no tiene nada que cobrar");
        }
        return switch (metodo) {
            case EFECTIVO -> enEfectivo(cuenta.id(), cajaId, total, recibido, nroOperacion, cobradoPor, ahora);
            case YAPE -> conYape(cuenta.id(), cajaId, total, recibido, nroOperacion, cobradoPor, ahora);
        };
    }

    private static Pago enEfectivo(Long cuentaId, Long cajaId, Dinero total, Dinero recibido, String nroOperacion,
                                   Long cobradoPor, Instant ahora) {
        if (nroOperacion != null && !nroOperacion.isBlank()) {
            throw new ReglaNegocioException("NRO_OPERACION_SOLO_YAPE",
                    "El numero de operacion solo se registra en pagos con Yape");
        }
        if (recibido == null) {
            throw new ReglaNegocioException("RECIBIDO_REQUERIDO",
                    "En efectivo indica cuanto entrego el cliente (RN-08)");
        }
        if (!recibido.esMayorOIgualQue(total)) {
            throw new ReglaNegocioException("EFECTIVO_INSUFICIENTE",
                    "Recibido S/ " + recibido + " es menor que el total S/ " + total + " (RN-08)");
        }
        return new Pago(null, cuentaId, cajaId, MetodoPago.EFECTIVO, total, recibido, recibido.restar(total), null,
                cobradoPor, ahora);
    }

    private static Pago conYape(Long cuentaId, Long cajaId, Dinero total, Dinero recibido, String nroOperacion,
                                Long cobradoPor, Instant ahora) {
        if (recibido != null) {
            throw new ReglaNegocioException("RECIBIDO_SOLO_EFECTIVO",
                    "Con Yape se cobra el total exacto: no se indica monto recibido");
        }
        String nro = validarNroOperacion(nroOperacion);
        return new Pago(null, cuentaId, cajaId, MetodoPago.YAPE, total, null, null, nro, cobradoPor, ahora);
    }

    private static String validarNroOperacion(String nroOperacion) {
        String nro = nroOperacion == null || nroOperacion.isBlank() ? null : nroOperacion.strip();
        if (nro != null && (nro.length() > NRO_OPERACION_MAX || !nro.chars().allMatch(Character::isDigit))) {
            throw new ReglaNegocioException("NRO_OPERACION_INVALIDO",
                    "El numero de operacion de Yape tiene solo digitos (maximo " + NRO_OPERACION_MAX + ")");
        }
        return nro;
    }

    public static Pago reconstituir(Long id, Long cuentaId, Long cajaId, MetodoPago metodo, Dinero monto,
                                    Dinero recibido, Dinero vuelto, String nroOperacion, Long cobradoPor,
                                    Instant registradoEn) {
        return new Pago(Objects.requireNonNull(id, "id"), cuentaId, cajaId, metodo, monto, recibido, vuelto,
                nroOperacion, cobradoPor, registradoEn);
    }

    public Long getId() {
        return id;
    }

    public Long getCuentaId() {
        return cuentaId;
    }

    public Long getCajaId() {
        return cajaId;
    }

    public MetodoPago getMetodo() {
        return metodo;
    }

    /** El total de la cuenta. */
    public Dinero getMonto() {
        return monto;
    }

    /** null en YAPE. */
    public Dinero getRecibido() {
        return recibido;
    }

    /** null en YAPE. */
    public Dinero getVuelto() {
        return vuelto;
    }

    /** null si no se indico (o en EFECTIVO). */
    public String getNroOperacion() {
        return nroOperacion;
    }

    public Long getCobradoPor() {
        return cobradoPor;
    }

    /** Cobrado en (del Clock). */
    public Instant getRegistradoEn() {
        return registradoEn;
    }
}
