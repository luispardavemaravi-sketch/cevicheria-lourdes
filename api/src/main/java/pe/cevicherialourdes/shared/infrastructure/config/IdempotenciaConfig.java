package pe.cevicherialourdes.shared.infrastructure.config;

import org.springdoc.core.customizers.OpenApiCustomizer;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.boot.autoconfigure.security.SecurityProperties;
import org.springframework.boot.web.servlet.FilterRegistrationBean;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.web.servlet.HandlerExceptionResolver;

import io.swagger.v3.oas.models.Operation;
import io.swagger.v3.oas.models.PathItem;
import io.swagger.v3.oas.models.media.StringSchema;
import io.swagger.v3.oas.models.parameters.HeaderParameter;
import io.swagger.v3.oas.models.responses.ApiResponse;
import io.swagger.v3.oas.models.responses.ApiResponses;

import pe.cevicherialourdes.shared.domain.port.in.IdempotenciaUseCase;
import pe.cevicherialourdes.shared.infrastructure.adapter.in.web.IdempotenciaFilter;
import pe.cevicherialourdes.shared.infrastructure.adapter.in.web.RutasIdempotentes;

/** Issue #14: registra el filtro de Idempotency-Key despues de Spring Security y lo documenta en Swagger. */
@Configuration
@EnableScheduling
public class IdempotenciaConfig {

    @Bean
    public FilterRegistrationBean<IdempotenciaFilter> filtroIdempotencia(
            IdempotenciaUseCase idempotencia,
            @Qualifier("handlerExceptionResolver") HandlerExceptionResolver errores) {
        FilterRegistrationBean<IdempotenciaFilter> registro =
                new FilterRegistrationBean<>(new IdempotenciaFilter(idempotencia, errores));
        registro.addUrlPatterns("/api/*");
        // Despues de la cadena de seguridad (-100): ya hay usuario autenticado y un 401 no consume la clave.
        registro.setOrder(SecurityProperties.DEFAULT_FILTER_ORDER + 10);
        return registro;
    }

    @Bean
    public OpenApiCustomizer documentarIdempotencyKey() {
        return openApi -> RutasIdempotentes.PLANTILLAS.forEach(plantilla -> {
            PathItem ruta = openApi.getPaths() == null ? null : openApi.getPaths().get(plantilla);
            if (ruta == null || ruta.getPost() == null) {
                return;
            }
            Operation post = ruta.getPost();
            post.addParametersItem(new HeaderParameter().name(IdempotenciaFilter.ENCABEZADO).required(true)
                    .schema(new StringSchema().format("uuid"))
                    .description("UUID nuevo por operacion; el MISMO al reintentar. Misma clave y mismo cuerpo: "
                            + "devuelve la respuesta guardada sin crear nada (header " + IdempotenciaFilter.REPETIDA
                            + ": true). Vence a las 24 h."));
            if (post.getResponses() == null) {
                post.setResponses(new ApiResponses());
            }
            agregarCodigo(post.getResponses(), "400", "IDEMPOTENCY_KEY_REQUERIDA, IDEMPOTENCY_KEY_INVALIDA");
            agregarCodigo(post.getResponses(), "409", "SOLICITUD_EN_PROCESO (misma Idempotency-Key aun en curso)");
            agregarCodigo(post.getResponses(), "422", "IDEMPOTENCY_KEY_REUTILIZADA (misma clave, otro cuerpo)");
        });
    }

    private static void agregarCodigo(ApiResponses respuestas, String status, String codigos) {
        ApiResponse respuesta = respuestas.get(status);
        if (respuesta == null) {
            respuestas.addApiResponse(status, OpenApiConfig.comoProblemDetail(new ApiResponse().description(codigos)));
        } else {
            respuesta.setDescription(respuesta.getDescription() + ", " + codigos);
            OpenApiConfig.comoProblemDetail(respuesta);
        }
    }
}
