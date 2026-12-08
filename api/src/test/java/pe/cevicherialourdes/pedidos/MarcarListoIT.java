package pe.cevicherialourdes.pedidos;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.orm.ObjectOptimisticLockingFailureException;

import pe.cevicherialourdes.pedidos.domain.model.Pedido;
import pe.cevicherialourdes.pedidos.domain.port.out.PedidoRepositorio;
import pe.cevicherialourdes.support.IntegracionBase;

/** HU-15 contra PostgreSQL real: LISTO, deshacer en 10 s y concurrencia con @Version (V6). Usa las mesas 7 y 8. */
@SuppressWarnings({"rawtypes", "unchecked"})
class MarcarListoIT extends IntegracionBase {

    private static final Map<String, String> LISTO = Map.of("accion", "MARCAR_LISTO");
    private static final Map<String, String> DESHACER = Map.of("accion", "DESHACER_LISTO");

    @Autowired PedidoRepositorio pedidos;

    private Map<String, Object> ceviche() {
        return Map.of("productoId", productoId("Ceviche de pescado"), "cantidad", 1);
    }

    private Map<String, Object> abrirMesa(String mozo, int mesa) {
        ResponseEntity<Map> r = llamar(HttpMethod.POST, "/api/v1/pedidos/mesa", mozo,
                Map.of("mesa", mesa, "items", List.of(ceviche())), Map.class);
        assertThat(r.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        return r.getBody();
    }

    private static long pedidoId(Map<String, Object> respuesta) {
        return ((Number) ((Map<String, Object>) respuesta.get("pedido")).get("id")).longValue();
    }

    private long otroPedido(String mozo, long cuentaId) {
        ResponseEntity<Map> r = llamar(HttpMethod.POST, "/api/v1/cuentas/" + cuentaId + "/pedidos", mozo,
                Map.of("items", List.of(ceviche())), Map.class);
        assertThat(r.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        return pedidoId(r.getBody());
    }

    private ResponseEntity<Map> cambiar(String token, long pedidoId, Map<String, String> accion) {
        return llamar(HttpMethod.PATCH, "/api/v1/pedidos/" + pedidoId + "/estado", token, accion, Map.class);
    }

    private String estadoEnBase(long pedidoId) {
        return jdbc.queryForObject("SELECT estado FROM pedido WHERE id = ?", String.class, pedidoId);
    }

    /** HU-16: el mozo entrega lo que cocina marco LISTO; solo desde LISTO, y cocina no puede entregar. */
    @Test
    void entregar_soloDesdeListo_yGuardaEntregadoEn_hu16() {
        liberarMesa(7);
        String mozo = tokenDe("MOZO");
        long pedido = pedidoId(abrirMesa(mozo, 7));
        Map<String, String> entregar = Map.of("accion", "MARCAR_ENTREGADO");

        assertThat(cambiar(mozo, pedido, entregar).getBody()).containsEntry("code", "PEDIDO_NO_LISTO");
        assertThat(cambiar(tokenDe("COCINA"), pedido, LISTO).getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(cambiar(tokenDe("COCINA"), pedido, entregar).getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
        assertThat(cambiar(mozo, pedido, DESHACER).getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);

        ResponseEntity<Map> entregado = cambiar(mozo, pedido, entregar);

        assertThat(entregado.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(entregado.getBody()).containsEntry("estado", "ENTREGADO").containsKey("entregadoEn");
        assertThat(estadoEnBase(pedido)).isEqualTo("ENTREGADO");
        assertThat(jdbc.queryForObject("SELECT entregado_en FROM pedido WHERE id = ?", Object.class, pedido))
                .isNotNull();
        assertThat(cambiar(mozo, pedido, entregar).getBody()).as("ya entregado")
                .containsEntry("code", "PEDIDO_NO_LISTO");
        liberarMesa(7);
    }

    @Test
    void marcarListo_deshacerYVolverAMarcar() {
        liberarMesa(7);
        long pedido = pedidoId(abrirMesa(tokenDe("MOZO"), 7));
        String cocina = tokenDe("COCINA");

        ResponseEntity<Map> listo = cambiar(cocina, pedido, LISTO);
        assertThat(listo.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(listo.getBody()).containsEntry("estado", "LISTO").containsKeys("listoEn", "deshacerHasta");
        assertThat(jdbc.queryForObject("SELECT version FROM pedido WHERE id = ?", Long.class, pedido)).isEqualTo(1L);

        ResponseEntity<Map> deshecho = cambiar(cocina, pedido, DESHACER);
        assertThat(deshecho.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(deshecho.getBody()).containsEntry("estado", "PENDIENTE");
        assertThat(jdbc.queryForObject("SELECT listo_en FROM pedido WHERE id = ?", Object.class, pedido)).isNull();

        assertThat(cambiar(cocina, pedido, LISTO).getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(cambiar(cocina, pedido, LISTO).getBody()).containsEntry("code", "PEDIDO_NO_PENDIENTE");
        liberarMesa(7);
    }

    /** El limite lo pone la hora del backend: listo_en de hace 11 s en la base -> 409 sin importar el cliente. */
    @Test
    void deshacer_pasados10s_409() {
        liberarMesa(7);
        long pedido = pedidoId(abrirMesa(tokenDe("MOZO"), 7));
        String cocina = tokenDe("COCINA");
        assertThat(cambiar(cocina, pedido, LISTO).getStatusCode()).isEqualTo(HttpStatus.OK);
        jdbc.update("UPDATE pedido SET listo_en = now() - interval '11 seconds' WHERE id = ?", pedido);

        ResponseEntity<Map> r = cambiar(cocina, pedido, DESHACER);

        assertThat(r.getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
        assertThat(r.getBody()).containsEntry("code", "DESHACER_EXPIRADO");
        assertThat(estadoEnBase(pedido)).isEqualTo("LISTO");
        liberarMesa(7);
    }

    /**
     * Dos MARCAR_LISTO a la vez sobre el mismo pedido: uno 200, el otro 409. Se repite con 5 pedidos para que
     * varias veces lleguen realmente juntos. Segun el orden exacto, el 409 es CONFLICTO_CONCURRENTE (los dos
     * leyeron version 0 y el UPDATE ... WHERE version = 0 del segundo no toca filas) o PEDIDO_NO_PENDIENTE (el
     * segundo leyo despues del commit del primero). Nunca dos 200.
     */
    @Test
    void dosMarcarListoSimultaneos_uno200_otro409() throws Exception {
        liberarMesa(8);
        String mozo = tokenDe("MOZO");
        Map<String, Object> primero = abrirMesa(mozo, 8);
        long cuentaId = ((Number) primero.get("cuentaId")).longValue();
        List<Long> ids = new ArrayList<>(List.of(pedidoId(primero)));
        for (int i = 0; i < 4; i++) {
            ids.add(otroPedido(mozo, cuentaId));
        }
        String cocinaA = tokenDe("COCINA");
        String cocinaB = tokenDe("COCINA");

        ExecutorService hilos = Executors.newFixedThreadPool(2);
        try {
            for (long pedido : ids) {
                CountDownLatch largada = new CountDownLatch(1);
                Future<ResponseEntity<Map>> a = hilos.submit(() -> {
                    largada.await();
                    return cambiar(cocinaA, pedido, LISTO);
                });
                Future<ResponseEntity<Map>> b = hilos.submit(() -> {
                    largada.await();
                    return cambiar(cocinaB, pedido, LISTO);
                });
                largada.countDown();
                List<ResponseEntity<Map>> respuestas = List.of(a.get(20, TimeUnit.SECONDS), b.get(20, TimeUnit.SECONDS));

                assertThat(respuestas).extracting(ResponseEntity::getStatusCode).as("pedido %d", pedido)
                        .containsExactlyInAnyOrder(HttpStatus.OK, HttpStatus.CONFLICT);
                assertThat(respuestas).filteredOn(r -> r.getStatusCode() == HttpStatus.CONFLICT)
                        .singleElement().satisfies(r -> assertThat(r.getBody().get("code"))
                                .isIn("CONFLICTO_CONCURRENTE", "PEDIDO_NO_PENDIENTE"));
                assertThat(estadoEnBase(pedido)).isEqualTo("LISTO");
                assertThat(jdbc.queryForObject("SELECT version FROM pedido WHERE id = ?", Long.class, pedido))
                        .as("una sola escritura").isEqualTo(1L);
            }
        } finally {
            hilos.shutdownNow();
        }
        liberarMesa(8);
    }

    /** Barrera explicita: una copia leida antes de que otro escribiera no se puede guardar. */
    @Test
    void guardarUnaCopiaDesactualizada_fallaPorBloqueoOptimista() {
        liberarMesa(7);
        long id = pedidoId(abrirMesa(tokenDe("MOZO"), 7));
        Pedido leido = pedidos.buscarPorId(id).orElseThrow();
        jdbc.update("UPDATE pedido SET version = version + 1 WHERE id = ?", id);
        leido.marcarListo(java.time.Instant.now());

        assertThatThrownBy(() -> pedidos.actualizarEstado(leido))
                .isInstanceOf(ObjectOptimisticLockingFailureException.class);
        assertThat(estadoEnBase(id)).isEqualTo("PENDIENTE");
        liberarMesa(7);
    }

    @Test
    void buscarPorId_traeLasLineasConDescripcionYAcompanamientos() {
        liberarMesa(7);
        ResponseEntity<Map> r = llamar(HttpMethod.POST, "/api/v1/pedidos/mesa", tokenDe("MOZO"), Map.of("mesa", 7,
                "items", List.of(Map.of("productoId", productoId("Ceviche de pescado"), "cantidad", 2,
                        "nota", "sin aji", "sinAcompanamientos", List.of(acompanamientoId("Cebolla"))),
                        Map.of("productoId", productoId("Inca Kola"), "presentacionId",
                                presentacionId("Inca Kola", "Gordita"), "cantidad", 1))), Map.class);

        Pedido pedido = pedidos.buscarPorId(pedidoId(r.getBody())).orElseThrow();

        assertThat(pedido.getDetalles()).hasSize(2);
        assertThat(pedido.getDetalles().get(0).getDescripcion()).isEqualTo("Ceviche de pescado");
        assertThat(pedido.getDetalles().get(0).requiereCocina()).isTrue();
        assertThat(pedido.getDetalles().get(0).getNota()).isEqualTo("sin aji");
        assertThat(pedido.getDetalles().get(0).getSinAcompanamientos()).extracting(a -> a.nombre())
                .containsExactly("Cebolla");
        assertThat(pedido.getDetalles().get(1).getDescripcion()).isEqualTo("Inca Kola Gordita");
        assertThat(pedido.getDetalles().get(1).requiereCocina()).isFalse();
        assertThat(pedido.subtotal()).isEqualTo(pe.cevicherialourdes.shared.domain.model.Dinero.de("34.00"));
        assertThat(pedido.getVersion()).isZero();
        liberarMesa(7);
    }

    @Test
    void paraLlevarSinPagar_409_rn03() {
        String cliente = unico("Rosa");
        ResponseEntity<Map> r = llamar(HttpMethod.POST, "/api/v1/pedidos/para-llevar", tokenDe("MOZO"),
                Map.of("cliente", cliente, "items", List.of(ceviche())), Map.class);

        ResponseEntity<Map> listo = cambiar(tokenDe("COCINA"), pedidoId(r.getBody()), LISTO);

        assertThat(listo.getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
        assertThat(listo.getBody()).containsEntry("code", "PARA_LLEVAR_SIN_PAGAR");
        borrarCuentasDeCliente(cliente);
    }

    @Test
    void pedidoInexistente_404_yMozo_403() {
        assertThat(cambiar(tokenDe("COCINA"), 987654321L, LISTO).getBody()).containsEntry("code", "PEDIDO_NO_ENCONTRADO");
        assertThat(cambiar(tokenDe("MOZO"), 1L, LISTO).getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
    }
}
