package pe.cevicherialourdes.caja;

import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;

import pe.cevicherialourdes.support.IntegracionBase;

/** HU-20: pago mixto EFECTIVO + YAPE contra PostgreSQL real (V15), arqueo, reportes y concurrencia. */
@SuppressWarnings({"rawtypes", "unchecked"})
class PagoMixtoIT extends IntegracionBase {

    private String admin;
    private String mozo;

    @BeforeEach
    void prepararCaja() {
        admin = tokenAdmin();
        mozo = tokenDe("MOZO");
        asegurarCajaAbierta();
    }

    private void asegurarCajaAbierta() {
        ResponseEntity<Map> actual = llamar(HttpMethod.GET, "/api/v1/cajas/actual", admin, null, Map.class);
        if (actual.getStatusCode() != HttpStatus.OK) {
            jdbc.update("DELETE FROM pago WHERE caja_id IN (SELECT id FROM caja WHERE fecha = ?)", hoyEnLima());
            jdbc.update("DELETE FROM caja WHERE fecha = ?", hoyEnLima());
            ResponseEntity<Map> abierta = llamar(HttpMethod.POST, "/api/v1/cajas/apertura", admin,
                    Map.of("montoInicial", new BigDecimal("50.00")), Map.class);
            assertThat(abierta.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        }
    }

    private long crearPlato(BigDecimal precio) {
        ResponseEntity<Map> r = llamar(HttpMethod.POST, "/api/v1/productos", admin,
                Map.of("nombre", unico("Mixto Plato"), "categoria", "PLATO", "precio", precio), Map.class);
        assertThat(r.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        return ((Number) r.getBody().get("id")).longValue();
    }

    @Test
    void cobroMixtoMesaYParaLlevar_noDuplicaReportesNiArqueo_yRepiteIdempotencyKey() {
        liberarMesa(10);
        long platoId = crearPlato(new BigDecimal("45.00"));
        String hoy = hoyEnLima().toString();
        String mes = hoy.substring(0, 7);

        // 1. Medir estado base de caja actual, ventas-dia y ganancia-mes
        Map<String, Object> cajaAntes = llamar(HttpMethod.GET, "/api/v1/cajas/actual", admin, null, Map.class).getBody();
        Map<String, Object> ventasAntes = llamar(HttpMethod.GET, "/api/v1/reportes/ventas-dia?fecha=" + hoy, admin,
                null, Map.class).getBody();
        Map<String, Object> gananciaAntes = llamar(HttpMethod.GET, "/api/v1/reportes/ganancia-mes?mes=" + mes, admin,
                null, Map.class).getBody();

        BigDecimal efEsperadoAntes = new BigDecimal(cajaAntes.get("efectivoEsperado").toString());
        BigDecimal yapeAntes = new BigDecimal(((Map<String, Object>) cajaAntes.get("ventasPorMetodo")).get("YAPE").toString());
        BigDecimal ventasDiaAntes = new BigDecimal(ventasAntes.get("total").toString());
        long cuentasMesaAntes = ((Number) ((Map<String, Object>) ventasAntes.get("cuentas")).get("mesa")).longValue();
        BigDecimal ventasMesAntes = new BigDecimal(gananciaAntes.get("ventas").toString());

        // 2. Abrir mesa 10 (S/ 45.00) y cobrar MIXTO (S/ 20 efectivo con S/ 50 recibido -> vuelto 30 + S/ 25 Yape)
        ResponseEntity<Map> pedidoMesa = llamar(HttpMethod.POST, "/api/v1/pedidos/mesa", mozo,
                Map.of("mesa", 10, "items", List.of(Map.of("productoId", platoId, "cantidad", 1))), Map.class);
        assertThat(pedidoMesa.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        long cuentaMesaId = ((Number) pedidoMesa.getBody().get("cuentaId")).longValue();

        String idem = UUID.randomUUID().toString();
        Map<String, Object> cuerpoMixto = Map.of(
                "metodo", "MIXTO",
                "montoEfectivo", new BigDecimal("20.00"),
                "recibido", new BigDecimal("50.00"),
                "montoYape", new BigDecimal("25.00"),
                "nroOperacion", "555444");
        ResponseEntity<Map> cobro = llamar(HttpMethod.POST, "/api/v1/cuentas/" + cuentaMesaId + "/pagos", admin,
                cuerpoMixto, Map.class, idem);
        assertThat(cobro.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        assertThat(cobro.getBody())
                .containsEntry("estadoCuenta", "PAGADA")
                .containsEntry("metodo", "MIXTO");
        assertThat(new BigDecimal(cobro.getBody().get("vuelto").toString())).isEqualByComparingTo("30.00");
        assertThat((List<?>) cobro.getBody().get("pagos")).hasSize(2);

        // Reintento con misma Idempotency-Key devuelve la misma respuesta sin duplicar pagos
        ResponseEntity<Map> reintento = llamar(HttpMethod.POST, "/api/v1/cuentas/" + cuentaMesaId + "/pagos", admin,
                cuerpoMixto, Map.class, idem);
        assertThat(reintento.getHeaders().getFirst("Idempotency-Replayed")).isEqualTo("true");
        assertThat(jdbc.queryForObject("SELECT count(*) FROM pago WHERE cuenta_id = ?", Integer.class, cuentaMesaId))
                .isEqualTo(2);

        // 3. Verificar arqueo en GET /cajas/actual: +20 efectivoEsperado, +25 YAPE
        Map<String, Object> cajaDespues = llamar(HttpMethod.GET, "/api/v1/cajas/actual", admin, null, Map.class).getBody();
        assertThat(new BigDecimal(cajaDespues.get("efectivoEsperado").toString()).subtract(efEsperadoAntes))
                .isEqualByComparingTo("20.00");
        assertThat(new BigDecimal(((Map<String, Object>) cajaDespues.get("ventasPorMetodo")).get("YAPE").toString())
                .subtract(yapeAntes)).isEqualByComparingTo("25.00");

        // 4. Verificar reportes: ventas-dia (+45 exacto, +1 cuenta mesa) y ganancia-mes (+45 exacto, NO 90)
        Map<String, Object> ventasDespues = llamar(HttpMethod.GET, "/api/v1/reportes/ventas-dia?fecha=" + hoy, admin,
                null, Map.class).getBody();
        assertThat(new BigDecimal(ventasDespues.get("total").toString()).subtract(ventasDiaAntes))
                .isEqualByComparingTo("45.00");
        assertThat(((Number) ((Map<String, Object>) ventasDespues.get("cuentas")).get("mesa")).longValue())
                .isEqualTo(cuentasMesaAntes + 1);

        Map<String, Object> gananciaDespues = llamar(HttpMethod.GET, "/api/v1/reportes/ganancia-mes?mes=" + mes, admin,
                null, Map.class).getBody();
        assertThat(new BigDecimal(gananciaDespues.get("ventas").toString()).subtract(ventasMesAntes))
                .isEqualByComparingTo("45.00");

        // 5. Cobro MIXTO en PARA_LLEVAR -> entra a cola de cocina (RN-03)
        ResponseEntity<Map> paraLlevar = llamar(HttpMethod.POST, "/api/v1/pedidos/para-llevar", mozo,
                Map.of("cliente", "MixtoCliente", "items", List.of(Map.of("productoId", platoId, "cantidad", 1))),
                Map.class);
        assertThat(paraLlevar.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        long cuentaPL = ((Number) paraLlevar.getBody().get("cuentaId")).longValue();
        long pedidoPL = ((Number) ((Map<String, Object>) paraLlevar.getBody().get("pedido")).get("id")).longValue();

        ResponseEntity<Map> cobroPL = llamar(HttpMethod.POST, "/api/v1/cuentas/" + cuentaPL + "/pagos", admin,
                Map.of("metodo", "MIXTO", "montoEfectivo", new BigDecimal("15.00"), "recibido",
                        new BigDecimal("20.00"), "montoYape", new BigDecimal("30.00")), Map.class);
        assertThat(cobroPL.getStatusCode()).isEqualTo(HttpStatus.CREATED);

        ResponseEntity<Map> cola = llamar(HttpMethod.GET, "/api/v1/cocina/cola?size=100", tokenDe("COCINA"), null,
                Map.class);
        var itemsCola = (List<Map<String, Object>>) cola.getBody().get("contenido");
        assertThat(itemsCola).anyMatch(c -> ((Number) c.get("pedidoId")).longValue() == pedidoPL);
    }

    @Test
    void cobroMixtoConcurrente_uno201YOtro409() throws Exception {
        liberarMesa(9);
        long platoId = crearPlato(new BigDecimal("30.00"));
        ResponseEntity<Map> pedido = llamar(HttpMethod.POST, "/api/v1/pedidos/mesa", mozo,
                Map.of("mesa", 9, "items", List.of(Map.of("productoId", platoId, "cantidad", 1))), Map.class);
        long cuentaId = ((Number) pedido.getBody().get("cuentaId")).longValue();

        Map<String, Object> cuerpo = Map.of("metodo", "MIXTO", "montoEfectivo", new BigDecimal("10.00"),
                "recibido", new BigDecimal("10.00"), "montoYape", new BigDecimal("20.00"));

        try (var pool = Executors.newFixedThreadPool(2)) {
            CountDownLatch inicio = new CountDownLatch(1);
            Future<ResponseEntity<Map>> f1 = pool.submit(() -> {
                inicio.await();
                return llamar(HttpMethod.POST, "/api/v1/cuentas/" + cuentaId + "/pagos", admin, cuerpo, Map.class);
            });
            Future<ResponseEntity<Map>> f2 = pool.submit(() -> {
                inicio.await();
                return llamar(HttpMethod.POST, "/api/v1/cuentas/" + cuentaId + "/pagos", admin, cuerpo, Map.class);
            });
            inicio.countDown();

            List<HttpStatus> estados = List.of(
                    HttpStatus.valueOf(f1.get().getStatusCode().value()),
                    HttpStatus.valueOf(f2.get().getStatusCode().value()));
            assertThat(estados).containsExactlyInAnyOrder(HttpStatus.CREATED, HttpStatus.CONFLICT);
            assertThat(jdbc.queryForObject("SELECT count(*) FROM pago WHERE cuenta_id = ?", Integer.class, cuentaId))
                    .isEqualTo(2);
        }
    }
}
