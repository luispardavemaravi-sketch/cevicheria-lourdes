package pe.cevicherialourdes.shared.infrastructure.adapter.in.web;

import java.net.URI;
import java.time.Clock;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.MediaType;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.orm.ObjectOptimisticLockingFailureException;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.web.ErrorResponse;
import org.springframework.web.HttpMediaTypeNotAcceptableException;
import org.springframework.web.HttpMediaTypeNotSupportedException;
import org.springframework.web.HttpRequestMethodNotSupportedException;
import org.springframework.web.bind.MissingServletRequestParameterException;
import org.springframework.validation.method.ParameterErrors;
import org.springframework.validation.method.ParameterValidationResult;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.method.annotation.HandlerMethodValidationException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.springframework.web.servlet.resource.NoResourceFoundException;

import pe.cevicherialourdes.shared.domain.exception.AccesoBloqueadoException;
import pe.cevicherialourdes.shared.domain.exception.ConflictoNegocioException;
import pe.cevicherialourdes.shared.domain.exception.DomainException;
import pe.cevicherialourdes.shared.domain.exception.NoAutenticadoException;
import pe.cevicherialourdes.shared.domain.exception.RecursoNoEncontradoException;
import pe.cevicherialourdes.shared.domain.exception.ReglaNegocioException;

/**
 * Traduce toda excepcion a ProblemDetail (RFC 7807) con un "code" estable para el frontend.
 * Nunca expone stack traces, nombres de tablas ni mensajes internos.
 */
@RestControllerAdvice
public class GlobalExceptionHandler {

    private static final Logger log = LoggerFactory.getLogger(GlobalExceptionHandler.class);

    private final Clock clock;

    public GlobalExceptionHandler(Clock clock) {
        this.clock = clock;
    }

    // ---- Negocio --------------------------------------------------------------------------

    @ExceptionHandler(RecursoNoEncontradoException.class)
    ResponseEntity<ProblemDetail> noEncontrado(RecursoNoEncontradoException ex) {
        return negocio(HttpStatus.NOT_FOUND, ex);
    }

    @ExceptionHandler(ConflictoNegocioException.class)
    ResponseEntity<ProblemDetail> conflicto(ConflictoNegocioException ex) {
        return negocio(HttpStatus.CONFLICT, ex);
    }

    @ExceptionHandler(ReglaNegocioException.class)
    ResponseEntity<ProblemDetail> reglaNegocio(ReglaNegocioException ex) {
        return negocio(HttpStatus.UNPROCESSABLE_ENTITY, ex);
    }

    @ExceptionHandler(NoAutenticadoException.class)
    ResponseEntity<ProblemDetail> noAutenticado(NoAutenticadoException ex) {
        return negocio(HttpStatus.UNAUTHORIZED, ex);
    }

    @ExceptionHandler(AccesoBloqueadoException.class)
    ResponseEntity<ProblemDetail> bloqueado(AccesoBloqueadoException ex) {
        return negocio(HttpStatus.LOCKED, ex);
    }

    // ---- Entrada invalida -----------------------------------------------------------------

    @ExceptionHandler(MethodArgumentNotValidException.class)
    ResponseEntity<ProblemDetail> validacion(MethodArgumentNotValidException ex) {
        List<CampoInvalido> campos = ex.getBindingResult().getFieldErrors().stream()
                .map(e -> new CampoInvalido(e.getField(), e.getDefaultMessage()))
                .toList();
        return responder(HttpStatus.BAD_REQUEST, "VALIDACION_FALLIDA",
                "Hay campos con datos invalidos", campos);
    }

    /**
     * Spring 6 valida asi un cuerpo que es una lista ({@code @RequestBody List<@Valid X>}): mismo formato que
     * {@link #validacion}, con el indice del elemento en el campo ({@code [2].nombre}).
     */
    @ExceptionHandler(HandlerMethodValidationException.class)
    ResponseEntity<ProblemDetail> validacionDeMetodo(HandlerMethodValidationException ex) {
        List<CampoInvalido> campos = new ArrayList<>();
        for (ParameterValidationResult resultado : ex.getParameterValidationResults()) {
            if (resultado instanceof ParameterErrors errores) {
                String prefijo = errores.getContainerIndex() == null ? "" : "[" + errores.getContainerIndex() + "].";
                errores.getFieldErrors().forEach(e -> campos.add(
                        new CampoInvalido(prefijo + e.getField(), e.getDefaultMessage())));
            } else {
                String nombre = resultado.getMethodParameter().getParameterName();
                String campo = resultado.getContainerIndex() == null ? nombre
                        : nombre + "[" + resultado.getContainerIndex() + "]";
                resultado.getResolvableErrors().forEach(e -> campos.add(
                        new CampoInvalido(campo, e.getDefaultMessage())));
            }
        }
        return responder(HttpStatus.BAD_REQUEST, "VALIDACION_FALLIDA", "Hay campos con datos invalidos", campos);
    }

    /** Errores de protocolo que detecta un filtro, p. ej. Idempotency-Key ausente o invalida (issue #14). */
    @ExceptionHandler(SolicitudInvalidaException.class)
    ResponseEntity<ProblemDetail> solicitudInvalida(SolicitudInvalidaException ex) {
        return responder(ex.getStatus(), ex.getCodigo(), ex.getMessage(), List.of());
    }

    /** JSON mal formado, cuerpo ausente o un valor que no encaja en el tipo (p. ej. un enum inexistente). */
    @ExceptionHandler(HttpMessageNotReadableException.class)
    ResponseEntity<ProblemDetail> cuerpoIlegible(HttpMessageNotReadableException ex) {
        return responder(HttpStatus.BAD_REQUEST, "CUERPO_INVALIDO",
                "El cuerpo de la solicitud falta o no es un JSON valido para esta operacion", List.of());
    }

    @ExceptionHandler(MissingServletRequestParameterException.class)
    ResponseEntity<ProblemDetail> parametroFaltante(MissingServletRequestParameterException ex) {
        return responder(HttpStatus.BAD_REQUEST, "PARAMETRO_REQUERIDO",
                "Falta el parametro '" + ex.getParameterName() + "'", List.of());
    }

    @ExceptionHandler(MethodArgumentTypeMismatchException.class)
    ResponseEntity<ProblemDetail> parametroInvalido(MethodArgumentTypeMismatchException ex) {
        return responder(HttpStatus.BAD_REQUEST, "PARAMETRO_INVALIDO",
                "El parametro '" + ex.getName() + "' tiene un formato invalido", List.of());
    }

    @ExceptionHandler(NoResourceFoundException.class)
    ResponseEntity<ProblemDetail> rutaInexistente(NoResourceFoundException ex) {
        return responder(HttpStatus.NOT_FOUND, "RUTA_NO_ENCONTRADA", "La ruta solicitada no existe", List.of());
    }

    /** 405 con el header {@code Allow} (RFC 9110). */
    @ExceptionHandler(HttpRequestMethodNotSupportedException.class)
    ResponseEntity<ProblemDetail> metodoNoPermitido(HttpRequestMethodNotSupportedException ex) {
        ResponseEntity<ProblemDetail> respuesta = responder(HttpStatus.METHOD_NOT_ALLOWED, "METODO_NO_PERMITIDO",
                "Metodo HTTP no permitido en esta ruta", List.of());
        return ResponseEntity.status(respuesta.getStatusCode()).headers(respuesta.getHeaders())
                .headers(h -> h.addAll(ex.getHeaders())).body(respuesta.getBody());
    }

    @ExceptionHandler(HttpMediaTypeNotSupportedException.class)
    ResponseEntity<ProblemDetail> tipoNoSoportado(HttpMediaTypeNotSupportedException ex) {
        return responder(HttpStatus.UNSUPPORTED_MEDIA_TYPE, "TIPO_CONTENIDO_NO_SOPORTADO",
                "El cuerpo debe enviarse como application/json", List.of());
    }

    /** El cliente pidio (Accept) un formato que la API no produce; igual recibe el error en problem+json. */
    @ExceptionHandler(HttpMediaTypeNotAcceptableException.class)
    ResponseEntity<ProblemDetail> formatoNoAceptable(HttpMediaTypeNotAcceptableException ex) {
        return responder(HttpStatus.NOT_ACCEPTABLE, "FORMATO_NO_ACEPTABLE",
                "La API solo responde application/json", List.of());
    }

    // ---- Concurrencia y persistencia ------------------------------------------------------

    @ExceptionHandler(ObjectOptimisticLockingFailureException.class)
    ResponseEntity<ProblemDetail> concurrencia(ObjectOptimisticLockingFailureException ex) {
        log.warn("Conflicto de concurrencia: {}", ex.getPersistentClassName());
        return responder(HttpStatus.CONFLICT, "CONFLICTO_CONCURRENTE",
                "Otro usuario modifico este registro. Vuelve a cargar e intenta de nuevo", List.of());
    }

    @ExceptionHandler(DataIntegrityViolationException.class)
    ResponseEntity<ProblemDetail> integridad(DataIntegrityViolationException ex) {
        // El detalle (nombre de constraint) va al log, nunca al cliente.
        log.warn("Restriccion de base de datos violada: {}", ex.getMostSpecificCause().getMessage());
        return responder(HttpStatus.CONFLICT, "RESTRICCION_VIOLADA",
                "La operacion viola una regla de datos del sistema", List.of());
    }

    // ---- Seguridad (cuando la lanza @PreAuthorize dentro del controller) -------------------

    @ExceptionHandler(AccessDeniedException.class)
    ResponseEntity<ProblemDetail> accesoDenegado(AccessDeniedException ex) {
        return responder(HttpStatus.FORBIDDEN, "ACCESO_DENEGADO",
                "Tu rol no tiene permiso para esta operacion", List.of());
    }

    // ---- Ultima red ------------------------------------------------------------------------

    /**
     * Cualquier otro error de Spring MVC causado por la solicitud (header obligatorio ausente, etc.) trae su propio
     * 4xx ({@link ErrorResponse}): se respeta, nunca se convierte en 500. Lo demas es un error del servidor.
     */
    @ExceptionHandler(Exception.class)
    ResponseEntity<ProblemDetail> inesperado(Exception ex) {
        if (ex instanceof ErrorResponse error && error.getStatusCode().is4xxClientError()) {
            log.debug("Solicitud rechazada por Spring MVC: {}", ex.getClass().getSimpleName());
            return responder(error.getStatusCode(), "SOLICITUD_INVALIDA",
                    "La solicitud no es valida para esta ruta", List.of());
        }
        log.error("Error no controlado", ex);
        return responder(HttpStatus.INTERNAL_SERVER_ERROR, "ERROR_INTERNO",
                "Ocurrio un error inesperado. Intenta de nuevo", List.of());
    }

    // ---------------------------------------------------------------------------------------

    private ResponseEntity<ProblemDetail> negocio(HttpStatus status, DomainException ex) {
        ResponseEntity<ProblemDetail> respuesta = responder(status, ex.getCodigo(), ex.getMessage(), List.of());
        ex.getDetalles().forEach(respuesta.getBody()::setProperty);
        return respuesta;
    }

    private ResponseEntity<ProblemDetail> responder(HttpStatusCode status, String codigo, String detalle,
                                                    List<CampoInvalido> campos) {
        ProblemDetail problema = ProblemDetail.forStatusAndDetail(status, detalle);
        problema.setType(URI.create("urn:cevicheria:error:" + codigo.toLowerCase(Locale.ROOT)));
        HttpStatus conocido = HttpStatus.resolve(status.value());
        problema.setTitle(conocido == null ? null : conocido.getReasonPhrase());
        problema.setProperty("code", codigo);
        problema.setProperty("timestamp", OffsetDateTime.now(clock));
        if (!campos.isEmpty()) {
            problema.setProperty("fields", campos);
        }
        return ResponseEntity.status(status).contentType(MediaType.APPLICATION_PROBLEM_JSON).body(problema);
    }

    public record CampoInvalido(String campo, String mensaje) {
    }
}
