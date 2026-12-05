package pe.cevicherialourdes.caja.domain.model;

import java.time.Instant;
import java.time.LocalDate;
import java.util.Objects;

import pe.cevicherialourdes.shared.domain.exception.ConflictoNegocioException;
import pe.cevicherialourdes.shared.domain.exception.ReglaNegocioException;
import pe.cevicherialourdes.shared.domain.model.Dinero;

/**
 * La caja de un dia operativo (RN-11, RN-14): una por fecha de Lima. Se abre con el sencillo inicial (HU-18) y se
 * cierra una sola vez (HU-21); no se reabre.
 */
public final class Caja {

    private final Long id;
    private final LocalDate fecha;
    private final Dinero montoInicial;
    private final EstadoCaja estado;
    private final Instant abiertaEn;
    private final Instant cerradaEn;

    private Caja(Long id, LocalDate fecha, Dinero montoInicial, EstadoCaja estado, Instant abiertaEn,
                 Instant cerradaEn) {
        this.id = id;
        this.fecha = Objects.requireNonNull(fecha, "fecha");
        this.montoInicial = Objects.requireNonNull(montoInicial, "montoInicial");
        this.estado = Objects.requireNonNull(estado, "estado");
        this.abiertaEn = Objects.requireNonNull(abiertaEn, "abiertaEn");
        this.cerradaEn = cerradaEn;
    }

    /**
     * HU-18.
     *
     * @param fecha        dia operativo en Lima (RN-14)
     * @param montoInicial sencillo con el que arranca; puede ser 0
     */
    public static Caja abrir(LocalDate fecha, Dinero montoInicial, Instant ahora) {
        Objects.requireNonNull(montoInicial, "montoInicial");
        if (montoInicial.compareTo(Dinero.CERO) < 0) {
            throw new ReglaNegocioException("MONTO_INICIAL_INVALIDO", "El sencillo inicial no puede ser negativo");
        }
        return new Caja(null, fecha, montoInicial, EstadoCaja.ABIERTA, ahora, null);
    }

    public static Caja reconstituir(Long id, LocalDate fecha, Dinero montoInicial, EstadoCaja estado,
                                    Instant abiertaEn, Instant cerradaEn) {
        return new Caja(Objects.requireNonNull(id, "id"), fecha, montoInicial, estado, abiertaEn, cerradaEn);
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

    public Instant getAbiertaEn() {
        return abiertaEn;
    }

    /** null mientras esta abierta. */
    public Instant getCerradaEn() {
        return cerradaEn;
    }
}
