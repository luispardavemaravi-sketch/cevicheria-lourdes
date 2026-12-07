package pe.cevicherialourdes.pedidos;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.math.BigDecimal;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.oauth2.jwt.JwtDecoder;

import pe.cevicherialourdes.pedidos.domain.model.Cuenta;
import pe.cevicherialourdes.pedidos.domain.model.NumeroMesa;
import pe.cevicherialourdes.pedidos.domain.port.out.CuentaRepositorio;
import pe.cevicherialourdes.shared.domain.exception.ConflictoNegocioException;
import pe.cevicherialourdes.shared.domain.model.Dinero;
import pe.cevicherialourdes.support.IntegracionBase;

/** HU-07 contra PostgreSQL real: cuenta, pedido, detalles con precio congelado, mesa ocupada y rollback. */
@SuppressWarnings({"rawtypes", "unchecked"})
class PedidosMesaIT extends IntegracionBase {

    private static final String URL = "/api/v1/pedidos/mesa";

    @Autowired CuentaRepositorio cuentas;
    @Autowired JwtDecoder jwtDecoder;

    private ResponseEntity<Map> pedir(String token, int mesa, List<Map<String, Object>> items) {
        return llamar(HttpMethod.POST, URL, token, Map.of("mesa", mesa, "items", items), Map.class);
    }

    private Map<String, Object> ceviche(int cantidad) {
        return Map.of("productoId", productoId("Ceviche de pescado"), "cantidad", cantidad);
    }

    private Map<String, Object> incaKola1L(int cantidad) {
        return Map.of("productoId", productoId("Inca Kola"), "presentacionId", presentacionId("Inca Kola", "1 L"),
                "cantidad", cantidad);
    }

    @Test
    void mesaLibre_abreLaCuenta_yGuardaPedidoConPrecioCongelado_hu07() {
        liberarMesa(1);
        String token = tokenDe("MOZO");
        long mozoId = Long.parseLong(jwtDecoder.decode(token).getSubject());

        ResponseEntity<Map> r = pedir(token, 1, List.of(ceviche(2), incaKola1L(1)));

        assertThat(r.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        long cuentaId = ((Number) r.getBody().get("cuentaId")).longValue();
        Map<String, Object> cuenta = jdbc.queryForMap("SELECT * FROM cuenta WHERE id = ?", cuentaId);
        assertThat(cuenta).containsEntry("tipo", "MESA").containsEntry("estado", "ABIERTA");
        assertThat(((Number) cuenta.get("mesa_numero")).intValue()).isEqualTo(1);
        assertThat((BigDecimal) cuenta.get("total")).isEqualByComparingTo("36.00");

        Map<String, Object> pedido = jdbc.queryForMap("SELECT * FROM pedido WHERE cuenta_id = ?", cuentaId);
        assertThat(pedido).containsEntry("estado", "PENDIENTE").containsEntry("creado_por", mozoId);
        assertThat(jdbc.queryForList("""
                SELECT precio_unitario FROM detalle_pedido WHERE pedido_id = ? ORDER BY id""",
                BigDecimal.class, pedido.get("id")))
                .usingElementComparator(BigDecimal::compareTo)
                .containsExactly(new BigDecimal("15.00"), new BigDecimal("6.00"));
    }

    @Test
    void cambiarElPrecioDespues_noCambiaLoYaPedido_rn02() {
        liberarMesa(2);
        String admin = tokenAdmin();
        String nombre = unico("Tiradito");
        Number id = (Number) llamar(HttpMethod.POST, "/api/v1/productos", admin,
                Map.of("nombre", nombre, "categoria", "PLATO", "precio", 20), Map.class).getBody().get("id");

        ResponseEntity<Map> r = pedir(tokenDe("MOZO"), 2, List.of(Map.of("productoId", id, "cantidad", 1)));
        llamar(HttpMethod.PUT, "/api/v1/productos/" + id, admin,
                Map.of("nombre", nombre, "categoria", "PLATO", "precio", 25), Map.class);

        assertThat(r.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        assertThat(jdbc.queryForObject("SELECT precio_unitario FROM detalle_pedido WHERE producto_id = ?",
                BigDecimal.class, id.longValue())).isEqualByComparingTo("20.00");
    }

    @Test
    void notaYAcompanamientosQuitados_seGuardan_yElPrecioNoCambia_hu09() {
        liberarMesa(12);
        long cebolla = acompanamientoId("Cebolla");
        long camote = acompanamientoId("Camote");

        ResponseEntity<Map> r = pedir(tokenDe("MOZO"), 12, List.of(Map.of("productoId", productoId("Ceviche de pescado"),
                "cantidad", 1, "nota", "  bien   picante ", "sinAcompanamientos", List.of(cebolla, camote))));

        assertThat(r.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        Map<String, Object> item = ((List<Map<String, Object>>) ((Map<String, Object>) r.getBody().get("pedido"))
                .get("items")).get(0);
        assertThat(item).containsEntry("nota", "bien picante");
        assertThat((List<Map<String, Object>>) item.get("sinAcompanamientos")).extracting(a -> a.get("nombre"))
                .containsExactly("Camote", "Cebolla");
        long detalleId = ((Number) item.get("id")).longValue();
        assertThat(jdbc.queryForObject("SELECT nota FROM detalle_pedido WHERE id = ?", String.class, detalleId))
                .isEqualTo("bien picante");
        assertThat(jdbc.queryForObject("SELECT precio_unitario FROM detalle_pedido WHERE id = ?", BigDecimal.class,
                detalleId)).as("RN-01").isEqualByComparingTo("15.00");
        assertThat(jdbc.queryForList("SELECT acompanamiento_id FROM detalle_sin_acompanamiento WHERE detalle_id = ?",
                Long.class, detalleId)).containsExactlyInAnyOrder(cebolla, camote);
        liberarMesa(12);
    }

    @Test
    void acompanamientoDeOtroPlato_422_hu09() {
        liberarMesa(12);

        ResponseEntity<Map> r = pedir(tokenDe("MOZO"), 12, List.of(Map.of("productoId", productoId("Ceviche de pescado"),
                "cantidad", 1, "sinAcompanamientos", List.of(acompanamientoId("Fideos")))));

        assertThat(r.getStatusCode()).isEqualTo(HttpStatus.UNPROCESSABLE_ENTITY);
        assertThat(r.getBody()).containsEntry("code", "ACOMPANAMIENTO_NO_PERTENECE");
        assertThat(jdbc.queryForObject("SELECT count(*) FROM cuenta WHERE mesa_numero = 12", Integer.class)).isZero();
    }

    @Test
    void mesaOcupada_409_rn13() {
        liberarMesa(3);
        String token = tokenDe("MOZO");
        assertThat(pedir(token, 3, List.of(ceviche(1))).getStatusCode()).isEqualTo(HttpStatus.CREATED);

        ResponseEntity<Map> otra = pedir(token, 3, List.of(ceviche(1)));

        assertThat(otra.getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
        assertThat(otra.getBody()).containsEntry("code", "MESA_OCUPADA");
        assertThat(jdbc.queryForObject("SELECT count(*) FROM cuenta WHERE mesa_numero = 3", Integer.class))
                .isEqualTo(1);
    }

    @Test
    void soloBebidas_naceEntregadoConCreacionIgualAEntrega_rn17() {
        liberarMesa(4);

        ResponseEntity<Map> r = pedir(tokenDe("MOZO"), 4, List.of(incaKola1L(2)));

        assertThat(r.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        Map<String, Object> pedido = jdbc.queryForMap("""
                SELECT p.* FROM pedido p JOIN cuenta c ON c.id = p.cuenta_id WHERE c.mesa_numero = 4""");
        assertThat(pedido).containsEntry("estado", "ENTREGADO");
        assertThat(pedido.get("listo_en")).isNull();
        Instant creado = ((Timestamp) pedido.get("creado_en")).toInstant();
        assertThat(((Timestamp) pedido.get("entregado_en")).toInstant()).isEqualTo(creado);
    }

    @Test
    void productoAgotado_422_yLaMesaQuedaLibre() {
        liberarMesa(5);
        String nombre = unico("Causa");
        Number id = (Number) llamar(HttpMethod.POST, "/api/v1/productos", tokenAdmin(),
                Map.of("nombre", nombre, "categoria", "PLATO", "precio", 9), Map.class).getBody().get("id");
        jdbc.update("UPDATE producto SET disponible = FALSE WHERE id = ?", id.longValue());

        ResponseEntity<Map> r = pedir(tokenDe("MOZO"), 5,
                List.of(ceviche(1), Map.of("productoId", id, "cantidad", 1)));

        assertThat(r.getStatusCode()).isEqualTo(HttpStatus.UNPROCESSABLE_ENTITY);
        assertThat(r.getBody()).as("HU-06").containsEntry("code", "PRODUCTO_AGOTADO");
        assertThat(jdbc.queryForObject("SELECT count(*) FROM cuenta WHERE mesa_numero = 5", Integer.class))
                .isZero();
    }

    @Test
    void bebidaSinPresentacion_422_reglaDeHu04() {
        liberarMesa(6);

        ResponseEntity<Map> r = pedir(tokenDe("MOZO"), 6,
                List.of(Map.of("productoId", productoId("Inca Kola"), "cantidad", 1)));

        assertThat(r.getStatusCode()).isEqualTo(HttpStatus.UNPROCESSABLE_ENTITY);
        assertThat(r.getBody()).containsEntry("code", "PRESENTACION_REQUERIDA");
    }

    @Test
    void productoInexistenteEnElCuerpo_422() {
        liberarMesa(7);

        ResponseEntity<Map> r = pedir(tokenDe("MOZO"), 7, List.of(Map.of("productoId", 999999, "cantidad", 1)));

        assertThat(r.getStatusCode()).isEqualTo(HttpStatus.UNPROCESSABLE_ENTITY);
        assertThat(r.getBody()).containsEntry("code", "PRODUCTO_NO_ENCONTRADO");
        assertThat(jdbc.queryForObject("SELECT count(*) FROM cuenta WHERE mesa_numero = 7", Integer.class))
                .isZero();
    }

    @Test
    void cocinaNoPuedeTomarPedidos_403() {
        assertThat(pedir(tokenDe("COCINA"), 8, List.of(ceviche(1))).getStatusCode())
                .isEqualTo(HttpStatus.FORBIDDEN);
    }

    /** La carrera que el chequeo previo no ve: el indice unico de V1 la corta y se traduce a MESA_OCUPADA. */
    @Test
    void dosCuentasAbiertasEnLaMismaMesa_laBaseLoImpide_yResponde409() {
        liberarMesa(9);
        cuentas.guardar(Cuenta.abrirEnMesa(new NumeroMesa(9), Instant.parse("2026-12-06T15:30:00Z")));

        assertThatThrownBy(() -> cuentas.guardar(Cuenta.abrirEnMesa(new NumeroMesa(9), Instant.parse("2026-12-06T15:30:00Z"))))
                .isInstanceOf(ConflictoNegocioException.class)
                .hasFieldOrPropertyWithValue("codigo", "MESA_OCUPADA");
        liberarMesa(9);
    }

    /** Otra violacion de integridad (CHECK total >= 0 de V1) no debe disfrazarse de MESA_OCUPADA. */
    @Test
    void otraViolacionDeIntegridad_noSeTraduceAMesaOcupada() {
        liberarMesa(10);
        Cuenta abierta = cuentas.guardar(Cuenta.abrirEnMesa(new NumeroMesa(10), Instant.parse("2026-12-06T15:30:00Z")));
        Cuenta totalNegativo = Cuenta.reconstituir(abierta.getId(), abierta.getTipo(), abierta.getMesa(), null,
                abierta.getEstado(), Dinero.de("-5.00"), abierta.getAbiertaEn(), abierta.getVersion());

        assertThatThrownBy(() -> cuentas.guardar(totalNegativo))
                .isInstanceOf(DataIntegrityViolationException.class)
                .isNotInstanceOf(ConflictoNegocioException.class)
                .hasMessageContaining("cuenta_total_check");
        liberarMesa(10);
    }

    @Test
    void otraViolacionDeIntegridad_porHttpEsRestriccionVioladaNoMesaOcupada() {
        liberarMesa(11);
        String token = tokenDe("MOZO");
        String vetado = tokenDe("MOZO");
        long vetadoId = Long.parseLong(jwtDecoder.decode(vetado).getSubject());
        // Otra violacion de integridad en el mismo caso de uso: un CHECK temporal que solo rechaza los pedidos de
        // "vetado". Antes se usaba un token de un usuario inexistente (FK pedido.creado_por), pero desde HU-02 ese
        // token da 401 en el filtro y no llega al caso de uso (CredencialesRevocadasIT). No debe salir MESA_OCUPADA.
        jdbc.execute("ALTER TABLE pedido ADD CONSTRAINT ck_tmp_vetado CHECK (creado_por <> " + vetadoId + ") NOT VALID");
        try {
            ResponseEntity<Map> r = pedir(vetado, 11, List.of(ceviche(1)));

            assertThat(r.getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
            assertThat(r.getBody()).containsEntry("code", "RESTRICCION_VIOLADA");
            assertThat(jdbc.queryForObject("SELECT count(*) FROM cuenta WHERE mesa_numero = 11", Integer.class))
                    .as("rollback").isZero();
        } finally {
            jdbc.execute("ALTER TABLE pedido DROP CONSTRAINT ck_tmp_vetado");
        }
        assertThat(pedir(token, 11, List.of(ceviche(1))).getStatusCode()).isEqualTo(HttpStatus.CREATED);
        liberarMesa(11);
    }
}
