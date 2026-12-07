package pe.cevicherialourdes.support;

import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;

import pe.cevicherialourdes.shared.domain.port.out.VerificadorCredenciales;

/**
 * Para @WebMvcTest: sin base de datos, todo token bien firmado tiene credenciales vigentes. La revocacion real
 * (issue #10) se prueba en SeguridadJwtTest, StompSeguridadInterceptorTest y CredencialesRevocadasIT.
 */
@TestConfiguration
public class CredencialesVigentesPrueba {

    @Bean
    VerificadorCredenciales verificadorCredenciales() {
        return (usuarioId, version) -> true;
    }
}
