package pe.cevicherialourdes.caja;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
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

/** HU-19 contra PostgreSQL real. */
@SuppressWarnings({"rawtypes", "unchecked"})
class CobroIT extends IntegracionBase {

    private static final int MESA = 6;
    private String admin;
    private String mozo;

    @BeforeEach
    void preparar() {
        liberarMesa(MESA);
        admin = tokenAdmin();
        mozo = tokenDe("MOZO");
        abrirCajaDeHoy();
    }

    @AfterEach
    void limpiar() {
        liberarMesa(MESA);
    }

    /** Mesa con 2 ceviches (S/ 30.00). */
    private long abrirMesa() {
        ResponseEntity<Map> r = llamar(HttpMethod.POST, "/api/v1/pedidos/mesa", mozo, Map.of("mesa", MESA, "items",
                List.of(Map.of("productoId", productoId("Ceviche de pescado"), "cantidad", 2))), Map.class);
        assertThat(r.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        return ((Number) r.getBody().get("cuentaId")).longValue();
    }

    private ResponseEntity<Map> pagar(long cuentaId, Map<String, Object> cuerpo) {
        return llamar(HttpMethod.POST, "/api/v1/cuentas/" + cuentaId + "/pagos", admin, cuerpo, Map.class);
    }

    private int pagosDe(long cuentaId) {
        return jdbc.queryForObject("SELECT count(*) FROM pago WHERE cuenta_id = ?", Integer.class, cuentaId);
    }

    private String estadoDe(long cuentaId) {
        return jdbc.queryForObject("SELECT estado FROM cuenta WHERE id = ?", String.class, cuentaId);
    }

    @Test
    void efectivo_vueltoDelBackend_cuentaPagada_yMesaLibre() {
        long cuentaId = abrirMesa();

        ResponseEntity<Map> r = pagar(cuentaId, Map.of("metodo", "EFECTIVO", "recibido", new BigDecimal("50.00")));

        assertThat(r.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        assertThat(new BigDecimal(r.getBody().get("total").toString())).isEqualByComparingTo("30.00");
        assertThat(new BigDecimal(r.getBody().get("vuelto").toString())).isEqualByComparingTo("20.00");
        assertThat(estadoDe(cuentaId)).isEqualTo("PAGADA");
        Map<String, Object> pago = jdbc.queryForMap("""
                SELECT p.monto, p.recibido, p.vuelto, p.caja_id, c.fecha FROM pago p JOIN caja c ON c.id = p.caja_id
                WHERE p.cuenta_id = ?""", cuentaId);
        assertThat((BigDecimal) pago.get("monto")).isEqualByComparingTo("30.00");
        assertThat((BigDecimal) pago.get("vuelto")).isEqualByComparingTo("20.00");
        assertThat(pago.get("fecha").toString()).isEqualTo(hoyEnLima().toString());
        assertThat(jdbc.queryForObject("SELECT pagada_en IS NOT NULL FROM cuenta WHERE id = ?", Boolean.class,
                cuentaId)).isTrue();

        ResponseEntity<Map> nueva = llamar(HttpMethod.POST, "/api/v1/pedidos/mesa", mozo, Map.of("mesa", MESA,
                "items", List.of(Map.of("productoId", productoId("Ceviche de pescado"), "cantidad", 1))), Map.class);
        assertThat(nueva.getStatusCode()).as("la mesa quedo libre").isEqualTo(HttpStatus.CREATED);
    }

    @Test
    void yape_conYSinNroDeOperacion() {
        long cuentaId = abrirMesa();

        ResponseEntity<Map> r = pagar(cuentaId, Map.of("metodo", "YAPE", "nroOperacion", "98765432"));

        assertThat(r.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        assertThat(r.getBody()).containsEntry("nroOperacion", "98765432").containsEntry("estadoCuenta", "PAGADA");
        assertThat(new BigDecimal(r.getBody().get("vuelto").toString())).isEqualByComparingTo("0.00");
        assertThat(jdbc.queryForObject("SELECT nro_operacion FROM pago WHERE cuenta_id = ?", String.class,
                cuentaId)).isEqualTo("98765432");

        liberarMesa(MESA);
        long otra = abrirMesa();
        assertThat(pagar(otra, Map.of("metodo", "YAPE")).getStatusCode()).isEqualTo(HttpStatus.CREATED);
    }

    @Test
    void sinCajaAbierta_409_yLaCuentaSigueAbierta_rn11() {
        long cuentaId = abrirMesa();
        borrarCajaDeHoy();

        ResponseEntity<Map> r = pagar(cuentaId, Map.of("metodo", "YAPE"));

        assertThat(r.getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
        assertThat(r.getBody()).containsEntry("code", "CAJA_NO_ABIERTA");
        assertThat(estadoDe(cuentaId)).isEqualTo("ABIERTA");
        assertThat(pagosDe(cuentaId)).isZero();
    }

    @Test
    void cuentaPagada_esInmutable_rn09() {
        long cuentaId = abrirMesa();
        pagar(cuentaId, Map.of("metodo", "YAPE"));

        ResponseEntity<Map> otraVez = pagar(cuentaId, Map.of("metodo", "EFECTIVO", "recibido", 100));
        ResponseEntity<Map> agregar = llamar(HttpMethod.POST, "/api/v1/cuentas/" + cuentaId + "/pedidos", mozo,
                Map.of("items", List.of(Map.of("productoId", productoId("Ceviche de pescado"), "cantidad", 1))),
                Map.class);

        assertThat(otraVez.getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
        assertThat(otraVez.getBody()).containsEntry("code", "CUENTA_PAGADA");
        assertThat(agregar.getBody()).containsEntry("code", "CUENTA_PAGADA");
        assertThat(pagosDe(cuentaId)).isEqualTo(1);
        assertThat(jdbc.queryForObject("SELECT total FROM cuenta WHERE id = ?", BigDecimal.class, cuentaId))
                .isEqualByComparingTo("30.00");
    }

    @Test
    void efectivoInsuficiente_422_sinPagoNiCambios_rn08() {
        long cuentaId = abrirMesa();

        ResponseEntity<Map> r = pagar(cuentaId, Map.of("metodo", "EFECTIVO", "recibido", new BigDecimal("29.99")));

        assertThat(r.getStatusCode()).isEqualTo(HttpStatus.UNPROCESSABLE_ENTITY);
        assertThat(r.getBody()).containsEntry("code", "EFECTIVO_INSUFICIENTE");
        assertThat(estadoDe(cuentaId)).isEqualTo("ABIERTA");
        assertThat(pagosDe(cuentaId)).isZero();
    }

    @Test
    void cuentaInexistente_404_yMozo403() {
        assertThat(pagar(987654321L, Map.of("metodo", "YAPE")).getBody()).containsEntry("code", "CUENTA_NO_ENCONTRADA");
        assertThat(llamar(HttpMethod.POST, "/api/v1/cuentas/1/pagos", mozo, Map.of("metodo", "YAPE"), Map.class)
                .getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
    }

    @Test
    void paraLlevarPagado_entraALaColaDeCocina_rn03() {
        String cliente = unico("Rosa");
        ResponseEntity<Map> llevar = llamar(HttpMethod.POST, "/api/v1/pedidos/para-llevar", mozo, Map.of("cliente",
                cliente, "items", List.of(Map.of("productoId", productoId("Ceviche de pescado"), "cantidad", 1))),
                Map.class);
        long cuentaId = ((Number) llevar.getBody().get("cuentaId")).longValue();
        String cocina = tokenDe("COCINA");
        String cola = llamar(HttpMethod.GET, "/api/v1/cocina/cola?size=100", cocina, null, String.class).getBody();
        assertThat(cola).as("sin pagar no esta en la cola").doesNotContain(cliente);

        assertThat(pagar(cuentaId, Map.of("metodo", "EFECTIVO", "recibido", 20)).getStatusCode())
                .isEqualTo(HttpStatus.CREATED);

        assertThat(llamar(HttpMethod.GET, "/api/v1/cocina/cola?size=100", cocina, null, String.class).getBody())
                .contains(cliente);
        borrarCuentasDeCliente(cliente);
    }

    /** Regla 11: dos cobros simultaneos de la misma cuenta -> un 201 y un 409; un solo pago en la base. */
    @Test
    void dosCobrosALaVez_uno201_otro409_unSoloPago() throws Exception {
        ExecutorService hilos = Executors.newFixedThreadPool(2);
        try {
            for (int ronda = 0; ronda < 5; ronda++) {
                liberarMesa(MESA);
                long cuentaId = abrirMesa();
                CountDownLatch largada = new CountDownLatch(1);
                List<Future<ResponseEntity<Map>>> cobros = new ArrayList<>();
                cobros.add(hilos.submit(() -> {
                    largada.await();
                    return pagar(cuentaId, Map.of("metodo", "EFECTIVO", "recibido", 50));
                }));
                cobros.add(hilos.submit(() -> {
                    largada.await();
                    return pagar(cuentaId, Map.of("metodo", "YAPE"));
                }));
                largada.countDown();
                List<ResponseEntity<Map>> r = new ArrayList<>();
                for (Future<ResponseEntity<Map>> f : cobros) {
                    r.add(f.get(20, TimeUnit.SECONDS));
                }

                assertThat(r).extracting(ResponseEntity::getStatusCode).as("ronda %d", ronda)
                        .containsExactlyInAnyOrder(HttpStatus.CREATED, HttpStatus.CONFLICT);
                assertThat(r).filteredOn(x -> x.getStatusCode() == HttpStatus.CONFLICT).singleElement()
                        .satisfies(x -> assertThat(x.getBody().get("code"))
                                .isIn("CONFLICTO_CONCURRENTE", "CUENTA_PAGADA"));
                assertThat(pagosDe(cuentaId)).as("un solo pago").isEqualTo(1);
                assertThat(estadoDe(cuentaId)).isEqualTo("PAGADA");
            }
        } finally {
            hilos.shutdownNow();
        }
    }

    /** Auditoria (V9): quien cobro sale del JWT; un "cobradoPor" en el cuerpo se ignora. La base lo exige. */
    @Test
    void cobradoPor_esElUsuarioDelToken_nuncaElDelCuerpo() {
        long cuentaId = abrirMesa();

        ResponseEntity<Map> r = pagar(cuentaId, Map.of("metodo", "YAPE", "cobradoPor", 999999));

        assertThat(r.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        assertThat(((Number) r.getBody().get("cobradoPor")).longValue()).isEqualTo(idAdmin());
        Map<String, Object> fila = jdbc.queryForMap(
                "SELECT cobrado_por, registrado_en FROM pago WHERE cuenta_id = ?", cuentaId);
        assertThat(((Number) fila.get("cobrado_por")).longValue()).isEqualTo(idAdmin());
        assertThat(fila.get("registrado_en")).isNotNull();
        assertThatThrownBy(() -> jdbc.update("""
                INSERT INTO pago (cuenta_id, caja_id, metodo, monto, registrado_en)
                SELECT ?, id, 'YAPE', 1, now() FROM caja WHERE fecha = ?""", cuentaId, hoyEnLima()))
                .hasMessageContaining("ck_pago_cobrado_por");
    }

    /**
     * Idempotency-Key en la MISMA transaccion que el cobro: si falla guardar la respuesta, el cobro se revierte
     * (ni pago, ni cuenta pagada, ni clave) y el reintento con la misma clave cobra una sola vez.
     */
    @Test
    void fallaGuardarLaRespuesta_seRevierteElCobro_yElReintentoCobraUnaSolaVez() {
        long cuentaId = abrirMesa();
        String clave = UUID.randomUUID().toString();
        String url = "/api/v1/cuentas/" + cuentaId + "/pagos";
        Map<String, Object> cuerpo = Map.of("metodo", "EFECTIVO", "recibido", 50);
        jdbc.execute("""
                CREATE OR REPLACE FUNCTION prueba_fallar_respuesta() RETURNS trigger LANGUAGE plpgsql AS $$
                BEGIN RAISE EXCEPTION 'falla simulada al guardar la respuesta idempotente'; END $$""");
        jdbc.execute("CREATE TRIGGER prueba_fallar_respuesta BEFORE UPDATE ON solicitud_idempotente FOR EACH ROW "
                + "WHEN (NEW.clave = '" + UUID.fromString(clave) + "'::uuid) EXECUTE FUNCTION prueba_fallar_respuesta()");
        ResponseEntity<Map> fallido;
        try {
            fallido = llamar(HttpMethod.POST, url, admin, cuerpo, Map.class, clave);
        } finally {
            jdbc.execute("DROP TRIGGER IF EXISTS prueba_fallar_respuesta ON solicitud_idempotente");
            jdbc.execute("DROP FUNCTION IF EXISTS prueba_fallar_respuesta()");
        }

        assertThat(fallido.getStatusCode()).as("nunca el 201 que no se confirmo")
                .isEqualTo(HttpStatus.INTERNAL_SERVER_ERROR);
        assertThat(fallido.getBody()).containsEntry("code", "ERROR_INTERNO");
        assertThat(pagosDe(cuentaId)).as("cobro revertido").isZero();
        assertThat(estadoDe(cuentaId)).isEqualTo("ABIERTA");
        assertThat(jdbc.queryForObject("SELECT count(*) FROM solicitud_idempotente WHERE clave = ?::uuid",
                Integer.class, clave)).as("ni la clave").isZero();

        ResponseEntity<Map> reintento = llamar(HttpMethod.POST, url, admin, cuerpo, Map.class, clave);
        ResponseEntity<Map> otraVez = llamar(HttpMethod.POST, url, admin, cuerpo, Map.class, clave);

        assertThat(reintento.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        assertThat(reintento.getHeaders().getFirst("Idempotency-Replayed")).isNull();
        assertThat(otraVez.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        assertThat(otraVez.getHeaders().getFirst("Idempotency-Replayed")).isEqualTo("true");
        assertThat(otraVez.getBody()).isEqualTo(reintento.getBody());
        assertThat(pagosDe(cuentaId)).as("cobra una sola vez").isEqualTo(1);
        assertThat(estadoDe(cuentaId)).isEqualTo("PAGADA");
    }

    /** Issue #14 en el cobro: el reintento con la misma Idempotency-Key no cobra dos veces. */
    @Test
    void reintentoConLaMismaClave_unSoloPago() {
        long cuentaId = abrirMesa();
        String clave = UUID.randomUUID().toString();
        Map<String, Object> cuerpo = Map.of("metodo", "EFECTIVO", "recibido", 50);

        ResponseEntity<Map> primero = llamar(HttpMethod.POST, "/api/v1/cuentas/" + cuentaId + "/pagos", admin,
                cuerpo, Map.class, clave);
        ResponseEntity<Map> reintento = llamar(HttpMethod.POST, "/api/v1/cuentas/" + cuentaId + "/pagos", admin,
                cuerpo, Map.class, clave);

        assertThat(primero.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        assertThat(reintento.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        assertThat(reintento.getBody()).isEqualTo(primero.getBody());
        assertThat(pagosDe(cuentaId)).isEqualTo(1);
    }
}
