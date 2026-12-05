package pe.cevicherialourdes.pedidos;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.orm.ObjectOptimisticLockingFailureException;

import pe.cevicherialourdes.pedidos.domain.model.Cuenta;
import pe.cevicherialourdes.pedidos.domain.port.out.CuentaRepositorio;
import pe.cevicherialourdes.support.IntegracionBase;

/** HU-10 contra PostgreSQL real: nuevo pedido en la misma cuenta, RN-18 y bloqueo optimista (regla 11). */
@SuppressWarnings({"rawtypes", "unchecked"})
class AgregarPedidoACuentaIT extends IntegracionBase {

    @Autowired CuentaRepositorio cuentas;

    private Map<String, Object> ceviche(int cantidad) {
        return Map.of("productoId", productoId("Ceviche de pescado"), "cantidad", cantidad);
    }

    private long abrirMesa(String token, int mesa) {
        ResponseEntity<Map> r = llamar(HttpMethod.POST, "/api/v1/pedidos/mesa", token,
                Map.of("mesa", mesa, "items", List.of(ceviche(2))), Map.class);
        assertThat(r.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        return ((Number) r.getBody().get("cuentaId")).longValue();
    }

    private ResponseEntity<Map> agregar(String token, long cuentaId, List<Map<String, Object>> items) {
        return llamar(HttpMethod.POST, "/api/v1/cuentas/" + cuentaId + "/pedidos", token, Map.of("items", items),
                Map.class);
    }

    @Test
    void segundoPedido_vaALaMismaCuenta_yAcumulaElTotal_hu10() {
        liberarMesa(10);
        String token = tokenDe("MOZO");
        long cuentaId = abrirMesa(token, 10);

        ResponseEntity<Map> r = agregar(token, cuentaId, List.of(ceviche(1),
                Map.of("productoId", productoId("Inca Kola"), "presentacionId", presentacionId("Inca Kola", "Personal"),
                        "cantidad", 1)));

        assertThat(r.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        assertThat(((Number) r.getBody().get("cuentaId")).longValue()).isEqualTo(cuentaId);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM cuenta WHERE mesa_numero = 10", Integer.class))
                .isEqualTo(1);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM pedido WHERE cuenta_id = ?", Integer.class, cuentaId))
                .isEqualTo(2);
        assertThat(jdbc.queryForObject("SELECT total FROM cuenta WHERE id = ?", BigDecimal.class, cuentaId))
                .isEqualByComparingTo("47.00");
        assertThat(jdbc.queryForObject("SELECT version FROM cuenta WHERE id = ?", Long.class, cuentaId))
                .as("cada pedido sube la version").isGreaterThanOrEqualTo(2L);
        liberarMesa(10);
    }

    @Test
    void cuentaParaLlevar_422_yNoCambiaNada_rn18() {
        String cliente = unico("Rosa");
        String token = tokenDe("MOZO");
        ResponseEntity<Map> llevar = llamar(HttpMethod.POST, "/api/v1/pedidos/para-llevar", token,
                Map.of("cliente", cliente, "items", List.of(ceviche(1))), Map.class);
        long cuentaId = ((Number) llevar.getBody().get("cuentaId")).longValue();

        ResponseEntity<Map> r = agregar(token, cuentaId, List.of(ceviche(1)));

        assertThat(r.getStatusCode()).isEqualTo(HttpStatus.UNPROCESSABLE_ENTITY);
        assertThat(r.getBody()).containsEntry("code", "CUENTA_NO_ES_DE_MESA");
        assertThat(jdbc.queryForObject("SELECT total FROM cuenta WHERE id = ?", BigDecimal.class, cuentaId))
                .isEqualByComparingTo("15.00");
        borrarCuentasDeCliente(cliente);
    }

    @Test
    void cuentaInexistente_404() {
        ResponseEntity<Map> r = agregar(tokenDe("MOZO"), 987654321L, List.of(ceviche(1)));

        assertThat(r.getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);
        assertThat(r.getBody()).containsEntry("code", "CUENTA_NO_ENCONTRADA");
    }

    @Test
    void cuentaPagada_409_rn09() {
        liberarMesa(11);
        String token = tokenDe("MOZO");
        long cuentaId = abrirMesa(token, 11);
        jdbc.update("UPDATE cuenta SET estado = 'PAGADA', pagada_en = now() WHERE id = ?", cuentaId);

        ResponseEntity<Map> r = agregar(token, cuentaId, List.of(ceviche(1)));

        assertThat(r.getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
        assertThat(r.getBody()).containsEntry("code", "CUENTA_PAGADA");
        liberarMesa(11);
    }

    @Test
    void cocinaNoAgregaPedidos_403() {
        assertThat(agregar(tokenDe("COCINA"), 1L, List.of(ceviche(1))).getStatusCode())
                .isEqualTo(HttpStatus.FORBIDDEN);
    }

    /** Regla 11: si la cuenta cambio desde que se leyo (otro pedido, un cobro), guardar la copia vieja falla. */
    @Test
    void guardarUnaCuentaDesactualizada_fallaPorBloqueoOptimista() {
        liberarMesa(12);
        long cuentaId = abrirMesa(tokenDe("MOZO"), 12);
        Cuenta leida = cuentas.buscarPorId(cuentaId).orElseThrow();
        jdbc.update("UPDATE cuenta SET version = version + 1 WHERE id = ?", cuentaId);

        assertThatThrownBy(() -> cuentas.guardar(leida)).isInstanceOf(ObjectOptimisticLockingFailureException.class);
        liberarMesa(12);
    }
}
