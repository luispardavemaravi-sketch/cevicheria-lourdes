package pe.cevicherialourdes.identidad;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.reset;

import java.util.Map;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DataAccessResourceFailureException;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;

import pe.cevicherialourdes.identidad.domain.port.out.UsuarioRepositorio;
import pe.cevicherialourdes.support.IntegracionBase;

/**
 * Issue #10, falla cerrada: si la consulta de credenciales falla por la base (no por el token), la API responde
 * 503 SERVICIO_NO_DISPONIBLE, nunca 401 (un 401 haria que el cliente cierre la sesion). Servidor real, con el
 * repositorio real espiado para simular la caida solo en la consulta por PK.
 */
@SuppressWarnings("rawtypes")
class CredencialesBaseCaidaIT extends IntegracionBase {

    @MockitoSpyBean UsuarioRepositorio usuarios;

    @AfterEach
    void restablecer() {
        reset(usuarios);
    }

    @Test
    void repositorioCaido_503_nunca401_yAlVolverSigueValiendoElMismoToken() {
        String token = tokenDe("MOZO");
        doThrow(new DataAccessResourceFailureException("conexion rechazada")).when(usuarios).buscarPorId(anyLong());

        ResponseEntity<Map> caida = llamar(HttpMethod.GET, "/api/v1/productos", token, null, Map.class);

        assertThat(caida.getStatusCode()).isEqualTo(HttpStatus.SERVICE_UNAVAILABLE);
        assertThat(caida.getBody()).containsEntry("code", "SERVICIO_NO_DISPONIBLE");
        assertThat(caida.getHeaders().getFirst("Retry-After")).isEqualTo("5");
        assertThat(caida.getBody().toString()).doesNotContain("conexion rechazada");

        reset(usuarios);
        assertThat(llamar(HttpMethod.GET, "/api/v1/productos", token, null, Map.class).getStatusCode())
                .as("no se deslogueo: el mismo token vuelve a servir").isEqualTo(HttpStatus.OK);
    }
}
