package pe.cevicherialourdes.shared.infrastructure.adapter.in.web;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;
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

import pe.cevicherialourdes.shared.domain.model.RespuestaHttp;
import pe.cevicherialourdes.shared.domain.port.in.IdempotenciaUseCase;
import pe.cevicherialourdes.shared.domain.port.in.IdempotenciaUseCase.Ejecucion;
import pe.cevicherialourdes.shared.domain.port.in.IdempotenciaUseCase.RespuestaSinExito;

/**
 * Issue #14. En los POST de {@link RutasIdempotentes} exige el header {@value #ENCABEZADO} (UUID) y ejecuta la
 * solicitud dentro de {@link IdempotenciaUseCase#ejecutar}: clave, operacion y respuesta en UNA transaccion.
 * <ol>
 *   <li>Misma clave y misma huella (metodo, ruta, usuario y cuerpo) ya confirmada: devuelve la respuesta guardada
 *       sin ejecutar nada (con {@value #REPETIDA}: true). Huella distinta: 422.</li>
 *   <li>Respuesta 2xx: se confirma junto con la operacion. Si guardar la respuesta (o el commit) falla, se revierte
 *       todo y el cliente recibe el error, nunca el 2xx que no quedo confirmado.</li>
 *   <li>Cualquier otra respuesta: se revierte todo (no queda la clave) y se devuelve tal cual.</li>
 * </ol>
 * La respuesta se arma en memoria ({@link ContentCachingResponseWrapper}) y solo se envia despues del commit.
 * Corre despues de Spring Security: un 401 no llega aqui. Los errores salen por el {@code GlobalExceptionHandler}
 * (ProblemDetail) a traves del {@link HandlerExceptionResolver}.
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
        ContentCachingResponseWrapper respuesta = new ContentCachingResponseWrapper(response);
        try {
            UUID clave = clave(request);
            CuerpoReleible solicitud = CuerpoReleible.de(request, CUERPO_MAXIMO);
            Ejecucion ejecucion = idempotencia.ejecutar(clave, huella(request, solicitud.cuerpo()),
                    () -> ejecutarCadena(chain, solicitud, respuesta));
            if (ejecucion.repetida()) {
                repetir(response, ejecucion.respuesta());
            } else {
                respuesta.copyBodyToResponse();
            }
        } catch (RespuestaSinExito e) {
            // Ya revertida: el error tal como lo armo el GlobalExceptionHandler.
            respuesta.copyBodyToResponse();
        } catch (FalloDeLaCadena e) {
            descartar(response);
            if (e.getCause() instanceof IOException io) {
                throw io;
            }
            throw (ServletException) e.getCause();
        } catch (RuntimeException e) {
            // 400/413/422 de la clave, o fallo al guardar la respuesta o al confirmar: lo cacheado NO se envia.
            descartar(response);
            errores.resolveException(request, response, null, e);
        }
    }

    private static RespuestaHttp ejecutarCadena(FilterChain chain, CuerpoReleible solicitud,
                                                ContentCachingResponseWrapper respuesta) {
        try {
            chain.doFilter(solicitud, respuesta);
        } catch (IOException | ServletException e) {
            throw new FalloDeLaCadena(e);
        }
        return new RespuestaHttp(respuesta.getStatus(), respuesta.getContentType(),
                new String(respuesta.getContentAsByteArray(), StandardCharsets.UTF_8));
    }

    /** Status y headers pasan directo a la respuesta real; el cuerpo quedo solo en memoria y se pierde. */
    private static void descartar(HttpServletResponse response) {
        if (response.isCommitted()) {
            log.error("Idempotency-Key: la respuesta ya se habia enviado y no se puede reemplazar");
            return;
        }
        response.reset();
    }

    /** Una IOException/ServletException de la cadena, para atravesar la transaccion (y revertirla). */
    private static final class FalloDeLaCadena extends RuntimeException {

        FalloDeLaCadena(Exception causa) {
            super(causa);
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

    private static void repetir(HttpServletResponse response, RespuestaHttp guardada) throws IOException {
        response.setStatus(guardada.status());
        if (guardada.contentType() != null) {
            response.setContentType(guardada.contentType());
        }
        response.setHeader(REPETIDA, "true");
        byte[] cuerpo = guardada.cuerpo().getBytes(StandardCharsets.UTF_8);
        response.setContentLength(cuerpo.length);
        response.getOutputStream().write(cuerpo);
    }
}
