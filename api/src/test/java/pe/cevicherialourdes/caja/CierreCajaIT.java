package pe.cevicherialourdes.caja;

import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigDecimal;
import java.util.HashMap;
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

/** HU-21 contra PostgreSQL real: arqueo, RN-11 y la carrera cobro/cierre. */
@SuppressWarnings({"rawtypes", "unchecked"})
class CierreCajaIT extends IntegracionBase {

    private static final int MESA = 7;
    private static final int OTRA_MESA = 8;
    private String admin;
    private String mozo;

    @BeforeEach
    void preparar() {
        liberarMesa(MESA);
        liberarMesa(OTRA_MESA);
        borrarCuentasAbiertasDeOtrasPruebas();
        borrarCajaDeHoy();
        admin = tokenAdmin();
        mozo = tokenDe("MOZO");
    }

    @AfterEach
    void limpiar() {
        liberarMesa(MESA);
        liberarMesa(OTRA_MESA);
        borrarCajaDeHoy();
    }

    /** RN-11 mira todas las cuentas abiertas; la base es compartida con las demas IT. */
    private void borrarCuentasAbiertasDeOtrasPruebas() {
        String abiertas = "SELECT id FROM cuenta WHERE estado = 'ABIERTA'";
        jdbc.update("DELETE FROM detalle_sin_acompanamiento WHERE detalle_id IN (SELECT d.id FROM detalle_pedido d "
                + "JOIN pedido p ON p.id = d.pedido_id WHERE p.cuenta_id IN (" + abiertas + "))");
        jdbc.update("DELETE FROM detalle_pedido WHERE pedido_id IN (SELECT id FROM pedido WHERE cuenta_id IN ("
                + abiertas + "))");
        jdbc.update("DELETE FROM pedido WHERE cuenta_id IN (" + abiertas + ")");
        jdbc.update("DELETE FROM cuenta WHERE estado = 'ABIERTA'");
    }

    private long abrirCaja(String sencillo) {
        ResponseEntity<Map> r = llamar(HttpMethod.POST, "/api/v1/cajas/apertura", admin,
                Map.of("montoInicial", new BigDecimal(sencillo)), Map.class);
        assertThat(r.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        return ((Number) r.getBody().get("id")).longValue();
    }

    /** Mesa con {@code ceviches} ceviches de S/ 15.00. */
    private long abrirMesa(int mesa, int ceviches) {
        ResponseEntity<Map> r = llamar(HttpMethod.POST, "/api/v1/pedidos/mesa", mozo, Map.of("mesa", mesa, "items",
                List.of(Map.of("productoId", productoId("Ceviche de pescado"), "cantidad", ceviches))), Map.class);
        assertThat(r.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        return ((Number) r.getBody().get("cuentaId")).longValue();
    }

    private ResponseEntity<Map> pagar(long cuentaId, Map<String, Object> cuerpo) {
        return llamar(HttpMethod.POST, "/api/v1/cuentas/" + cuentaId + "/pagos", admin, cuerpo, Map.class);
    }

    private ResponseEntity<Map> cerrar(long cajaId, Object contado, String observacion) {
        Map<String, Object> cuerpo = new HashMap<>();
        cuerpo.put("efectivoContado", contado);
        if (observacion != null) {
            cuerpo.put("observacion", observacion);
        }
        return llamar(HttpMethod.POST, "/api/v1/cajas/" + cajaId + "/cierre", admin, cuerpo, Map.class);
    }

    private String estadoCaja(long cajaId) {
        return jdbc.queryForObject("SELECT estado FROM caja WHERE id = ?", String.class, cajaId);
    }

    private static BigDecimal num(Object valor) {
        return new BigDecimal(valor.toString());
    }

    @Test
    void cuadra_ventasPorMetodo_esperadoYDiferenciaCero_conAuditoria() {
        long cajaId = abrirCaja("50.00");
        assertThat(pagar(abrirMesa(MESA, 2), Map.of("metodo", "EFECTIVO", "recibido", 50)).getStatusCode())
                .isEqualTo(HttpStatus.CREATED);
        assertThat(pagar(abrirMesa(OTRA_MESA, 1), Map.of("metodo", "YAPE")).getStatusCode())
                .isEqualTo(HttpStatus.CREATED);

        ResponseEntity<Map> r = cerrar(cajaId, new BigDecimal("80.00"), null);

        assertThat(r.getStatusCode()).isEqualTo(HttpStatus.OK);
        Map<String, Object> ventas = (Map<String, Object>) r.getBody().get("ventasPorMetodo");
        assertThat(num(ventas.get("EFECTIVO"))).as("el monto, no lo recibido").isEqualByComparingTo("30.00");
        assertThat(num(ventas.get("YAPE"))).isEqualByComparingTo("15.00");
        assertThat(num(r.getBody().get("totalVentas"))).isEqualByComparingTo("45.00");
        assertThat(num(r.getBody().get("efectivoEsperado"))).as("50 de sencillo + 30 en efectivo")
                .isEqualByComparingTo("80.00");
        assertThat(num(r.getBody().get("diferencia"))).isEqualByComparingTo("0.00");
        assertThat(((Number) r.getBody().get("cerradaPor")).longValue()).isEqualTo(idAdmin());
        Map<String, Object> fila = jdbc.queryForMap(
                "SELECT estado, efectivo_contado, diferencia, observacion, cerrada_por, cerrada_en FROM caja "
                        + "WHERE id = ?", cajaId);
        assertThat(fila.get("estado")).isEqualTo("CERRADA");
        assertThat((BigDecimal) fila.get("efectivo_contado")).isEqualByComparingTo("80.00");
        assertThat((BigDecimal) fila.get("diferencia")).isEqualByComparingTo("0.00");
        assertThat(fila.get("observacion")).isNull();
        assertThat(((Number) fila.get("cerrada_por")).longValue()).as("del JWT (V9)").isEqualTo(idAdmin());
        assertThat(fila.get("cerrada_en")).isNotNull();
    }

    @Test
    void conDiferencia_sinObservacion422_yConObservacionCierra() {
        long cajaId = abrirCaja("20.00");
        pagar(abrirMesa(MESA, 1), Map.of("metodo", "EFECTIVO", "recibido", 20));

        ResponseEntity<Map> sinNota = cerrar(cajaId, new BigDecimal("33.50"), null);
        assertThat(sinNota.getStatusCode()).isEqualTo(HttpStatus.UNPROCESSABLE_ENTITY);
        assertThat(sinNota.getBody()).containsEntry("code", "OBSERVACION_REQUERIDA");
        assertThat(estadoCaja(cajaId)).isEqualTo("ABIERTA");

        ResponseEntity<Map> conNota = cerrar(cajaId, new BigDecimal("33.50"), "Falto 1.50 de vuelto");
        assertThat(conNota.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(num(conNota.getBody().get("diferencia"))).as("33.50 - (20 + 15)").isEqualByComparingTo("-1.50");
        assertThat(jdbc.queryForObject("SELECT observacion FROM caja WHERE id = ?", String.class, cajaId))
                .isEqualTo("Falto 1.50 de vuelto");
    }

    @Test
    void conCuentasAbiertas_409_rn11() {
        long cajaId = abrirCaja("0");
        abrirMesa(MESA, 1);

        ResponseEntity<Map> r = cerrar(cajaId, 0, null);

        assertThat(r.getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
        assertThat(r.getBody()).containsEntry("code", "CUENTAS_ABIERTAS");
        assertThat(estadoCaja(cajaId)).isEqualTo("ABIERTA");
    }

    /**
     * RN-11 con la decision del usuario: el 409 lista las cuentas abiertas de CUALQUIER dia (id, tipo, mesa o
     * cliente, total, creadaEn), las mas antiguas primero. Anulada la que no se cobrara (HU-31), la caja cierra.
     */
    @Test
    void cuentasAbiertas_409ConLaLista_yAnulandolaSeCierra_hu31() {
        long cajaId = abrirCaja("0");
        long mesa = abrirMesa(MESA, 1);
        String cliente = unico("Rosa");
        ResponseEntity<Map> llevar = llamar(HttpMethod.POST, "/api/v1/pedidos/para-llevar", mozo, Map.of(
                "cliente", cliente, "items", List.of(Map.of("productoId", productoId("Ceviche de pescado"),
                        "cantidad", 2))), Map.class);
        long paraLlevar = ((Number) llevar.getBody().get("cuentaId")).longValue();
        jdbc.update("UPDATE cuenta SET abierta_en = now() - interval '2 days' WHERE id = ?", paraLlevar);

        ResponseEntity<Map> r = cerrar(cajaId, 0, null);

        assertThat(r.getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
        assertThat(((Number) r.getBody().get("totalCuentas")).longValue()).isEqualTo(2);
        List<Map<String, Object>> cuentas = (List<Map<String, Object>>) r.getBody().get("cuentas");
        assertThat(cuentas).extracting(c -> ((Number) c.get("id")).longValue()).as("la de hace 2 dias primero")
                .containsExactly(paraLlevar, mesa);
        assertThat(cuentas.get(0)).containsEntry("tipo", "PARA_LLEVAR").containsEntry("cliente", cliente)
                .containsKey("creadaEn").doesNotContainKey("mesa");
        assertThat(num(cuentas.get(0).get("total"))).isEqualByComparingTo("30.00");
        assertThat(cuentas.get(1)).containsEntry("tipo", "MESA").containsEntry("mesa", MESA);

        assertThat(llamar(HttpMethod.POST, "/api/v1/cuentas/" + paraLlevar + "/anulacion", admin,
                Map.of("motivo", "No vino a recoger"), Map.class).getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(pagar(mesa, Map.of("metodo", "YAPE")).getStatusCode()).isEqualTo(HttpStatus.CREATED);
        ResponseEntity<Map> cierre = cerrar(cajaId, 0, null);

        assertThat(cierre.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(num(cierre.getBody().get("totalVentas"))).as("la anulada no suma (RN-09)")
                .isEqualByComparingTo("15.00");
        borrarCuentasDeCliente(cliente);
    }

    @Test
    void cerrada_noSeCierraOtraVez_niSeReabre_niCobra_rn11() {
        long cajaId = abrirCaja("10.00");
        assertThat(cerrar(cajaId, 10, null).getStatusCode()).isEqualTo(HttpStatus.OK);

        ResponseEntity<Map> otraVez = cerrar(cajaId, 10, null);
        ResponseEntity<Map> reabrir = llamar(HttpMethod.POST, "/api/v1/cajas/apertura", admin,
                Map.of("montoInicial", 10), Map.class);
        ResponseEntity<Map> cobro = pagar(abrirMesa(MESA, 1), Map.of("metodo", "YAPE"));

        assertThat(otraVez.getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
        assertThat(otraVez.getBody()).containsEntry("code", "CAJA_YA_CERRADA");
        assertThat(reabrir.getBody()).containsEntry("code", "CAJA_YA_CERRADA");
        assertThat(cobro.getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
        assertThat(cobro.getBody()).containsEntry("code", "CAJA_NO_ABIERTA");
    }

    @Test
    void inexistente404_yMozo403() {
        assertThat(cerrar(987654321L, 0, null).getBody()).containsEntry("code", "CAJA_NO_ENCONTRADA");
        long cajaId = abrirCaja("0");
        ResponseEntity<Map> r = llamar(HttpMethod.POST, "/api/v1/cajas/" + cajaId + "/cierre", mozo,
                Map.of("efectivoContado", 0), Map.class);
        assertThat(r.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
        assertThat(estadoCaja(cajaId)).isEqualTo("ABIERTA");
    }

    /**
     * Cobro y cierre a la vez: nunca queda un pago fuera del arqueo ni en una caja cerrada. O el cobro termina
     * primero y entra en las ventas del cierre, o el cierre ve la cuenta abierta (409) y la caja sigue abierta.
     */
    @Test
    void cobroYCierreALaVez_ningunPagoQuedaFueraDelArqueo() throws Exception {
        ExecutorService hilos = Executors.newFixedThreadPool(2);
        try {
            for (int ronda = 0; ronda < 5; ronda++) {
                liberarMesa(MESA);
                borrarCajaDeHoy();
                long cajaId = abrirCaja("0");
                long cuentaId = abrirMesa(MESA, 1);
                CountDownLatch largada = new CountDownLatch(1);
                Future<ResponseEntity<Map>> cobro = hilos.submit(() -> {
                    largada.await();
                    return pagar(cuentaId, Map.of("metodo", "EFECTIVO", "recibido", 15));
                });
                Future<ResponseEntity<Map>> cierre = hilos.submit(() -> {
                    largada.await();
                    return cerrar(cajaId, 15, "carrera");
                });
                largada.countDown();
                ResponseEntity<Map> rCobro = cobro.get(20, TimeUnit.SECONDS);
                ResponseEntity<Map> rCierre = cierre.get(20, TimeUnit.SECONDS);

                BigDecimal pagadoEnCaja = jdbc.queryForObject(
                        "SELECT coalesce(sum(monto), 0) FROM pago WHERE caja_id = ?", BigDecimal.class, cajaId);
                if (rCierre.getStatusCode() == HttpStatus.OK) {
                    assertThat(rCobro.getStatusCode()).as("ronda %d", ronda).isEqualTo(HttpStatus.CREATED);
                    assertThat(num(rCierre.getBody().get("totalVentas"))).as("ronda %d: el pago entra al arqueo",
                            ronda).isEqualByComparingTo(pagadoEnCaja).isEqualByComparingTo("15.00");
                } else {
                    assertThat(rCierre.getBody()).as("ronda %d", ronda).containsEntry("code", "CUENTAS_ABIERTAS");
                    assertThat(estadoCaja(cajaId)).isEqualTo("ABIERTA");
                    assertThat(rCobro.getStatusCode()).isEqualTo(HttpStatus.CREATED);
                }
            }
        } finally {
            hilos.shutdownNow();
        }
    }
}
