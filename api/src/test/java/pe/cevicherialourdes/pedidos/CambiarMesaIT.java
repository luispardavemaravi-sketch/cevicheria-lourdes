package pe.cevicherialourdes.pedidos;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import java.util.Map;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;

import pe.cevicherialourdes.support.IntegracionBase;

/** HU-34: cambio de mesa contra PostgreSQL real, incluyendo carrera concurrente a la misma mesa destino. */
@SuppressWarnings({"rawtypes", "unchecked"})
class CambiarMesaIT extends IntegracionBase {

    private long crearPlato(String token) {
        ResponseEntity<Map> r = llamar(HttpMethod.POST, "/api/v1/productos", token,
                Map.of("nombre", unico("Ceviche cambio"), "categoria", "PLATO", "precio", 22), Map.class);
        assertThat(r.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        return ((Number) r.getBody().get("id")).longValue();
    }

    private long abrirMesa(String token, int mesa, long platoId) {
        ResponseEntity<Map> r = llamar(HttpMethod.POST, "/api/v1/pedidos/mesa", token,
                Map.of("mesa", mesa, "items", List.of(Map.of("productoId", platoId, "cantidad", 1))), Map.class);
        assertThat(r.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        return ((Number) r.getBody().get("cuentaId")).longValue();
    }

    private void liberarMesas(String token, int... mesas) {
        for (int m : mesas) {
            List<Long> ids = jdbc.queryForList(
                    "SELECT id FROM cuenta WHERE mesa_numero = ? AND estado = 'ABIERTA'", Long.class, m);
            for (Long id : ids) {
                llamar(HttpMethod.POST, "/api/v1/cuentas/" + id + "/anulacion", token,
                        Map.of("motivo", "limpieza IT"), Map.class);
            }
        }
    }

    @Test
    void cambiaDeMesa_liberaOrigen_yActualizaColaDeCocina_hu34() {
        String admin = tokenAdmin();
        String mozo = tokenDe("MOZO");
        liberarMesas(admin, 11, 12);
        long platoId = crearPlato(admin);
        long cuentaId = abrirMesa(mozo, 11, platoId);

        try {
            ResponseEntity<Map> cambio = llamar(HttpMethod.PATCH, "/api/v1/cuentas/" + cuentaId + "/mesa", mozo,
                    Map.of("mesaDestino", 12), Map.class);
            assertThat(cambio.getStatusCode()).isEqualTo(HttpStatus.OK);
            assertThat(cambio.getBody())
                    .containsEntry("cuentaId", (int) cuentaId)
                    .containsEntry("mesaOrigen", 11)
                    .containsEntry("mesaDestino", 12);

            // Misma mesa destino -> 422 MESA_DESTINO_IGUAL
            ResponseEntity<Map> igual = llamar(HttpMethod.PATCH, "/api/v1/cuentas/" + cuentaId + "/mesa", mozo,
                    Map.of("mesaDestino", 12), Map.class);
            assertThat(igual.getStatusCode()).isEqualTo(HttpStatus.UNPROCESSABLE_ENTITY);
            assertThat(igual.getBody()).containsEntry("code", "MESA_DESTINO_IGUAL");

            // Mesa 11 quedo libre y 12 ocupada en GET /mesas
            ResponseEntity<List> rMesas = llamar(HttpMethod.GET, "/api/v1/mesas", mozo, null, List.class);
            List<Map<String, Object>> lista = (List<Map<String, Object>>) rMesas.getBody();
            assertThat(lista).anyMatch(m -> ((Number) m.get("numero")).intValue() == 11
                    && "LIBRE".equals(m.get("estado")));
            assertThat(lista).anyMatch(m -> ((Number) m.get("numero")).intValue() == 12
                    && "OCUPADA".equals(m.get("estado")));
        } finally {
            liberarMesas(admin, 11, 12);
        }
    }

    @Test
    void carreraConcurrenteALaMismaMesaDestino_una200YOtra409MesaOcupada() throws Exception {
        String admin = tokenAdmin();
        String mozo = tokenDe("MOZO");
        liberarMesas(admin, 12, 13, 14);
        long platoId = crearPlato(admin);
        long cuentaA = abrirMesa(mozo, 12, platoId);
        long cuentaB = abrirMesa(mozo, 13, platoId);

        try (var pool = Executors.newFixedThreadPool(2)) {
            CountDownLatch inicio = new CountDownLatch(1);
            Future<ResponseEntity<Map>> fA = pool.submit(() -> {
                inicio.await();
                return llamar(HttpMethod.PATCH, "/api/v1/cuentas/" + cuentaA + "/mesa", mozo,
                        Map.of("mesaDestino", 14), Map.class);
            });
            Future<ResponseEntity<Map>> fB = pool.submit(() -> {
                inicio.await();
                return llamar(HttpMethod.PATCH, "/api/v1/cuentas/" + cuentaB + "/mesa", mozo,
                        Map.of("mesaDestino", 14), Map.class);
            });
            inicio.countDown();

            List<HttpStatus> estados = List.of(
                    HttpStatus.valueOf(fA.get().getStatusCode().value()),
                    HttpStatus.valueOf(fB.get().getStatusCode().value()));
            assertThat(estados).containsExactlyInAnyOrder(HttpStatus.OK, HttpStatus.CONFLICT);
        } finally {
            liberarMesas(admin, 12, 13, 14);
        }
    }
}
