package pe.cevicherialourdes.pedidos;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.orm.ObjectOptimisticLockingFailureException;
import org.springframework.transaction.support.TransactionTemplate;

import pe.cevicherialourdes.pedidos.domain.model.Pedido;
import pe.cevicherialourdes.pedidos.domain.port.in.AnularItemUseCase;
import pe.cevicherialourdes.pedidos.domain.port.out.PedidoRepositorio;
import pe.cevicherialourdes.support.IntegracionBase;

/** HU-12 contra PostgreSQL real. Usa la mesa 10 (la libera antes y despues). */
@SuppressWarnings({"rawtypes", "unchecked"})
class AnulacionItemIT extends IntegracionBase {

    private static final int MESA = 10;

    @Autowired AnularItemUseCase anularItem;
    @Autowired PedidoRepositorio pedidos;
    @Autowired TransactionTemplate tx;

    @BeforeEach
    @AfterEach
    void liberar() {
        liberarMesa(MESA);
    }

    private Map<String, Object> ceviche() {
        return Map.of("productoId", productoId("Ceviche de pescado"), "cantidad", 1);
    }

    private Map<String, Object> incaKola() {
        return Map.of("productoId", productoId("Inca Kola"), "presentacionId", presentacionId("Inca Kola", "Personal"),
                "cantidad", 1);
    }

    /** Abre la mesa con esos items; devuelve la respuesta del pedido. */
    private Map<String, Object> pedir(List<Map<String, Object>> items) {
        ResponseEntity<Map> r = llamar(HttpMethod.POST, "/api/v1/pedidos/mesa", tokenDe("MOZO"),
                Map.of("mesa", MESA, "items", items), Map.class);
        assertThat(r.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        return r.getBody();
    }

    private static long pedidoId(Map<String, Object> r) {
        return ((Number) ((Map<String, Object>) r.get("pedido")).get("id")).longValue();
    }

    private static long itemId(Map<String, Object> r, int i) {
        var items = (List<Map<String, Object>>) ((Map<String, Object>) r.get("pedido")).get("items");
        return ((Number) items.get(i).get("id")).longValue();
    }

    private ResponseEntity<Map> anular(String token, long pedido, long item, String motivo) {
        return llamar(HttpMethod.DELETE, "/api/v1/pedidos/" + pedido + "/items/" + item, token,
                Map.of("motivo", motivo), Map.class);
    }

    /** El token se pide antes: dentro de una transaccion de la prueba, el usuario nuevo aun no estaria confirmado. */
    private ResponseEntity<Map> marcarListo(String cocina, long pedido) {
        return llamar(HttpMethod.PATCH, "/api/v1/pedidos/" + pedido + "/estado", cocina,
                Map.of("accion", "MARCAR_LISTO"), Map.class);
    }

    private BigDecimal totalEnBase(long pedido) {
        return jdbc.queryForObject("SELECT c.total FROM cuenta c JOIN pedido p ON p.cuenta_id = c.id WHERE p.id = ?",
                BigDecimal.class, pedido);
    }

    private long version(long pedido) {
        return jdbc.queryForObject("SELECT version FROM pedido WHERE id = ?", Long.class, pedido);
    }

    private boolean anuladoEnBase(long item) {
        return jdbc.queryForObject("SELECT anulado FROM detalle_pedido WHERE id = ?", Boolean.class, item);
    }

    private List<Map<String, Object>> colaDe(long pedido) {
        ResponseEntity<Map> r = llamar(HttpMethod.GET, "/api/v1/cocina/cola?size=100", tokenDe("COCINA"), null,
                Map.class);
        return ((List<Map<String, Object>>) r.getBody().get("contenido")).stream()
                .filter(c -> ((Number) c.get("pedidoId")).longValue() == pedido).toList();
    }

    @Test
    void anular_descuentaDeLaCuenta_auditaYSubeLaVersionDelPedido_rn10() {
        Map<String, Object> r = pedir(List.of(ceviche(), ceviche()));
        long pedido = pedidoId(r);
        long item = itemId(r, 0);
        BigDecimal totalAntes = totalEnBase(pedido);
        long versionAntes = version(pedido);

        ResponseEntity<Map> resp = anular(tokenAdmin(), pedido, item, "  Cambio   de plato ");

        assertThat(resp.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(resp.getBody()).containsEntry("estadoPedido", "PENDIENTE").containsEntry("motivo", "Cambio de plato")
                .containsEntry("retiradoDeCocina", false);
        BigDecimal importe = new BigDecimal(resp.getBody().get("importeAnulado").toString());
        assertThat(totalEnBase(pedido)).isEqualByComparingTo(totalAntes.subtract(importe));
        Map<String, Object> fila = jdbc.queryForMap(
                "SELECT anulado, motivo_anulacion, anulado_por, anulado_en FROM detalle_pedido WHERE id = ?", item);
        assertThat(fila).containsEntry("anulado", true).containsEntry("motivo_anulacion", "Cambio de plato")
                .containsEntry("anulado_por", idAdmin());
        assertThat(fila.get("anulado_en")).isNotNull();
        assertThat(version(pedido)).as("OPTIMISTIC_FORCE_INCREMENT: sube aunque el pedido no cambie de estado")
                .isEqualTo(versionAntes + 1);
        assertThat((List<Map<String, Object>>) colaDe(pedido).get(0).get("items")).as("la cola ya no la muestra")
                .hasSize(1);

        ResponseEntity<Map> otraVez = anular(tokenAdmin(), pedido, item, "otra vez");
        assertThat(otraVez.getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
        assertThat(otraVez.getBody()).containsEntry("code", "ITEM_YA_ANULADO");
    }

    @Test
    void sinItemsDeCocina_saleDeLaCola_yQuedaEntregado() {
        Map<String, Object> r = pedir(List.of(ceviche(), incaKola()));
        long pedido = pedidoId(r);

        ResponseEntity<Map> resp = anular(tokenAdmin(), pedido, itemId(r, 0), "No hay pescado");

        assertThat(resp.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(resp.getBody()).containsEntry("estadoPedido", "ENTREGADO").containsEntry("retiradoDeCocina", true);
        assertThat(colaDe(pedido)).isEmpty();
        assertThat(jdbc.queryForObject("SELECT entregado_en FROM pedido WHERE id = ?", Object.class, pedido))
                .isNotNull();
    }

    @Test
    void ultimoItem_pedidoAnulado() {
        Map<String, Object> r = pedir(List.of(ceviche()));
        long pedido = pedidoId(r);

        ResponseEntity<Map> resp = anular(tokenAdmin(), pedido, itemId(r, 0), "Se arrepintio");

        assertThat(resp.getBody()).containsEntry("estadoPedido", "ANULADO");
        assertThat(totalEnBase(pedido)).isEqualByComparingTo("0.00");
    }

    @Test
    void cuentaPagada_409_rn09() {
        Map<String, Object> r = pedir(List.of(ceviche()));
        long pedido = pedidoId(r);
        jdbc.update("UPDATE cuenta SET estado = 'PAGADA', pagada_en = now() WHERE id = ?",
                ((Number) r.get("cuentaId")).longValue());

        ResponseEntity<Map> resp = anular(tokenAdmin(), pedido, itemId(r, 0), "x");

        assertThat(resp.getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
        assertThat(resp.getBody()).containsEntry("code", "CUENTA_PAGADA");
        assertThat(anuladoEnBase(itemId(r, 0))).isFalse();
    }

    @Test
    void inexistentes_404_yMozo_403() {
        Map<String, Object> r = pedir(List.of(ceviche()));
        long pedido = pedidoId(r);

        assertThat(anular(tokenAdmin(), pedido, 999_999L, "x").getBody()).containsEntry("code", "ITEM_NO_ENCONTRADO");
        assertThat(anular(tokenAdmin(), 999_999L, itemId(r, 0), "x").getBody())
                .containsEntry("code", "PEDIDO_NO_ENCONTRADO");
        assertThat(anular(tokenDe("MOZO"), pedido, itemId(r, 0), "x").getStatusCode())
                .isEqualTo(HttpStatus.FORBIDDEN);
        assertThat(anuladoEnBase(itemId(r, 0))).isFalse();
    }

    /**
     * Carrera 1: la anulacion lee el pedido, cocina lo marca LISTO y confirma, y recien entonces la anulacion
     * confirma. El pedido no cambio de fila en la anulacion, pero OPTIMISTIC_FORCE_INCREMENT exige su version al
     * confirmar: la anulacion pierde y no deja rastro (ni linea anulada ni total descontado).
     */
    @Test
    void carrera_listoConfirmaPrimero_laAnulacionPierde() {
        Map<String, Object> r = pedir(List.of(ceviche(), ceviche()));
        long pedido = pedidoId(r);
        long item = itemId(r, 0);
        BigDecimal totalAntes = totalEnBase(pedido);
        String cocina = tokenDe("COCINA");
        long admin = idAdmin();

        assertThatThrownBy(() -> tx.executeWithoutResult(s -> {
            anularItem.anular(pedido, item, "carrera", admin);
            assertThat(marcarListo(cocina, pedido).getStatusCode()).as("cocina confirma primero").isEqualTo(HttpStatus.OK);
        })).isInstanceOf(ObjectOptimisticLockingFailureException.class);

        assertThat(jdbc.queryForObject("SELECT estado FROM pedido WHERE id = ?", String.class, pedido))
                .isEqualTo("LISTO");
        assertThat(anuladoEnBase(item)).isFalse();
        assertThat(totalEnBase(pedido)).isEqualByComparingTo(totalAntes);
    }

    /**
     * Carrera 2: cocina lee el pedido para marcarlo LISTO, la anulacion confirma primero (sube la version) y
     * recien entonces cocina guarda: su {@code UPDATE ... WHERE version = ?} ya no encuentra la fila.
     */
    @Test
    void carrera_anulacionConfirmaPrimero_listoPierde() {
        Map<String, Object> r = pedir(List.of(ceviche(), ceviche()));
        long pedido = pedidoId(r);
        long item = itemId(r, 0);
        String admin = tokenAdmin();

        tx.executeWithoutResult(s -> {
            Pedido leido = pedidos.buscarPorId(pedido).orElseThrow();
            assertThat(anular(admin, pedido, item, "carrera").getStatusCode()).as("la anulacion confirma")
                    .isEqualTo(HttpStatus.OK);
            leido.marcarListo(Instant.now());
            assertThatThrownBy(() -> pedidos.actualizarEstado(leido))
                    .isInstanceOf(ObjectOptimisticLockingFailureException.class);
            s.setRollbackOnly();
        });

        assertThat(jdbc.queryForObject("SELECT estado FROM pedido WHERE id = ?", String.class, pedido))
                .isEqualTo("PENDIENTE");
        assertThat(anuladoEnBase(item)).isTrue();
        assertThat(marcarListo(tokenDe("COCINA"), pedido).getStatusCode()).as("con la version nueva si se puede").isEqualTo(HttpStatus.OK);
    }
}
