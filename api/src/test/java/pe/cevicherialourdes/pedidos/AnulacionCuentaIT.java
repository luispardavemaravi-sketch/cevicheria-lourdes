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

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;

import pe.cevicherialourdes.support.IntegracionBase;

/** HU-31 / RN-20 contra PostgreSQL real. */
@SuppressWarnings({"rawtypes", "unchecked"})
class AnulacionCuentaIT extends IntegracionBase {

    private static final int MESA = 13;
    private String admin;
    private String mozo;

    @BeforeEach
    void preparar() {
        liberarMesa(MESA);
        admin = tokenAdmin();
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

    private ResponseEntity<Map> anular(long cuentaId, String token, Object motivo) {
        return llamar(HttpMethod.POST, "/api/v1/cuentas/" + cuentaId + "/anulacion", token,
                motivo == null ? Map.of() : Map.of("motivo", motivo), Map.class);
    }

    private List<Long> idsEnCola() {
        ResponseEntity<Map> cola = llamar(HttpMethod.GET, "/api/v1/cocina/cola?size=100", tokenDe("COCINA"), null,
                Map.class);
        assertThat(cola.getStatusCode()).isEqualTo(HttpStatus.OK);
        return ((List<Map<String, Object>>) cola.getBody().get("contenido")).stream()
                .map(c -> ((Number) c.get("pedidoId")).longValue()).toList();
    }

    private String estado(long cuentaId) {
        return jdbc.queryForObject("SELECT estado FROM cuenta WHERE id = ?", String.class, cuentaId);
    }

    @Test
    void mesa_quedaAnuladaConAuditoria_liberaLaMesa_ySalenDeLaColaSoloLosPendientes() {
        long cuentaId = abrirMesa();
        long preparado = jdbc.queryForObject("SELECT id FROM pedido WHERE cuenta_id = ?", Long.class, cuentaId);
        jdbc.update("UPDATE pedido SET estado = 'LISTO', listo_en = now() WHERE id = ?", preparado);
        ResponseEntity<Map> otro = llamar(HttpMethod.POST, "/api/v1/cuentas/" + cuentaId + "/pedidos", mozo,
                Map.of("items", List.of(Map.of("productoId", productoId("Ceviche de pescado"), "cantidad", 1))),
                Map.class);
        long pendiente = ((Number) ((Map) otro.getBody().get("pedido")).get("id")).longValue();
        assertThat(idsEnCola()).contains(pendiente);

        ResponseEntity<Map> r = anular(cuentaId, admin, "  Se fueron   sin pedir la cuenta ");

        assertThat(r.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(r.getBody()).containsEntry("estado", "ANULADA").containsEntry("motivo",
                "Se fueron sin pedir la cuenta").containsEntry("pedidosRetiradosDeCocina", 1);
        assertThat(((Number) r.getBody().get("anuladaPor")).longValue()).isEqualTo(idAdmin());
        Map<String, Object> fila = jdbc.queryForMap(
                "SELECT estado, anulada_por, anulada_en, motivo_anulacion, pagada_en FROM cuenta WHERE id = ?",
                cuentaId);
        assertThat(fila.get("estado")).isEqualTo("ANULADA");
        assertThat(((Number) fila.get("anulada_por")).longValue()).as("del JWT").isEqualTo(idAdmin());
        assertThat(fila.get("anulada_en")).isNotNull();
        assertThat(fila.get("pagada_en")).isNull();
        assertThat(jdbc.queryForObject("SELECT estado FROM pedido WHERE id = ?", String.class, preparado))
                .as("lo ya preparado no se revierte").isEqualTo("LISTO");
        assertThat(jdbc.queryForObject("SELECT estado FROM pedido WHERE id = ?", String.class, pendiente))
                .isEqualTo("ANULADO");
        assertThat(idsEnCola()).as("sale de la cola de cocina").doesNotContain(pendiente);
        assertThat(abrirMesa()).as("RN-13: la mesa quedo libre").isNotEqualTo(cuentaId);
    }

    @Test
    void anulada_esInmutable_noSeCobraNiAgregaNiSeAnulaOtraVez() {
        long cuentaId = abrirMesa();
        anular(cuentaId, admin, "Prueba");
        abrirCajaDeHoy();

        ResponseEntity<Map> otraVez = anular(cuentaId, admin, "Otra");
        ResponseEntity<Map> cobro = llamar(HttpMethod.POST, "/api/v1/cuentas/" + cuentaId + "/pagos", admin,
                Map.of("metodo", "YAPE"), Map.class);
        ResponseEntity<Map> pedido = llamar(HttpMethod.POST, "/api/v1/cuentas/" + cuentaId + "/pedidos", mozo,
                Map.of("items", List.of(Map.of("productoId", productoId("Ceviche de pescado"), "cantidad", 1))),
                Map.class);

        assertThat(otraVez.getBody()).containsEntry("code", "CUENTA_ANULADA");
        assertThat(cobro.getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
        assertThat(cobro.getBody()).containsEntry("code", "CUENTA_ANULADA");
        assertThat(pedido.getBody()).containsEntry("code", "CUENTA_ANULADA");
        assertThat(jdbc.queryForObject("SELECT motivo_anulacion FROM cuenta WHERE id = ?", String.class, cuentaId))
                .isEqualTo("Prueba");
    }

    @Test
    void pagada_409_rn09() {
        long cuentaId = abrirMesa();
        abrirCajaDeHoy();
        llamar(HttpMethod.POST, "/api/v1/cuentas/" + cuentaId + "/pagos", admin, Map.of("metodo", "YAPE"),
                Map.class);

        ResponseEntity<Map> r = anular(cuentaId, admin, "Tarde");

        assertThat(r.getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
        assertThat(r.getBody()).containsEntry("code", "CUENTA_PAGADA");
        assertThat(estado(cuentaId)).isEqualTo("PAGADA");
    }

    @Test
    void paraLlevar_seAnula_sinTocarMesas() {
        String cliente = unico("Rosa");
        ResponseEntity<Map> llevar = llamar(HttpMethod.POST, "/api/v1/pedidos/para-llevar", mozo, Map.of(
                "cliente", cliente, "items", List.of(Map.of("productoId", productoId("Ceviche de pescado"),
                        "cantidad", 1))), Map.class);
        long cuentaId = ((Number) llevar.getBody().get("cuentaId")).longValue();

        ResponseEntity<Map> r = anular(cuentaId, admin, "No vino a recoger");

        assertThat(r.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(r.getBody()).containsEntry("cliente", cliente).doesNotContainKey("mesa");
        assertThat(estado(cuentaId)).isEqualTo("ANULADA");
        borrarCuentasDeCliente(cliente);
    }

    @Test
    void sinMotivo400_mozo403_inexistente404() {
        long cuentaId = abrirMesa();

        assertThat(anular(cuentaId, admin, null).getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(anular(cuentaId, admin, "x".repeat(201)).getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(anular(cuentaId, mozo, "x").getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
        assertThat(anular(987654321L, admin, "x").getBody()).containsEntry("code", "CUENTA_NO_ENCONTRADA");
        assertThat(estado(cuentaId)).isEqualTo("ABIERTA");
    }

    /** V10: la base exige quien, cuando y motivo en toda cuenta ANULADA. */
    @Test
    void laBaseExigeLaAuditoriaDeLaAnulacion_v10() {
        long cuentaId = abrirMesa();

        assertThatThrownBy(() -> jdbc.update("UPDATE cuenta SET estado = 'ANULADA', anulada_en = now() WHERE id = ?",
                cuentaId)).hasMessageContaining("ck_cuenta_estado_fechas");
        assertThatThrownBy(() -> jdbc.update("""
                UPDATE cuenta SET estado = 'ANULADA', anulada_en = now(), anulada_por = ?, motivo_anulacion = '  '
                WHERE id = ?""", idAdmin(), cuentaId)).hasMessageContaining("ck_cuenta_estado_fechas");
        assertThatThrownBy(() -> jdbc.update("UPDATE cuenta SET estado = 'OTRO' WHERE id = ?", cuentaId))
                .hasMessageContaining("ck_cuenta_estado");
    }

    /** Regla 11: cobro y anulacion a la vez nunca dejan una cuenta ANULADA con pago, ni PAGADA sin pago. */
    @Test
    void cobroYAnulacionALaVez_estadoConsistente() throws Exception {
        abrirCajaDeHoy();
        ExecutorService hilos = Executors.newFixedThreadPool(2);
        try {
            for (int ronda = 0; ronda < 5; ronda++) {
                liberarMesa(MESA);
                long cuentaId = abrirMesa();
                CountDownLatch largada = new CountDownLatch(1);
                List<Future<ResponseEntity<Map>>> envios = new ArrayList<>();
                envios.add(hilos.submit(() -> {
                    largada.await();
                    return llamar(HttpMethod.POST, "/api/v1/cuentas/" + cuentaId + "/pagos", admin,
                            Map.of("metodo", "YAPE"), Map.class);
                }));
                envios.add(hilos.submit(() -> {
                    largada.await();
                    return anular(cuentaId, admin, "carrera");
                }));
                largada.countDown();
                HttpStatus cobro = (HttpStatus) envios.get(0).get(20, TimeUnit.SECONDS).getStatusCode();
                HttpStatus anulacion = (HttpStatus) envios.get(1).get(20, TimeUnit.SECONDS).getStatusCode();

                int pagos = jdbc.queryForObject("SELECT count(*) FROM pago WHERE cuenta_id = ?", Integer.class,
                        cuentaId);
                String estado = estado(cuentaId);
                assertThat(cobro == HttpStatus.CREATED ^ anulacion == HttpStatus.OK)
                        .as("ronda %d: gana uno solo (cobro %s, anulacion %s)", ronda, cobro, anulacion).isTrue();
                if (cobro == HttpStatus.CREATED) {
                    assertThat(anulacion).isEqualTo(HttpStatus.CONFLICT);
                    assertThat(estado).isEqualTo("PAGADA");
                    assertThat(pagos).isEqualTo(1);
                } else {
                    assertThat(anulacion).as("ronda %d", ronda).isEqualTo(HttpStatus.OK);
                    assertThat(cobro).isEqualTo(HttpStatus.CONFLICT);
                    assertThat(estado).isEqualTo("ANULADA");
                    assertThat(pagos).isZero();
                }
            }
        } finally {
            hilos.shutdownNow();
        }
    }
}
