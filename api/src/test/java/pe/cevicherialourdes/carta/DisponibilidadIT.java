package pe.cevicherialourdes.carta;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;

import pe.cevicherialourdes.support.IntegracionBase;

/** HU-06 contra PostgreSQL real. Producto propio (nombre unico) y mesa 9. */
@SuppressWarnings({"rawtypes", "unchecked"})
class DisponibilidadIT extends IntegracionBase {

    private static final int MESA = 9;
    private long producto;

    @BeforeEach
    void preparar() {
        liberarMesa(MESA);
        producto = ((Number) llamar(HttpMethod.POST, "/api/v1/productos", tokenAdmin(),
                Map.of("nombre", unico("Causa"), "categoria", "PLATO", "precio", 9), Map.class).getBody().get("id"))
                .longValue();
    }

    @AfterEach
    void limpiar() {
        liberarMesa(MESA);
    }

    private ResponseEntity<Map> marcar(String token, long id, boolean disponible) {
        return llamar(HttpMethod.PATCH, "/api/v1/productos/" + id + "/disponibilidad", token,
                Map.of("disponible", disponible), Map.class);
    }

    private ResponseEntity<Map> pedir() {
        return llamar(HttpMethod.POST, "/api/v1/pedidos/mesa", tokenDe("MOZO"), Map.of("mesa", MESA, "items",
                List.of(Map.of("productoId", producto, "cantidad", 1))), Map.class);
    }

    @Test
    void cocinaLoAgota_noSePuedePedir_adminLoRepone_yYaSePuede_hu06() {
        ResponseEntity<Map> agotado = marcar(tokenDe("COCINA"), producto, false);
        assertThat(agotado.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(agotado.getBody()).containsEntry("disponible", false);
        assertThat(jdbc.queryForObject("SELECT disponible FROM producto WHERE id = ?", Boolean.class, producto))
                .isFalse();

        ResponseEntity<Map> rechazado = pedir();
        assertThat(rechazado.getStatusCode()).isEqualTo(HttpStatus.UNPROCESSABLE_ENTITY);
        assertThat(rechazado.getBody()).containsEntry("code", "PRODUCTO_AGOTADO");
        assertThat(jdbc.queryForObject("SELECT count(*) FROM cuenta WHERE mesa_numero = ?", Integer.class, MESA))
                .as("no abre la cuenta").isZero();

        assertThat(marcar(tokenAdmin(), producto, true).getBody()).containsEntry("disponible", true);
        assertThat(pedir().getStatusCode()).isEqualTo(HttpStatus.CREATED);
    }

    @Test
    void mozo403_inexistente404_dadoDeBaja409() {
        assertThat(marcar(tokenDe("MOZO"), producto, false).getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
        assertThat(marcar(tokenDe("COCINA"), 987654321L, false).getBody())
                .containsEntry("code", "PRODUCTO_NO_ENCONTRADO");
        jdbc.update("UPDATE producto SET activo = FALSE WHERE id = ?", producto);
        assertThat(marcar(tokenDe("COCINA"), producto, false).getBody()).containsEntry("code", "PRODUCTO_INACTIVO");
    }
}
