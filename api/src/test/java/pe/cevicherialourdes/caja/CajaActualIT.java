package pe.cevicherialourdes.caja;

import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;

import pe.cevicherialourdes.support.IntegracionBase;

/** B-03 contra PostgreSQL real: GET /api/v1/cajas/actual (200 con detalle o 404 si no hay abierta). */
@SuppressWarnings({"rawtypes", "unchecked"})
class CajaActualIT extends IntegracionBase {

    private static final int MESA_1 = 9;
    private static final int MESA_2 = 10;

    private String admin;
    private String mozo;

    @BeforeEach
    void preparar() {
        liberarMesa(MESA_1);
        liberarMesa(MESA_2);
        borrarCajaDeHoy();
        jdbc.update("DELETE FROM caja WHERE fecha = ?", hoyEnLima().minusDays(1));
        admin = tokenAdmin();
        mozo = tokenDe("MOZO");
    }

    @AfterEach
    void limpiar() {
        liberarMesa(MESA_1);
        liberarMesa(MESA_2);
        borrarCajaDeHoy();
        jdbc.update("DELETE FROM caja WHERE fecha = ?", hoyEnLima().minusDays(1));
    }

    private ResponseEntity<Map> consultarActual(String token) {
        return llamar(HttpMethod.GET, "/api/v1/cajas/actual", token, null, Map.class);
    }

    private long abrirCaja(String sencillo) {
        ResponseEntity<Map> r = llamar(HttpMethod.POST, "/api/v1/cajas/apertura", admin,
                Map.of("montoInicial", new BigDecimal(sencillo)), Map.class);
        assertThat(r.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        return ((Number) r.getBody().get("id")).longValue();
    }

    private long abrirMesa(int mesa, int ceviches) {
        ResponseEntity<Map> r = llamar(HttpMethod.POST, "/api/v1/pedidos/mesa", mozo, Map.of("mesa", mesa, "items",
                List.of(Map.of("productoId", productoId("Ceviche de pescado"), "cantidad", ceviches))), Map.class);
        assertThat(r.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        return ((Number) r.getBody().get("cuentaId")).longValue();
    }

    private static BigDecimal num(Object valor) {
        return new BigDecimal(valor.toString());
    }

    @Test
    void sinCajaHoy_404() {
        ResponseEntity<Map> r = consultarActual(admin);

        assertThat(r.getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);
        assertThat(r.getBody()).containsEntry("code", "CAJA_NO_ABIERTA");
    }

    @Test
    void cajaDeAyerAbiertaNoCuentaParaHoy_404() {
        jdbc.update("INSERT INTO caja (fecha, monto_inicial, estado, abierta_por, abierta_en) "
                        + "VALUES (?, 40.00, 'ABIERTA', ?, now() - interval '1 day')",
                hoyEnLima().minusDays(1), idAdmin());

        ResponseEntity<Map> r = consultarActual(admin);

        assertThat(r.getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);
        assertThat(r.getBody()).containsEntry("code", "CAJA_NO_ABIERTA");
    }

    @Test
    void cajaAbiertaConCobros_200_yAlCerrarla_404() {
        long cajaId = abrirCaja("50.00");

        ResponseEntity<Map> vacia = consultarActual(admin);
        assertThat(vacia.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(vacia.getBody()).containsEntry("fecha", hoyEnLima().toString()).containsEntry("estado", "ABIERTA");
        assertThat(num(vacia.getBody().get("montoInicial"))).isEqualByComparingTo("50.00");
        assertThat(num(vacia.getBody().get("totalVentas"))).isEqualByComparingTo("0.00");
        assertThat(num(vacia.getBody().get("efectivoEsperado"))).isEqualByComparingTo("50.00");

        // EFECTIVO (recibido 50 para cuenta de 30 -> suma 30 al esperado) + YAPE (15)
        assertThat(llamar(HttpMethod.POST, "/api/v1/cuentas/" + abrirMesa(MESA_1, 2) + "/pagos", admin,
                Map.of("metodo", "EFECTIVO", "recibido", 50), Map.class).getStatusCode()).isEqualTo(HttpStatus.CREATED);
        assertThat(llamar(HttpMethod.POST, "/api/v1/cuentas/" + abrirMesa(MESA_2, 1) + "/pagos", admin,
                Map.of("metodo", "YAPE"), Map.class).getStatusCode()).isEqualTo(HttpStatus.CREATED);

        ResponseEntity<Map> conVentas = consultarActual(admin);
        assertThat(conVentas.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(((Number) conVentas.getBody().get("id")).longValue()).isEqualTo(cajaId);
        assertThat(((Number) conVentas.getBody().get("abiertaPor")).longValue()).isEqualTo(idAdmin());
        assertThat(conVentas.getBody().get("abiertaEn")).isNotNull();
        Map<String, Object> ventas = (Map<String, Object>) conVentas.getBody().get("ventasPorMetodo");
        assertThat(num(ventas.get("EFECTIVO"))).isEqualByComparingTo("30.00");
        assertThat(num(ventas.get("YAPE"))).isEqualByComparingTo("15.00");
        assertThat(num(conVentas.getBody().get("totalVentas"))).isEqualByComparingTo("45.00");
        assertThat(num(conVentas.getBody().get("efectivoEsperado"))).isEqualByComparingTo("80.00");

        // Cierre de caja -> deja de existir caja abierta actual
        assertThat(llamar(HttpMethod.POST, "/api/v1/cajas/" + cajaId + "/cierre", admin,
                Map.of("efectivoContado", 80), Map.class).getStatusCode()).isEqualTo(HttpStatus.OK);
        ResponseEntity<Map> cerrada = consultarActual(admin);
        assertThat(cerrada.getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);
        assertThat(cerrada.getBody()).containsEntry("code", "CAJA_NO_ABIERTA");
    }

    @Test
    void mozoYCoina_403_ySinToken_401() {
        assertThat(consultarActual(mozo).getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
        assertThat(consultarActual(tokenDe("COCINA")).getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
        assertThat(consultarActual(null).getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
    }
}
