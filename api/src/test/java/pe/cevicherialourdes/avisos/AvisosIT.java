package pe.cevicherialourdes.avisos;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import java.util.Map;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;

import pe.cevicherialourdes.support.IntegracionBase;

/** HU-28 contra PostgreSQL real. Cada prueba usa un insumo propio y lo borra al final. */
@SuppressWarnings("rawtypes")
class AvisosIT extends IntegracionBase {

    private ResponseEntity<Map> avisar(String token, long insumoId, String prioridad) {
        return llamar(HttpMethod.POST, "/api/v1/avisos", token, Map.of("insumoId", insumoId, "prioridad", prioridad),
                Map.class);
    }

    @Test
    void avisar_201_seGuardaPendiente() {
        String nombre = unico("Cebolla");
        long insumo = crearInsumo(nombre, true);

        ResponseEntity<Map> r = avisar(tokenDe("MOZO"), insumo, "URGENTE");

        assertThat(r.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        assertThat(r.getBody()).containsEntry("insumo", nombre).containsEntry("estado", "PENDIENTE")
                .containsEntry("prioridad", "URGENTE");
        long id = ((Number) r.getBody().get("id")).longValue();
        assertThat(jdbc.queryForMap("SELECT estado, prioridad, insumo_id FROM aviso_insumo WHERE id = ?", id))
                .containsEntry("estado", "PENDIENTE").containsEntry("prioridad", "URGENTE")
                .containsEntry("insumo_id", insumo);
        borrarInsumo(insumo);
    }

    @Test
    void segundoAvisoDelMismoInsumo_409_hastaQueEsteListo_rn15() {
        long insumo = crearInsumo(unico("Camote"), true);
        String mozo = tokenDe("MOZO");
        ResponseEntity<Map> primero = avisar(mozo, insumo, "NORMAL");
        long id = ((Number) primero.getBody().get("id")).longValue();

        ResponseEntity<Map> repetido = avisar(mozo, insumo, "URGENTE");
        assertThat(repetido.getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
        assertThat(repetido.getBody()).containsEntry("code", "AVISO_YA_PENDIENTE");

        jdbc.update("UPDATE aviso_insumo SET estado = 'PREPARANDO', preparando_en = now() WHERE id = ?", id);
        assertThat(avisar(mozo, insumo, "NORMAL").getStatusCode()).as("PREPARANDO tampoco esta LISTO")
                .isEqualTo(HttpStatus.CONFLICT);

        jdbc.update("UPDATE aviso_insumo SET estado = 'LISTO', listo_en = now() WHERE id = ?", id);
        assertThat(avisar(mozo, insumo, "NORMAL").getStatusCode()).isEqualTo(HttpStatus.CREATED);
        borrarInsumo(insumo);
    }

    /** Dos mozos a la vez: el chequeo previo no basta; el indice ux_aviso_pendiente deja pasar solo a uno. */
    @Test
    void dosMozosAvisanALaVez_uno201_otro409() throws Exception {
        String mozoA = tokenDe("MOZO");
        String mozoB = tokenDe("MOZO");
        ExecutorService hilos = Executors.newFixedThreadPool(2);
        try {
            for (int i = 0; i < 5; i++) {
                long insumo = crearInsumo(unico("Lechuga"), true);
                CountDownLatch largada = new CountDownLatch(1);
                Future<ResponseEntity<Map>> a = hilos.submit(() -> {
                    largada.await();
                    return avisar(mozoA, insumo, "URGENTE");
                });
                Future<ResponseEntity<Map>> b = hilos.submit(() -> {
                    largada.await();
                    return avisar(mozoB, insumo, "URGENTE");
                });
                largada.countDown();
                List<ResponseEntity<Map>> r = List.of(a.get(20, TimeUnit.SECONDS), b.get(20, TimeUnit.SECONDS));

                assertThat(r).extracting(ResponseEntity::getStatusCode)
                        .containsExactlyInAnyOrder(HttpStatus.CREATED, HttpStatus.CONFLICT);
                assertThat(r).filteredOn(x -> x.getStatusCode() == HttpStatus.CONFLICT).singleElement()
                        .satisfies(x -> assertThat(x.getBody()).containsEntry("code", "AVISO_YA_PENDIENTE"));
                assertThat(jdbc.queryForObject("SELECT count(*) FROM aviso_insumo WHERE insumo_id = ?",
                        Integer.class, insumo)).isEqualTo(1);
                borrarInsumo(insumo);
            }
        } finally {
            hilos.shutdownNow();
        }
    }

    @Test
    void insumoDesactivado_422_eInexistente_422() {
        long insumo = crearInsumo(unico("Fideos"), false);
        String mozo = tokenDe("MOZO");

        assertThat(avisar(mozo, insumo, "NORMAL").getBody()).containsEntry("code", "INSUMO_INACTIVO");
        ResponseEntity<Map> inexistente = avisar(mozo, 987654321L, "NORMAL");
        assertThat(inexistente.getStatusCode()).isEqualTo(HttpStatus.UNPROCESSABLE_ENTITY);
        assertThat(inexistente.getBody()).containsEntry("code", "INSUMO_NO_ENCONTRADO");
        borrarInsumo(insumo);
    }

    @Test
    void cocinaNoEnviaAvisos_403() {
        assertThat(avisar(tokenDe("COCINA"), 1L, "NORMAL").getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
    }
}
