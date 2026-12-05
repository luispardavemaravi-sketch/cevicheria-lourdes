package pe.cevicherialourdes.caja;

import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;

import pe.cevicherialourdes.support.IntegracionBase;

/** HU-18 contra PostgreSQL real: una caja por dia operativo de Lima (RN-11, RN-14). */
@SuppressWarnings("rawtypes")
class CajaIT extends IntegracionBase {

    @BeforeEach
    @AfterEach
    void limpiar() {
        borrarCajaDeHoy();
    }

    private ResponseEntity<Map> abrir(String token, Object monto) {
        return llamar(HttpMethod.POST, "/api/v1/cajas/apertura", token, Map.of("montoInicial", monto), Map.class);
    }

    @Test
    void abre_laCajaDeHoyEnLima_conElSencillo() {
        ResponseEntity<Map> r = abrir(tokenAdmin(), new BigDecimal("50.50"));

        assertThat(r.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        assertThat(r.getBody()).containsEntry("fecha", hoyEnLima().toString()).containsEntry("estado", "ABIERTA");
        assertThat(jdbc.queryForObject("SELECT monto_inicial FROM caja WHERE fecha = ?", BigDecimal.class,
                hoyEnLima())).isEqualByComparingTo("50.50");
    }

    @Test
    void conCero_sePermite() {
        assertThat(abrir(tokenAdmin(), 0).getStatusCode()).isEqualTo(HttpStatus.CREATED);
    }

    @Test
    void segundaAperturaDelDia_409() {
        String admin = tokenAdmin();
        abrir(admin, 50);

        ResponseEntity<Map> r = abrir(admin, 20);

        assertThat(r.getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
        assertThat(r.getBody()).containsEntry("code", "CAJA_YA_ABIERTA");
        assertThat(jdbc.queryForObject("SELECT count(*) FROM caja WHERE fecha = ?", Integer.class, hoyEnLima()))
                .isEqualTo(1);
    }

    @Test
    void cerradaHoy_noSeReabre_409() {
        String admin = tokenAdmin();
        abrir(admin, 50);
        jdbc.update("UPDATE caja SET estado = 'CERRADA', cerrada_en = now() WHERE fecha = ?", hoyEnLima());

        ResponseEntity<Map> r = abrir(admin, 50);

        assertThat(r.getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
        assertThat(r.getBody()).containsEntry("code", "CAJA_YA_CERRADA");
    }

    @Test
    void negativo_400_yNoAbre() {
        ResponseEntity<Map> r = abrir(tokenAdmin(), -5);

        assertThat(r.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM caja WHERE fecha = ?", Integer.class, hoyEnLima()))
                .isZero();
    }

    @Test
    void mozo_403() {
        assertThat(abrir(tokenDe("MOZO"), 50).getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
    }

    /** El indice unico por fecha decide la carrera: una 201 y la otra 409, nunca dos cajas. */
    @Test
    void dosAperturasALaVez_unaCaja() throws Exception {
        String admin = tokenAdmin();
        ExecutorService hilos = Executors.newFixedThreadPool(2);
        try {
            for (int ronda = 0; ronda < 5; ronda++) {
                borrarCajaDeHoy();
                CountDownLatch largada = new CountDownLatch(1);
                Future<ResponseEntity<Map>> a = hilos.submit(() -> {
                    largada.await();
                    return abrir(admin, 10);
                });
                Future<ResponseEntity<Map>> b = hilos.submit(() -> {
                    largada.await();
                    return abrir(admin, 20);
                });
                largada.countDown();
                List<ResponseEntity<Map>> r = List.of(a.get(20, TimeUnit.SECONDS), b.get(20, TimeUnit.SECONDS));

                assertThat(r).extracting(ResponseEntity::getStatusCode)
                        .containsExactlyInAnyOrder(HttpStatus.CREATED, HttpStatus.CONFLICT);
                assertThat(r).filteredOn(x -> x.getStatusCode() == HttpStatus.CONFLICT).singleElement()
                        .satisfies(x -> assertThat(x.getBody()).containsEntry("code", "CAJA_YA_ABIERTA"));
                assertThat(jdbc.queryForObject("SELECT count(*) FROM caja WHERE fecha = ?", Integer.class,
                        hoyEnLima())).isEqualTo(1);
            }
        } finally {
            hilos.shutdownNow();
        }
    }
}
