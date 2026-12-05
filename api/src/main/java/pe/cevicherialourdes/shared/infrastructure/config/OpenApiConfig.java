package pe.cevicherialourdes.shared.infrastructure.config;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.springdoc.core.customizers.OpenApiCustomizer;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.MediaType;

import io.swagger.v3.oas.annotations.OpenAPIDefinition;
import io.swagger.v3.oas.annotations.enums.SecuritySchemeType;
import io.swagger.v3.oas.annotations.info.Info;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.security.SecurityScheme;
import io.swagger.v3.oas.models.Components;
import io.swagger.v3.oas.models.media.ArraySchema;
import io.swagger.v3.oas.models.media.Content;
import io.swagger.v3.oas.models.media.IntegerSchema;
import io.swagger.v3.oas.models.media.ObjectSchema;
import io.swagger.v3.oas.models.media.Schema;
import io.swagger.v3.oas.models.media.StringSchema;
import io.swagger.v3.oas.models.responses.ApiResponse;

/**
 * Swagger: todas las operaciones piden JWT salvo las marcadas con @SecurityRequirements vacio.
 * Convencion: la descripcion de cada operacion empieza con "Rol: ..." (que roles pueden llamarla).
 * <p>
 * Los errores: basta con declarar {@code @ApiResponse(responseCode = "409", description = "CODIGO")} en el
 * controller. Sin {@code content}, springdoc les pondria el DTO de exito del metodo; {@link #erroresComoProblemDetail()}
 * reemplaza el contenido de toda respuesta 4xx/5xx por el esquema {@value #ESQUEMA_ERROR} (lo que de verdad
 * devuelven {@code GlobalExceptionHandler} y {@code ProblemDetailSecurityHandler}).
 */
@Configuration
@OpenAPIDefinition(
        info = @Info(title = "Cevicheria Lourdes - Pedidos y Caja", version = "v1"),
        security = @SecurityRequirement(name = "bearer"))
@SecurityScheme(name = "bearer", type = SecuritySchemeType.HTTP, scheme = "bearer", bearerFormat = "JWT")
public class OpenApiConfig {

    public static final String ESQUEMA_ERROR = "ProblemDetail";

    @Bean
    public OpenApiCustomizer erroresComoProblemDetail() {
        return openApi -> {
            if (openApi.getComponents() == null) {
                openApi.setComponents(new Components());
            }
            openApi.getComponents().addSchemas(ESQUEMA_ERROR, esquemaProblemDetail());
            if (openApi.getPaths() == null) {
                return;
            }
            openApi.getPaths().values().forEach(ruta -> ruta.readOperations().forEach(operacion -> {
                if (operacion.getResponses() != null) {
                    operacion.getResponses().forEach((codigo, respuesta) -> {
                        if (esError(codigo)) {
                            usarProblemDetail(respuesta);
                        }
                    });
                }
            }));
        };
    }

    private static boolean esError(String codigo) {
        return codigo.startsWith("4") || codigo.startsWith("5");
    }

    private static void usarProblemDetail(ApiResponse respuesta) {
        comoProblemDetail(respuesta);
    }

    /** Pone el esquema {@value #ESQUEMA_ERROR} como contenido de una respuesta de error. */
    public static ApiResponse comoProblemDetail(ApiResponse respuesta) {
        Schema<?> referencia = new Schema<>().$ref("#/components/schemas/" + ESQUEMA_ERROR);
        respuesta.setContent(new Content().addMediaType(MediaType.APPLICATION_PROBLEM_JSON_VALUE,
                new io.swagger.v3.oas.models.media.MediaType().schema(referencia)));
        return respuesta;
    }

    /** RFC 7807 + las propiedades que agrega la API: code, timestamp y fields (solo en 400 por validacion). */
    @SuppressWarnings("rawtypes")
    private static Schema<?> esquemaProblemDetail() {
        ObjectSchema campo = new ObjectSchema();
        campo.addProperty("campo", new StringSchema().example("nombre"));
        campo.addProperty("mensaje", new StringSchema().example("no debe estar vacio"));

        Map<String, Schema> propiedades = new LinkedHashMap<>();
        propiedades.put("type", new StringSchema().example("urn:cevicheria:error:mesa_ocupada"));
        propiedades.put("title", new StringSchema().example("Conflict"));
        propiedades.put("status", new IntegerSchema().example(409));
        propiedades.put("detail", new StringSchema().example("La mesa 5 ya tiene una cuenta abierta"));
        propiedades.put("instance", new StringSchema().example("/api/v1/pedidos/mesa"));
        propiedades.put("code", new StringSchema().example("MESA_OCUPADA")
                .description("Codigo estable MAYUSCULAS_CON_GUION para el frontend"));
        propiedades.put("timestamp", new StringSchema().format("date-time"));
        propiedades.put("fields", new ArraySchema().items(campo)
                .description("Solo en 400 VALIDACION_FALLIDA: un elemento por campo invalido"));

        ObjectSchema esquema = new ObjectSchema();
        esquema.setProperties(propiedades);
        esquema.setRequired(List.of("type", "title", "status", "detail", "code", "timestamp"));
        esquema.setDescription("Error de la API (RFC 7807, application/problem+json)");
        return esquema;
    }
}
