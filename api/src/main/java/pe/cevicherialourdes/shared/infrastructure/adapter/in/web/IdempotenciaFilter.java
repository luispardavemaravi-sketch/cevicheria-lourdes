package pe.cevicherialourdes.shared.infrastructure.adapter.in.web;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;
import java.util.Optional;
import java.util.UUID;
import java.util.regex.Pattern;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.filter.OncePerRequestFilter;
import org.springframework.web.servlet.HandlerExceptionResolver;
import org.springframework.web.util.ContentCachingResponseWrapper;

import pe.cevicherialourdes.shared.domain.model.RespuestaGuardada;
import pe.cevicherialourdes.shared.domain.port.in.IdempotenciaUseCase;

/**
 * Issue #14. En los POST de {@link RutasIdempotentes} exige el header {@value #ENCABEZADO} (UUID):
 * <ol>
 *   <li>Reserva la clave con la huella de la solicitud (metodo, ruta, usuario y cuerpo).</li>
 *   <li>Misma clave y misma huella ya completada: devuelve la respuesta guardada sin ejecutar nada
 *       (con {@value #REPETIDA}: true). Huella distinta: 422. Todavia en proceso: 409.</li>
 *   <li>Respuesta 2xx: se guarda. Cualquier otra (no creo nada): se libera la clave para poder reintentar.</li>
 * </ol>
 * Corre despues de Spring Security: un 401 no consume la clave. Los errores salen por el
 * {@code GlobalExceptionHandler} (ProblemDetail) a traves del {@link HandlerExceptionResolver}.
 */
public class IdempotenciaFilter extends OncePerRequestFilter {

    public static final String ENCABEZADO = "Idempotency-Key";
    public static final String REPETIDA = "Idempotency-Replayed";
    static final int CUERPO_MAXIMO = 64 * 1024;

    private static final Logger log = LoggerFactory.getLogger(IdempotenciaFilter.class);
    private static final Pattern UUID_CANONICO =
            Pattern.compile("^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$");

    private final IdempotenciaUseCase idempotencia;
    private final HandlerExceptionResolver errores;

    public IdempotenciaFilter(IdempotenciaUseCase idempotencia, HandlerExceptionResolver errores) {
        this.idempotencia = idempotencia;
        this.errores = errores;
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        return !RutasIdempotentes.aplica(request.getMethod(),
                request.getRequestURI().substring(request.getContextPath().length()));
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        UUID clave;
        CuerpoReleible solicitud;
        Optional<RespuestaGuardada> guardada;
        try {
            clave = clave(request);
            solicitud = CuerpoReleible.de(request, CUERPO_MAXIMO);
            guardada = idempotencia.reservar(clave, huella(request, solicitud.cuerpo()));
        } catch (RuntimeException e) {
            errores.resolveException(request, response, null, e);
            return;
        }
        if (guardada.isPresent()) {
            repetir(response, guardada.get());
            return;
        }

        ContentCachingResponseWrapper respuesta = new ContentCachingResponseWrapper(response);
        boolean ejecutada = false;
        try {
            chain.doFilter(solicitud, respuesta);
            ejecutada = esExito(respuesta.getStatus());
            if (ejecutada) {
                guardar(clave, respuesta);
            }
        } finally {
            if (!ejecutada) {
                idempotencia.liberar(clave);
            }
            respuesta.copyBodyToResponse();
        }
    }

    private static UUID clave(HttpServletRequest request) {
        String valor = request.getHeader(ENCABEZADO);
        if (valor == null || valor.isBlank()) {
            throw new SolicitudInvalidaException(HttpStatus.BAD_REQUEST, "IDEMPOTENCY_KEY_REQUERIDA",
                    "Falta el header " + ENCABEZADO + " (un UUID nuevo por operacion; el mismo al reintentar)");
        }
        if (!UUID_CANONICO.matcher(valor.strip()).matches()) {
            throw new SolicitudInvalidaException(HttpStatus.BAD_REQUEST, "IDEMPOTENCY_KEY_INVALIDA",
                    "El header " + ENCABEZADO + " debe ser un UUID");
        }
        return UUID.fromString(valor.strip());
    }

    /** SHA-256 de metodo, ruta, usuario y cuerpo: otra ruta, otro usuario u otro cuerpo con la misma clave -> 422. */
    static String huella(HttpServletRequest request, byte[] cuerpo) {
        Authentication autenticacion = SecurityContextHolder.getContext().getAuthentication();
        String usuario = autenticacion == null ? "" : autenticacion.getName();
        try {
            MessageDigest sha = MessageDigest.getInstance("SHA-256");
            sha.update((request.getMethod() + "\n" + request.getRequestURI() + "\n" + usuario + "\n")
                    .getBytes(StandardCharsets.UTF_8));
            sha.update(cuerpo);
            return HexFormat.of().formatHex(sha.digest());
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("SHA-256 no disponible", e);
        }
    }

    private void guardar(UUID clave, ContentCachingResponseWrapper respuesta) {
        try {
            idempotencia.completar(clave, new RespuestaGuardada(respuesta.getStatus(), respuesta.getContentType(),
                    new String(respuesta.getContentAsByteArray(), StandardCharsets.UTF_8)));
        } catch (RuntimeException e) {
            // La operacion ya se confirmo: no se libera la clave (un reintento recibira 409, nunca un duplicado).
            log.error("Idempotency-Key: no se pudo guardar la respuesta; la clave queda EN_PROCESO hasta vencer", e);
        }
    }

    private static void repetir(HttpServletResponse response, RespuestaGuardada guardada) throws IOException {
        response.setStatus(guardada.status());
        if (guardada.contentType() != null) {
            response.setContentType(guardada.contentType());
        }
        response.setHeader(REPETIDA, "true");
        byte[] cuerpo = guardada.cuerpo().getBytes(StandardCharsets.UTF_8);
        response.setContentLength(cuerpo.length);
        response.getOutputStream().write(cuerpo);
    }

    private static boolean esExito(int status) {
        return status >= 200 && status < 300;
    }
}
