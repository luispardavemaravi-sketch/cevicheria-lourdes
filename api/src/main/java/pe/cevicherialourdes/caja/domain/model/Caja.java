package pe.cevicherialourdes.caja.domain.model;

import java.time.Instant;
import java.time.LocalDate;
import java.util.Map;
import java.util.Objects;

import pe.cevicherialourdes.shared.domain.exception.ConflictoNegocioException;
import pe.cevicherialourdes.shared.domain.exception.ReglaNegocioException;
import pe.cevicherialourdes.shared.domain.model.Dinero;

/**
 * La caja de un dia operativo (RN-11, RN-14): una por fecha de Lima. Se abre con el sencillo inicial (HU-18) y se
 * cierra una sola vez (HU-21); no se reabre.
 */
public final class Caja {

    public static final int OBSERVACION_MAX = 200;

    private final Long id;
    private final LocalDate fecha;
    private final Dinero montoInicial;
    private EstadoCaja estado;
    private final Long abiertaPor;
    private final Instant abiertaEn;
    private Long cerradaPor;
    private Instant cerradaEn;
    private Dinero efectivoContado;
    private Dinero diferencia;
    private String observacion;

    private Caja(Long id, LocalDate fecha, Dinero montoInicial, EstadoCaja estado, Long abiertaPor,
                 Instant abiertaEn, Long cerradaPor, Instant cerradaEn, Dinero efectivoContado, Dinero diferencia,
                 String observacion) {
        this.id = id;
        this.fecha = Objects.requireNonNull(fecha, "fecha");
        this.montoInicial = Objects.requireNonNull(montoInicial, "montoInicial");
        this.estado = Objects.requireNonNull(estado, "estado");
        this.abiertaPor = abiertaPor;
        this.abiertaEn = Objects.requireNonNull(abiertaEn, "abiertaEn");
        this.cerradaPor = cerradaPor;
        this.cerradaEn = cerradaEn;
        this.efectivoContado = efectivoContado;
        this.diferencia = diferencia;
        this.observacion = observacion;
    }

    /**
     * HU-18.
     *
     * @param fecha        dia operativo en Lima (RN-14)
     * @param montoInicial sencillo con el que arranca; puede ser 0
     * @param abiertaPor   usuario autenticado (del JWT, nunca del cuerpo)
     */
    public static Caja abrir(LocalDate fecha, Dinero montoInicial, Long abiertaPor, Instant ahora) {
        Objects.requireNonNull(abiertaPor, "abiertaPor");
        Objects.requireNonNull(montoInicial, "montoInicial");
        if (montoInicial.compareTo(Dinero.CERO) < 0) {
            throw new ReglaNegocioException("MONTO_INICIAL_INVALIDO", "El sencillo inicial no puede ser negativo");
        }
        return new Caja(null, fecha, montoInicial, EstadoCaja.ABIERTA, abiertaPor, ahora, null, null, null, null,
                null);
    }

    /** @param abiertaPor null solo en cajas anteriores a V9; @param cerradaPor null mientras esta abierta */
    public static Caja reconstituir(Long id, LocalDate fecha, Dinero montoInicial, EstadoCaja estado,
                                    Long abiertaPor, Instant abiertaEn, Long cerradaPor, Instant cerradaEn) {
        return reconstituir(id, fecha, montoInicial, estado, abiertaPor, abiertaEn, cerradaPor, cerradaEn, null,
                null, null);
    }

    /** Con el arqueo (HU-21); los tres ultimos son null mientras esta abierta. */
    public static Caja reconstituir(Long id, LocalDate fecha, Dinero montoInicial, EstadoCaja estado,
                                    Long abiertaPor, Instant abiertaEn, Long cerradaPor, Instant cerradaEn,
                                    Dinero efectivoContado, Dinero diferencia, String observacion) {
        return new Caja(Objects.requireNonNull(id, "id"), fecha, montoInicial, estado, abiertaPor, abiertaEn,
                cerradaPor, cerradaEn, efectivoContado, diferencia, observacion);
    }

    /** Efectivo que deberia haber: sencillo inicial + cobros en efectivo (el monto, no lo recibido: el vuelto sale). */
    public Dinero efectivoEsperado(VentasPorMetodo ventas) {
        return montoInicial.sumar(ventas.de(MetodoPago.EFECTIVO));
    }

    /**
     * HU-21: arqueo y cierre. Diferencia = contado - esperado (negativa = falta, positiva = sobra).
     *
     * @param ventas          cobros de esta caja por metodo
     * @param sinCobrar       cuentas abiertas; con alguna no se cierra (RN-11) y el 409 las lista
     * @param observacion     obligatoria si la diferencia no es cero
     * @param cerradaPor      usuario autenticado (del JWT, nunca del cuerpo)
     * @throws ConflictoNegocioException 409 CAJA_YA_CERRADA (RN-11: no se reabre ni se cierra dos veces),
     *                                   409 CUENTAS_ABIERTAS
     * @throws ReglaNegocioException     422 EFECTIVO_CONTADO_INVALIDO, OBSERVACION_REQUERIDA, OBSERVACION_INVALIDA
     */
    public void cerrar(VentasPorMetodo ventas, CuentasSinCobrar sinCobrar, Dinero efectivoContado,
                       String observacion, Long cerradaPor, Instant ahora) {
        Objects.requireNonNull(ventas, "ventas");
        Objects.requireNonNull(sinCobrar, "sinCobrar");
        Objects.requireNonNull(cerradaPor, "cerradaPor");
        Objects.requireNonNull(ahora, "ahora");
        if (!estaAbierta()) {
            throw new ConflictoNegocioException("CAJA_YA_CERRADA",
                    "La caja del " + fecha + " ya se cerro y no se reabre (RN-11)");
        }
        if (sinCobrar.hayAlguna()) {
            throw new ConflictoNegocioException("CUENTAS_ABIERTAS", "Hay " + sinCobrar.total()
                    + " cuenta(s) sin cobrar: cobralas o anulalas antes de cerrar la caja (RN-11)",
                    Map.of("totalCuentas", sinCobrar.total(), "cuentas", sinCobrar.primeras()));
        }
        if (efectivoContado == null || efectivoContado.esNegativo()) {
            throw new ReglaNegocioException("EFECTIVO_CONTADO_INVALIDO",
                    "El efectivo contado es obligatorio y no puede ser negativo");
        }
        Dinero calculada = efectivoContado.restar(efectivoEsperado(ventas));
        String nota = normalizar(observacion);
        if (!calculada.esCero() && nota == null) {
            throw new ReglaNegocioException("OBSERVACION_REQUERIDA", "Hay una diferencia de " + calculada
                    + " entre lo contado y lo esperado: explica el motivo en la observacion");
        }
        this.estado = EstadoCaja.CERRADA;
        this.efectivoContado = efectivoContado;
        this.diferencia = calculada;
        this.observacion = nota;
        this.cerradaPor = cerradaPor;
        this.cerradaEn = ahora;
    }

    private static String normalizar(String observacion) {
        if (observacion == null || observacion.isBlank()) {
            return null;
        }
        String limpia = observacion.strip().replaceAll("\\s+", " ");
        if (limpia.length() > OBSERVACION_MAX) {
            throw new ReglaNegocioException("OBSERVACION_INVALIDA",
                    "La observacion admite como maximo " + OBSERVACION_MAX + " caracteres");
        }
        return limpia;
    }

    /**
     * RN-11: ya hay caja ese dia. Abierta -> 409 CAJA_YA_ABIERTA; cerrada -> 409 CAJA_YA_CERRADA (no se reabre).
     */
    public ConflictoNegocioException yaExiste() {
        return estaAbierta() ? yaAbiertaEl(fecha) : new ConflictoNegocioException("CAJA_YA_CERRADA",
                "La caja del " + fecha + " ya se cerro y no se reabre (RN-11)");
    }

    public static ConflictoNegocioException yaAbiertaEl(LocalDate fecha) {
        return new ConflictoNegocioException("CAJA_YA_ABIERTA",
                "La caja del " + fecha + " ya esta abierta (RN-11: una por dia)");
    }

    public boolean estaAbierta() {
        return estado == EstadoCaja.ABIERTA;
    }

    public Long getId() {
        return id;
    }

    public LocalDate getFecha() {
        return fecha;
    }

    public Dinero getMontoInicial() {
        return montoInicial;
    }

    public EstadoCaja getEstado() {
        return estado;
    }

    public Long getAbiertaPor() {
        return abiertaPor;
    }

    /** null mientras esta abierta (HU-21 la llena). */
    public Long getCerradaPor() {
        return cerradaPor;
    }

    public Instant getAbiertaEn() {
        return abiertaEn;
    }

    /** null mientras esta abierta. */
    public Instant getCerradaEn() {
        return cerradaEn;
    }

    /** null mientras esta abierta. */
    public Dinero getEfectivoContado() {
        return efectivoContado;
    }

    /** Contado - esperado; null mientras esta abierta. */
    public Dinero getDiferencia() {
        return diferencia;
    }

    /** null si no hay. */
    public String getObservacion() {
        return observacion;
    }
}
