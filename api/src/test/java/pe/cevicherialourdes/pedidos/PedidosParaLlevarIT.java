package pe.cevicherialourdes.pedidos;

import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;

import pe.cevicherialourdes.support.IntegracionBase;

/** HU-08 contra PostgreSQL real: cuenta PARA_LLEVAR pendiente de pago, RN-05 y validacion del nombre. */
@SuppressWarnings({"rawtypes", "unchecked"})
class PedidosParaLlevarIT extends IntegracionBase {

    private static final String URL = "/api/v1/pedidos/para-llevar";

    private ResponseEntity<Map> pedir(String cliente, List<Map<String, Object>> items) {
        return llamar(HttpMethod.POST, URL, tokenDe("MOZO"), Map.of("cliente", cliente, "items", items), Map.class);
    }

    private Map<String, Object> item(String producto, int cantidad) {
        return Map.of("productoId", productoId(producto), "cantidad", cantidad);
    }

    private int cuentasDe(String cliente) {
        return jdbc.queryForObject("SELECT count(*) FROM cuenta WHERE cliente_nombre = ?", Integer.class, cliente);
    }

    @Test
    void paraLlevar_abreCuentaPendienteDePago_conPedidoPendiente_hu08() {
        String cliente = unico("Rosa");

        ResponseEntity<Map> r = pedir(cliente, List.of(item("Chaufa de mariscos", 2)));

        assertThat(r.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        assertThat(r.getBody()).containsEntry("tipoCuenta", "PARA_LLEVAR").containsEntry("cliente", cliente)
                .containsEntry("estadoCuenta", "ABIERTA").doesNotContainKey("mesa");
        Map<String, Object> cuenta = jdbc.queryForMap("SELECT * FROM cuenta WHERE cliente_nombre = ?", cliente);
        assertThat(cuenta).containsEntry("tipo", "PARA_LLEVAR").containsEntry("estado", "ABIERTA");
        assertThat(cuenta.get("mesa_numero")).isNull();
        assertThat(cuenta.get("pagada_en")).isNull();
        assertThat((BigDecimal) cuenta.get("total")).isEqualByComparingTo("30.00");
        assertThat(jdbc.queryForObject("SELECT estado FROM pedido WHERE cuenta_id = ?", String.class, cuenta.get("id")))
                .isEqualTo("PENDIENTE");
        borrarCuentasDeCliente(cliente);
    }

    @Test
    void variosClientesConElMismoNombre_puedenPedirALaVez() {
        String cliente = unico("Luis");

        assertThat(pedir(cliente, List.of(item("Parihuela", 1))).getStatusCode()).isEqualTo(HttpStatus.CREATED);
        assertThat(pedir(cliente, List.of(item("Parihuela", 1))).getStatusCode()).isEqualTo(HttpStatus.CREATED);

        assertThat(cuentasDe(cliente)).isEqualTo(2);
        borrarCuentasDeCliente(cliente);
    }

    @Test
    void taperEnParaLlevar_422_yNoQuedaCuenta_rn05() {
        String cliente = unico("Ana");

        ResponseEntity<Map> r = pedir(cliente, List.of(item("Ceviche de pescado", 1), item("Táper", 1)));

        assertThat(r.getStatusCode()).isEqualTo(HttpStatus.UNPROCESSABLE_ENTITY);
        assertThat(r.getBody()).containsEntry("code", "TAPER_SOLO_EN_MESA");
        assertThat(cuentasDe(cliente)).isZero();
    }

    @Test
    void nombreDelCliente_seGuardaLimpio() {
        String base = unico("Rosa");

        assertThat(pedir("  " + base.replace(" ", "   ") + " ", List.of(item("Parihuela", 1))).getStatusCode())
                .isEqualTo(HttpStatus.CREATED);

        assertThat(cuentasDe(base)).isEqualTo(1);
        borrarCuentasDeCliente(base);
    }

    @Test
    void sinNombre_400() {
        ResponseEntity<Map> r = pedir("", List.of(item("Parihuela", 1)));

        assertThat(r.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(r.getBody()).containsEntry("code", "VALIDACION_FALLIDA");
    }
}
