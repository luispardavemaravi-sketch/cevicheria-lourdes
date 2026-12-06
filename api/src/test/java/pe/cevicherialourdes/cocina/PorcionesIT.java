package pe.cevicherialourdes.cocina;

import static org.assertj.core.api.Assertions.assertThat;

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
 * HU-17 contra PostgreSQL real. La base es compartida con otras IT, asi que se comparan diferencias (antes/despues)
 * del plato "Ceviche de pescado". Usa la mesa 9.
 */
@SuppressWarnings({"rawtypes", "unchecked"})
class PorcionesIT extends IntegracionBase {

    private static final int MESA = 9;
    private String mozo;
    private String cocina;
    private String cliente;

    @BeforeEach
    void preparar() {
        liberarMesa(MESA);
        mozo = tokenDe("MOZO");
        cocina = tokenDe("COCINA");
        cliente = unico("Rosa");
    }

    @AfterEach
    void limpiar() {
        liberarMesa(MESA);
        borrarCuentasDeCliente(cliente);
    }

    private record Conteo(long vendidas, long preparadas, long pendientes, long totalVendidas,
                          long totalPendientes) {

        Conteo menos(Conteo antes) {
            return new Conteo(vendidas - antes.vendidas, preparadas - antes.preparadas, pendientes - antes.pendientes,
                    totalVendidas - antes.totalVendidas, totalPendientes - antes.totalPendientes);
        }
    }

    private Conteo ceviche() {
        ResponseEntity<Map> r = llamar(HttpMethod.GET, "/api/v1/cocina/porciones?size=100", cocina, null, Map.class);
        assertThat(r.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(r.getBody()).containsEntry("fecha", hoyEnLima().toString());
        long id = productoId("Ceviche de pescado");
        Map<String, Object> plato = ((List<Map<String, Object>>) ((Map<String, Object>) r.getBody().get("platos"))
                .get("contenido")).stream().filter(p -> ((Number) p.get("productoId")).longValue() == id)
                .findFirst().orElse(Map.of("vendidas", 0, "preparadas", 0, "pendientes", 0));
        return new Conteo(n(plato, "vendidas"), n(plato, "preparadas"), n(plato, "pendientes"),
                n(r.getBody(), "totalVendidas"), n(r.getBody(), "totalPendientes"));
    }

    private static long n(Map<String, Object> m, String clave) {
        return ((Number) m.get(clave)).longValue();
    }

    private Map<String, Object> item(String producto, int cantidad) {
        return Map.of("productoId", productoId(producto), "cantidad", cantidad);
    }

    private Map<String, Object> incaKola() {
        return Map.of("productoId", productoId("Inca Kola"), "presentacionId", presentacionId("Inca Kola", "Personal"),
                "cantidad", 3);
    }

    private ResponseEntity<Map> pedirMesa(List<Map<String, Object>> items) {
        ResponseEntity<Map> r = llamar(HttpMethod.POST, "/api/v1/pedidos/mesa", mozo, Map.of("mesa", MESA, "items",
                items), Map.class);
        assertThat(r.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        return r;
    }

    private static long pedidoId(ResponseEntity<Map> r) {
        return ((Number) ((Map<String, Object>) r.getBody().get("pedido")).get("id")).longValue();
    }

    private static long cuentaId(ResponseEntity<Map> r) {
        return ((Number) r.getBody().get("cuentaId")).longValue();
    }

    @Test
    void mesa_cuentaAlPedirse_yListoPasaDePendienteAPreparada_rn06() {
        Conteo antes = ceviche();

        long pedido = pedidoId(pedirMesa(List.of(item("Ceviche de pescado", 2), incaKola())));
        Conteo pedido1 = ceviche().menos(antes);

        assertThat(pedido1).as("RN-06: la Inca Kola no cuenta").isEqualTo(new Conteo(2, 0, 2, 2, 2));

        assertThat(llamar(HttpMethod.PATCH, "/api/v1/pedidos/" + pedido + "/estado", cocina,
                Map.of("accion", "MARCAR_LISTO"), Map.class).getStatusCode()).isEqualTo(HttpStatus.OK);

        assertThat(ceviche().menos(antes)).isEqualTo(new Conteo(2, 2, 0, 2, 0));
    }

    @Test
    void paraLlevar_cuentaRecienAlPagarse_rn03() {
        Conteo antes = ceviche();
        ResponseEntity<Map> llevar = llamar(HttpMethod.POST, "/api/v1/pedidos/para-llevar", mozo, Map.of(
                "cliente", cliente, "items", List.of(item("Ceviche de pescado", 1))), Map.class);
        long cuenta = cuentaId(llevar);

        assertThat(ceviche().menos(antes)).as("sin pagar no esta en cocina").isEqualTo(new Conteo(0, 0, 0, 0, 0));

        jdbc.update("UPDATE cuenta SET estado = 'PAGADA', pagada_en = now() WHERE id = ?", cuenta);

        assertThat(ceviche().menos(antes)).isEqualTo(new Conteo(1, 0, 1, 1, 1));
    }

    @Test
    void cuentaAnulada_noCuenta_rn20() {
        Conteo antes = ceviche();
        long cuenta = cuentaId(pedirMesa(List.of(item("Ceviche de pescado", 2))));

        assertThat(llamar(HttpMethod.POST, "/api/v1/cuentas/" + cuenta + "/anulacion", tokenAdmin(),
                Map.of("motivo", "Se fueron sin pedir"), Map.class).getStatusCode()).isEqualTo(HttpStatus.OK);

        assertThat(ceviche().menos(antes)).isEqualTo(new Conteo(0, 0, 0, 0, 0));
    }

    @Test
    void pedidoDeAyer_noCuentaHoy_rn14() {
        Conteo antes = ceviche();
        long pedido = pedidoId(pedirMesa(List.of(item("Ceviche de pescado", 4))));

        jdbc.update("UPDATE pedido SET creado_en = now() - interval '2 days' WHERE id = ?", pedido);

        assertThat(ceviche().menos(antes)).isEqualTo(new Conteo(0, 0, 0, 0, 0));
    }

    @Test
    void mozo403_admin200_rn16() {
        assertThat(llamar(HttpMethod.GET, "/api/v1/cocina/porciones", mozo, null, Map.class).getStatusCode())
                .isEqualTo(HttpStatus.FORBIDDEN);
        assertThat(llamar(HttpMethod.GET, "/api/v1/cocina/porciones", tokenAdmin(), null, Map.class).getStatusCode())
                .isEqualTo(HttpStatus.OK);
        assertThat(llamar(HttpMethod.GET, "/api/v1/cocina/cola", tokenAdmin(), null, Map.class).getStatusCode())
                .isEqualTo(HttpStatus.OK);
    }
}
