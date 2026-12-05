package pe.cevicherialourdes.shared.domain.model;

import java.time.Duration;
import java.time.Instant;
import java.util.Objects;
import java.util.Optional;
import java.util.UUID;

import pe.cevicherialourdes.shared.domain.exception.ConflictoNegocioException;
import pe.cevicherialourdes.shared.domain.exception.ReglaNegocioException;

/**
 * Issue #14. Una clave Idempotency-Key ya usada: su huella (metodo, ruta, usuario y cuerpo) y, si termino bien,
 * la respuesta. Vive {@link #VIGENCIA}; vencida, la clave se puede volver a usar.
 */
public final class SolicitudIdempotente {

    public static final Duration VIGENCIA = Duration.ofHours(24);

    private final UUID clave;
    private final String huella;
    private final RespuestaGuardada respuesta;
    private final Instant creadaEn;
    private final Instant expiraEn;

    private SolicitudIdempotente(UUID clave, String huella, RespuestaGuardada respuesta, Instant creadaEn,
                                 Instant expiraEn) {
        this.clave = Objects.requireNonNull(clave, "clave");
        this.huella = Objects.requireNonNull(huella, "huella");
        this.respuesta = respuesta;
        this.creadaEn = Objects.requireNonNull(creadaEn, "creadaEn");
        this.expiraEn = Objects.requireNonNull(expiraEn, "expiraEn");
    }

    /** Reserva la clave antes de ejecutar: queda EN_PROCESO. */
    public static SolicitudIdempotente enProceso(UUID clave, String huella, Instant ahora) {
        return new SolicitudIdempotente(clave, huella, null, ahora, ahora.plus(VIGENCIA));
    }

    public static SolicitudIdempotente reconstituir(UUID clave, String huella, RespuestaGuardada respuesta,
                                                    Instant creadaEn, Instant expiraEn) {
        return new SolicitudIdempotente(clave, huella, respuesta, creadaEn, expiraEn);
    }

    /**
     * Que hacer con un reintento de esta clave.
     *
     * @return la respuesta guardada para repetirla
     * @throws ReglaNegocioException     422 IDEMPOTENCY_KEY_REUTILIZADA si el cuerpo (o la ruta o el usuario) cambia
     * @throws ConflictoNegocioException 409 SOLICITUD_EN_PROCESO si la primera todavia no termina
     */
    public RespuestaGuardada repetir(String huellaDelReintento) {
        if (!huella.equals(huellaDelReintento)) {
            throw new ReglaNegocioException("IDEMPOTENCY_KEY_REUTILIZADA",
                    "Esta Idempotency-Key ya se uso con otra solicitud; genera una nueva para cada operacion");
        }
        return completada().orElseThrow(() -> new ConflictoNegocioException("SOLICITUD_EN_PROCESO",
                "La solicitud con esta Idempotency-Key aun se esta procesando; espera unos segundos"));
    }

    public boolean estaVencida(Instant ahora) {
        return !ahora.isBefore(expiraEn);
    }

    public Optional<RespuestaGuardada> completada() {
        return Optional.ofNullable(respuesta);
    }

    public UUID getClave() {
        return clave;
    }

    public String getHuella() {
        return huella;
    }

    public Instant getCreadaEn() {
        return creadaEn;
    }

    public Instant getExpiraEn() {
        return expiraEn;
    }
}
