package pe.cevicherialourdes.pedidos;

import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;

import pe.cevicherialourdes.support.IntegracionBase;

/** HU-13 / RN-05 contra PostgreSQL real. */
@SuppressWarnings({"rawtypes", "unchecked"})
class TaperIT extends IntegracionBase {

    private static final int MESA = 9;
    private String mozo;

    @BeforeEach
    void preparar() {
        liberarMesa(MESA);
        mozo = tokenDe("MOZO");
    }

    @AfterEach
    void limpiar() {
        liberarMesa(MESA);
    }

    private long abrirMesa() {
        ResponseEntity<Map> r = llamar(HttpMethod.POST, "/api/v1/pedidos/mesa", mozo, Map.of("mesa", MESA, "items",
                List.of(Map.of("productoId", productoId("Ceviche de pescado"), "cantidad", 2))), Map.class);
        assertThat(r.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        return ((Number) r.getBody().get("cuentaId")).longValue();
    }

    private ResponseEntity<Map> taper(long cuentaId, int cantidad) {
        return llamar(HttpMethod.POST, "/api/v1/cuentas/" + cuentaId + "/taper", mozo, Map.of("cantidad", cantidad),
                Map.class);
    }

    private BigDecimal total(long cuentaId) {
        return jdbc.queryForObject("SELECT total FROM cuenta WHERE id = ?", BigDecimal.class, cuentaId);
    }

    @Test
    void mesa_sumaSolAPorTaper_pedidoEntregado_yNoVaACocina_rn05_rn06() {
        long cuentaId = abrirMesa();

        ResponseEntity<Map> r = taper(cuentaId, 2);

        assertThat(r.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        assertThat(new BigDecimal(r.getBody().get("totalCuenta").toString())).isEqualByComparingTo("32.00");
        assertThat(total(cuentaId)).isEqualByComparingTo("32.00");
        Map<String, Object> pedido = (Map<String, Object>) r.getBody().get("pedido");
        assertThat(pedido).containsEntry("estado", "ENTREGADO");
        long pedidoId = ((Number) pedido.get("id")).longValue();
        assertThat(jdbc.queryForObject("SELECT precio_unitario FROM detalle_pedido WHERE pedido_id = ?",
                BigDecimal.class, pedidoId)).as("RN-02: congelado").isEqualByComparingTo("1.00");
        ResponseEntity<Map> cola = llamar(HttpMethod.GET, "/api/v1/cocina/cola?size=100", tokenDe("COCINA"), null,
                Map.class);
        assertThat((List<Map<String, Object>>) cola.getBody().get("contenido"))
                .noneMatch(c -> ((Number) c.get("pedidoId")).longValue() == pedidoId);
    }

    @Test
    void paraLlevar_422_taperSoloEnMesa_yNoCambiaElTotal_rn05() {
        String cliente = unico("Rosa");
        ResponseEntity<Map> llevar = llamar(HttpMethod.POST, "/api/v1/pedidos/para-llevar", mozo, Map.of(
                "cliente", cliente, "items", List.of(Map.of("productoId", productoId("Ceviche de pescado"),
                        "cantidad", 1))), Map.class);
        long cuentaId = ((Number) llevar.getBody().get("cuentaId")).longValue();

        ResponseEntity<Map> r = taper(cuentaId, 1);

        assertThat(r.getStatusCode()).isEqualTo(HttpStatus.UNPROCESSABLE_ENTITY);
        assertThat(r.getBody()).containsEntry("code", "TAPER_SOLO_EN_MESA");
        assertThat(total(cuentaId)).isEqualByComparingTo("15.00");
        borrarCuentasDeCliente(cliente);
    }

    @Test
    void cuentaPagada_409_e_inexistente_404() {
        long cuentaId = abrirMesa();
        jdbc.update("UPDATE cuenta SET estado = 'PAGADA', pagada_en = now() WHERE id = ?", cuentaId);

        assertThat(taper(cuentaId, 1).getBody()).containsEntry("code", "CUENTA_PAGADA");
        assertThat(taper(987654321L, 1).getBody()).containsEntry("code", "CUENTA_NO_ENCONTRADA");
    }

    /** Doble toque con la misma Idempotency-Key: un solo taper. */
    @Test
    void mismaIdempotencyKey_unSoloTaper() {
        long cuentaId = abrirMesa();
        String clave = UUID.randomUUID().toString();

        ResponseEntity<Map> primero = llamar(HttpMethod.POST, "/api/v1/cuentas/" + cuentaId + "/taper", mozo,
                Map.of("cantidad", 1), Map.class, clave);
        ResponseEntity<Map> reintento = llamar(HttpMethod.POST, "/api/v1/cuentas/" + cuentaId + "/taper", mozo,
                Map.of("cantidad", 1), Map.class, clave);

        assertThat(primero.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        assertThat(reintento.getHeaders().getFirst("Idempotency-Replayed")).isEqualTo("true");
        assertThat(total(cuentaId)).isEqualByComparingTo("31.00");
    }

    @Test
    void cocina403_yCantidadInvalida400() {
        long cuentaId = abrirMesa();

        assertThat(llamar(HttpMethod.POST, "/api/v1/cuentas/" + cuentaId + "/taper", tokenDe("COCINA"),
                Map.of("cantidad", 1), Map.class).getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
        assertThat(taper(cuentaId, 0).getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(total(cuentaId)).isEqualByComparingTo("30.00");
    }
}
