package pe.cevicherialourdes.reportes;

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

/**
 * HU-24 contra PostgreSQL real. La base es compartida con otras IT: se comparan diferencias antes/despues. Usa la
 * mesa 9.
 */
@SuppressWarnings({"rawtypes", "unchecked"})
class VentasDiaIT extends IntegracionBase {

    private static final int MESA = 9;
    private String mozo;
    private String admin;
    private final List<String> clientes = new java.util.ArrayList<>();

    @BeforeEach
    void preparar() {
        liberarMesa(MESA);
        abrirCajaDeHoy();
        mozo = tokenDe("MOZO");
        admin = tokenAdmin();
    }

    @AfterEach
    void limpiar() {
        liberarMesa(MESA);
        clientes.forEach(this::borrarCuentasDeCliente);
    }

    private record Foto(BigDecimal total, BigDecimal efectivo, BigDecimal yape, long cuentasMesa, long cuentasLlevar,
                        long pedidosMesa, long pedidosLlevar, long cevicheCantidad, BigDecimal cevicheImporte) {

        Foto menos(Foto a) {
            return new Foto(total.subtract(a.total), efectivo.subtract(a.efectivo), yape.subtract(a.yape),
                    cuentasMesa - a.cuentasMesa, cuentasLlevar - a.cuentasLlevar, pedidosMesa - a.pedidosMesa,
                    pedidosLlevar - a.pedidosLlevar, cevicheCantidad - a.cevicheCantidad,
                    cevicheImporte.subtract(a.cevicheImporte));
        }
    }

    private Foto foto() {
        ResponseEntity<Map> r = llamar(HttpMethod.GET, "/api/v1/reportes/ventas-dia", admin, null, Map.class);
        assertThat(r.getStatusCode()).isEqualTo(HttpStatus.OK);
        Map<String, Object> b = r.getBody();
        assertThat(b).containsEntry("fecha", hoyEnLima().toString());
        Map<String, Object> metodo = (Map<String, Object>) b.get("porMetodo");
        Map<String, Object> cuentas = (Map<String, Object>) b.get("cuentas");
        Map<String, Object> pedidos = (Map<String, Object>) b.get("pedidos");
        long ceviche = productoId("Ceviche de pescado");
        Map<String, Object> linea = ((List<Map<String, Object>>) b.get("porProducto")).stream()
                .filter(p -> ((Number) p.get("productoId")).longValue() == ceviche).findFirst()
                .orElse(Map.of("cantidad", 0, "importe", 0));
        return new Foto(dec(b.get("total")), dec(metodo.get("EFECTIVO")), dec(metodo.get("YAPE")),
                n(cuentas.get("mesa")), n(cuentas.get("paraLlevar")), n(pedidos.get("mesa")),
                n(pedidos.get("paraLlevar")), n(linea.get("cantidad")), dec(linea.get("importe")));
    }

    private static BigDecimal dec(Object v) {
        return new BigDecimal(v.toString());
    }

    private static long n(Object v) {
        return ((Number) v).longValue();
    }

    private Map<String, Object> ceviche(int cantidad) {
        return Map.of("productoId", productoId("Ceviche de pescado"), "cantidad", cantidad);
    }

    private long paraLlevar(int ceviches) {
        String cliente = unico("Rosa");
        clientes.add(cliente);
        ResponseEntity<Map> r = llamar(HttpMethod.POST, "/api/v1/pedidos/para-llevar", mozo,
                Map.of("cliente", cliente, "items", List.of(ceviche(ceviches))), Map.class);
        assertThat(r.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        return n(r.getBody().get("cuentaId"));
    }

    private void pagar(long cuentaId, Map<String, Object> cuerpo) {
        assertThat(llamar(HttpMethod.POST, "/api/v1/cuentas/" + cuentaId + "/pagos", admin, cuerpo, Map.class)
                .getStatusCode()).isEqualTo(HttpStatus.CREATED);
    }

    @Test
    void soloPagadas_porMetodo_porProducto_yConteos_hu24() {
        Foto antes = foto();

        ResponseEntity<Map> mesa = llamar(HttpMethod.POST, "/api/v1/pedidos/mesa", mozo, Map.of("mesa", MESA,
                "items", List.of(ceviche(2))), Map.class);
        long cuentaMesa = n(mesa.getBody().get("cuentaId"));
        llamar(HttpMethod.POST, "/api/v1/cuentas/" + cuentaMesa + "/taper", mozo, Map.of("cantidad", 1), Map.class);
        pagar(cuentaMesa, Map.of("metodo", "EFECTIVO", "recibido", new BigDecimal("50")));
        pagar(paraLlevar(1), Map.of("metodo", "YAPE"));
        paraLlevar(1);                                   // ABIERTA: no suma
        long anulada = paraLlevar(4);                    // ANULADA: no suma (RN-20)
        assertThat(llamar(HttpMethod.POST, "/api/v1/cuentas/" + anulada + "/anulacion", admin,
                Map.of("motivo", "Prueba"), Map.class).getStatusCode()).isEqualTo(HttpStatus.OK);

        Foto d = foto().menos(antes);

        assertThat(d.total()).isEqualByComparingTo("46.00");      // 2 ceviches + taper + 1 ceviche
        assertThat(d.efectivo()).isEqualByComparingTo("31.00");
        assertThat(d.yape()).isEqualByComparingTo("15.00");
        assertThat(d.cuentasMesa()).isEqualTo(1);
        assertThat(d.cuentasLlevar()).isEqualTo(1);
        assertThat(d.pedidosMesa()).as("pedido de platos + pedido del taper").isEqualTo(2);
        assertThat(d.pedidosLlevar()).isEqualTo(1);
        assertThat(d.cevicheCantidad()).isEqualTo(3);
        assertThat(d.cevicheImporte()).isEqualByComparingTo("45.00");
    }

    /** RN-14: una cuenta cuenta el dia en que se pago; pagada hace dos dias ya no es de hoy. */
    @Test
    void cuentaPagadaOtroDia_noEsDeHoy_rn14() {
        long cuenta = paraLlevar(1);
        pagar(cuenta, Map.of("metodo", "YAPE"));
        Foto conElla = foto();

        jdbc.update("UPDATE cuenta SET pagada_en = pagada_en - interval '2 days' WHERE id = ?", cuenta);

        Foto d = foto().menos(conElla);
        assertThat(d.total()).isEqualByComparingTo("-15.00");
        assertThat(d.yape()).isEqualByComparingTo("-15.00");
        assertThat(d.cuentasLlevar()).isEqualTo(-1);
    }

    @Test
    void fechaFutura422_fechaSinVentasEnCero_mozo403() {
        assertThat(llamar(HttpMethod.GET, "/api/v1/reportes/ventas-dia?fecha=" + hoyEnLima().plusDays(1), admin, null,
                Map.class).getBody()).containsEntry("code", "FECHA_FUTURA");
        ResponseEntity<Map> antigua = llamar(HttpMethod.GET, "/api/v1/reportes/ventas-dia?fecha=2000-01-01", admin,
                null, Map.class);
        assertThat(antigua.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(dec(antigua.getBody().get("total"))).isZero();
        assertThat((List<?>) antigua.getBody().get("porProducto")).isEmpty();
        assertThat(llamar(HttpMethod.GET, "/api/v1/reportes/ventas-dia", mozo, null, Map.class).getStatusCode())
                .isEqualTo(HttpStatus.FORBIDDEN);
    }
}
