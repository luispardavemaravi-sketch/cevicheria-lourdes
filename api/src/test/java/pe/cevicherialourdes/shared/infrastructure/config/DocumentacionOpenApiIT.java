package pe.cevicherialourdes.shared.infrastructure.config;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;

import pe.cevicherialourdes.support.IntegracionBase;

/**
 * Deuda del sprint 1: las respuestas de error en Swagger mostraban el DTO de exito (LoginResponse,
 * ProductoResponse) en vez del ProblemDetail que de verdad devuelve la API.
 */
class DocumentacionOpenApiIT extends IntegracionBase {

    private static final String REF_PROBLEM = "#/components/schemas/ProblemDetail";

    private JsonNode documento() throws Exception {
        ResponseEntity<String> r = http.getForEntity("/v3/api-docs", String.class);
        assertThat(r.getStatusCode()).isEqualTo(HttpStatus.OK);
        return new ObjectMapper().readTree(r.getBody());
    }

    private static JsonNode respuesta(JsonNode doc, String ruta, String metodo, String codigo) {
        JsonNode nodo = doc.path("paths").path(ruta).path(metodo).path("responses").path(codigo);
        assertThat(nodo.isMissingNode()).as("%s %s %s documentado", metodo, ruta, codigo).isFalse();
        return nodo;
    }

    private static String refProblem(JsonNode respuesta) {
        return respuesta.path("content").path("application/problem+json").path("schema").path("$ref").asText();
    }

    @Test
    void erroresDelLogin_documentanProblemDetail() throws Exception {
        JsonNode doc = documento();
        for (String codigo : new String[] {"400", "401", "423"}) {
            JsonNode r = respuesta(doc, "/api/v1/auth/login", "post", codigo);
            assertThat(refProblem(r)).as("login %s", codigo).isEqualTo(REF_PROBLEM);
            assertThat(r.path("content").has("*/*")).as("sin el DTO de exito").isFalse();
        }
    }

    @Test
    void exitoDelLogin_siguiendoLoginResponse() throws Exception {
        JsonNode ok = respuesta(documento(), "/api/v1/auth/login", "post", "200");
        assertThat(ok.toString()).contains("LoginResponse").doesNotContain("ProblemDetail");
    }

    @Test
    void erroresDeProductos_documentanProblemDetail() throws Exception {
        JsonNode doc = documento();
        for (String codigo : new String[] {"400", "401", "403", "409", "422"}) {
            assertThat(refProblem(respuesta(doc, "/api/v1/productos", "post", codigo)))
                    .as("POST productos %s", codigo).isEqualTo(REF_PROBLEM);
        }
        assertThat(refProblem(respuesta(doc, "/api/v1/productos/{id}", "put", "404"))).isEqualTo(REF_PROBLEM);
        assertThat(respuesta(doc, "/api/v1/productos", "post", "201").toString()).contains("ProductoResponse");
    }

    @Test
    void pedidoDeMesa_documentaRolYErrores_hu07() throws Exception {
        JsonNode doc = documento();
        JsonNode operacion = doc.path("paths").path("/api/v1/pedidos/mesa").path("post");
        assertThat(operacion.path("description").asText()).startsWith("Rol: MOZO");
        for (String codigo : new String[] {"400", "401", "403", "409", "422"}) {
            assertThat(refProblem(respuesta(doc, "/api/v1/pedidos/mesa", "post", codigo)))
                    .as("POST pedidos/mesa %s", codigo).isEqualTo(REF_PROBLEM);
        }
        assertThat(operacion.path("responses").has("404")).as("sin recursos en la URL no hay 404").isFalse();
        assertThat(respuesta(doc, "/api/v1/pedidos/mesa", "post", "201").toString())
                .contains("PedidoRegistradoResponse");
    }

    @Test
    void pedidoParaLlevar_documentaRolYErrores_hu08() throws Exception {
        JsonNode doc = documento();
        JsonNode operacion = doc.path("paths").path("/api/v1/pedidos/para-llevar").path("post");
        assertThat(operacion.path("description").asText()).startsWith("Rol: MOZO");
        for (String codigo : new String[] {"400", "401", "403", "422"}) {
            assertThat(refProblem(respuesta(doc, "/api/v1/pedidos/para-llevar", "post", codigo)))
                    .as("POST pedidos/para-llevar %s", codigo).isEqualTo(REF_PROBLEM);
        }
    }

    @Test
    void agregarPedidoACuenta_documentaRolYErrores_hu10() throws Exception {
        JsonNode doc = documento();
        String ruta = "/api/v1/cuentas/{id}/pedidos";
        assertThat(doc.path("paths").path(ruta).path("post").path("description").asText()).startsWith("Rol: MOZO");
        for (String codigo : new String[] {"400", "401", "403", "404", "409", "422"}) {
            assertThat(refProblem(respuesta(doc, ruta, "post", codigo))).as("POST %s %s", ruta, codigo)
                    .isEqualTo(REF_PROBLEM);
        }
    }

    @Test
    void colaDeCocina_documentaRolYErrores_hu14() throws Exception {
        JsonNode doc = documento();
        String ruta = "/api/v1/cocina/cola";
        assertThat(doc.path("paths").path(ruta).path("get").path("description").asText()).startsWith("Rol: COCINA");
        for (String codigo : new String[] {"400", "401", "403"}) {
            assertThat(refProblem(respuesta(doc, ruta, "get", codigo))).as("GET %s %s", ruta, codigo)
                    .isEqualTo(REF_PROBLEM);
        }
    }

    @Test
    void porciones_documentaRolYErrores_hu17() throws Exception {
        JsonNode doc = documento();
        String ruta = "/api/v1/cocina/porciones";
        assertThat(doc.path("paths").path(ruta).path("get").path("description").asText()).startsWith("Rol: COCINA");
        for (String codigo : new String[] {"400", "401", "403"}) {
            assertThat(refProblem(respuesta(doc, ruta, "get", codigo))).as("GET %s %s", ruta, codigo)
                    .isEqualTo(REF_PROBLEM);
        }
    }

    @Test
    void cambiarEstadoPedido_documentaRolYErrores_hu15_hu16() throws Exception {
        JsonNode doc = documento();
        String ruta = "/api/v1/pedidos/{id}/estado";
        assertThat(doc.path("paths").path(ruta).path("patch").path("description").asText())
                .startsWith("Rol: COCINA o MOZO").contains("MARCAR_ENTREGADO, MOZO");
        for (String codigo : new String[] {"400", "401", "403", "404", "409"}) {
            assertThat(refProblem(respuesta(doc, ruta, "patch", codigo))).as("PATCH %s %s", ruta, codigo)
                    .isEqualTo(REF_PROBLEM);
        }
    }

    @Test
    void enviarAviso_documentaRolYErrores_hu28() throws Exception {
        JsonNode doc = documento();
        String ruta = "/api/v1/avisos";
        assertThat(doc.path("paths").path(ruta).path("post").path("description").asText()).startsWith("Rol: MOZO");
        for (String codigo : new String[] {"400", "401", "403", "409", "422"}) {
            assertThat(refProblem(respuesta(doc, ruta, "post", codigo))).as("POST %s %s", ruta, codigo)
                    .isEqualTo(REF_PROBLEM);
        }
    }

    @Test
    void atenderAviso_documentaRolYErrores_hu29() throws Exception {
        JsonNode doc = documento();
        String ruta = "/api/v1/avisos/{id}/estado";
        assertThat(doc.path("paths").path(ruta).path("patch").path("description").asText()).startsWith("Rol: COCINA");
        for (String codigo : new String[] {"400", "401", "403", "404", "409"}) {
            assertThat(refProblem(respuesta(doc, ruta, "patch", codigo))).as("PATCH %s %s", ruta, codigo)
                    .isEqualTo(REF_PROBLEM);
        }
    }

    @Test
    void cobro_documentaRolYErrores_hu19() throws Exception {
        JsonNode doc = documento();
        String ruta = "/api/v1/cuentas/{id}/pagos";
        assertThat(doc.path("paths").path(ruta).path("post").path("description").asText()).startsWith("Rol: ADMIN");
        for (String codigo : new String[] {"400", "401", "403", "404", "409", "422"}) {
            assertThat(refProblem(respuesta(doc, ruta, "post", codigo))).as("POST %s %s", ruta, codigo)
                    .isEqualTo(REF_PROBLEM);
        }
        assertThat(respuesta(doc, ruta, "post", "409").path("description").asText()).contains("CAJA_NO_ABIERTA")
                .doesNotContain("SOLICITUD_EN_PROCESO");
    }

    @Test
    void aperturaDeCaja_documentaRolYErrores_hu18() throws Exception {
        JsonNode doc = documento();
        String ruta = "/api/v1/cajas/apertura";
        assertThat(doc.path("paths").path(ruta).path("post").path("description").asText()).startsWith("Rol: ADMIN");
        for (String codigo : new String[] {"400", "401", "403", "409", "422"}) {
            assertThat(refProblem(respuesta(doc, ruta, "post", codigo))).as("POST %s %s", ruta, codigo)
                    .isEqualTo(REF_PROBLEM);
        }
    }

    @Test
    void anulacionDeCuenta_documentaRolYErrores_hu31() throws Exception {
        JsonNode doc = documento();
        String ruta = "/api/v1/cuentas/{id}/anulacion";
        assertThat(doc.path("paths").path(ruta).path("post").path("description").asText()).startsWith("Rol: ADMIN");
        for (String codigo : new String[] {"400", "401", "403", "404", "409", "422"}) {
            assertThat(refProblem(respuesta(doc, ruta, "post", codigo))).as("POST %s %s", ruta, codigo)
                    .isEqualTo(REF_PROBLEM);
        }
        assertThat(respuesta(doc, ruta, "post", "409").path("description").asText()).contains("CUENTA_PAGADA")
                .contains("CUENTA_ANULADA");
    }

    @Test
    void gananciaMes_documentaRolYErrores_hu25() throws Exception {
        JsonNode doc = documento();
        String ruta = "/api/v1/reportes/ganancia-mes";
        assertThat(doc.path("paths").path(ruta).path("get").path("description").asText()).startsWith("Rol: ADMIN");
        for (String codigo : new String[] {"400", "401", "403", "422"}) {
            assertThat(refProblem(respuesta(doc, ruta, "get", codigo))).as("GET %s %s", ruta, codigo)
                    .isEqualTo(REF_PROBLEM);
        }
    }

    @Test
    void ventasDia_documentaRolYErrores_hu24() throws Exception {
        JsonNode doc = documento();
        String ruta = "/api/v1/reportes/ventas-dia";
        assertThat(doc.path("paths").path(ruta).path("get").path("description").asText()).startsWith("Rol: ADMIN");
        for (String codigo : new String[] {"400", "401", "403", "422"}) {
            assertThat(refProblem(respuesta(doc, ruta, "get", codigo))).as("GET %s %s", ruta, codigo)
                    .isEqualTo(REF_PROBLEM);
        }
    }

    @Test
    void usuarios_documentaRolYErrores_hu02() throws Exception {
        JsonNode doc = documento();
        String[][] casos = {
            {"/api/v1/usuarios", "get", "400,401,403"},
            {"/api/v1/usuarios", "post", "400,401,403,409,422"},
            {"/api/v1/usuarios/{id}", "patch", "400,401,403,404,409"}};
        for (String[] caso : casos) {
            assertThat(doc.path("paths").path(caso[0]).path(caso[1]).path("description").asText())
                    .startsWith("Rol: ADMIN");
            for (String codigo : caso[2].split(",")) {
                assertThat(refProblem(respuesta(doc, caso[0], caso[1], codigo)))
                        .as("%s %s %s", caso[1], caso[0], codigo).isEqualTo(REF_PROBLEM);
            }
        }
        assertThat(doc.path("paths").path("/api/v1/usuarios/{id}").path("patch").path("description").asText())
                .contains("ULTIMO_ADMIN").contains("revocan");
    }

    @Test
    void disponibilidad_documentaRolYErrores_hu06() throws Exception {
        JsonNode doc = documento();
        String ruta = "/api/v1/productos/{id}/disponibilidad";
        assertThat(doc.path("paths").path(ruta).path("patch").path("description").asText())
                .startsWith("Rol: ADMIN, COCINA");
        for (String codigo : new String[] {"400", "401", "403", "404", "409"}) {
            assertThat(refProblem(respuesta(doc, ruta, "patch", codigo))).as("PATCH %s %s", ruta, codigo)
                    .isEqualTo(REF_PROBLEM);
        }
    }

    @Test
    void gastos_documentaRolYErrores_hu22() throws Exception {
        JsonNode doc = documento();
        String ruta = "/api/v1/gastos";
        assertThat(doc.path("paths").path(ruta).path("post").path("description").asText()).startsWith("Rol: ADMIN");
        for (String codigo : new String[] {"400", "401", "403", "422"}) {
            assertThat(refProblem(respuesta(doc, ruta, "post", codigo))).as("POST %s %s", ruta, codigo)
                    .isEqualTo(REF_PROBLEM);
        }
    }

    @Test
    void taper_documentaRolYErrores_hu13() throws Exception {
        JsonNode doc = documento();
        String ruta = "/api/v1/cuentas/{id}/taper";
        assertThat(doc.path("paths").path(ruta).path("post").path("description").asText()).startsWith("Rol: MOZO");
        for (String codigo : new String[] {"400", "401", "403", "404", "409", "422"}) {
            assertThat(refProblem(respuesta(doc, ruta, "post", codigo))).as("POST %s %s", ruta, codigo)
                    .isEqualTo(REF_PROBLEM);
        }
        assertThat(respuesta(doc, ruta, "post", "422").path("description").asText()).contains("TAPER_SOLO_EN_MESA");
    }

    @Test
    void cierreDeCaja_documentaRolYErrores_hu21() throws Exception {
        JsonNode doc = documento();
        String ruta = "/api/v1/cajas/{id}/cierre";
        assertThat(doc.path("paths").path(ruta).path("post").path("description").asText()).startsWith("Rol: ADMIN");
        for (String codigo : new String[] {"400", "401", "403", "404", "409", "422"}) {
            assertThat(refProblem(respuesta(doc, ruta, "post", codigo))).as("POST %s %s", ruta, codigo)
                    .isEqualTo(REF_PROBLEM);
        }
        assertThat(respuesta(doc, ruta, "post", "409").path("description").asText()).contains("CUENTAS_ABIERTAS")
                .contains("CAJA_YA_CERRADA");
        assertThat(respuesta(doc, ruta, "post", "422").path("description").asText()).contains("OBSERVACION_REQUERIDA");
    }

    @Test
    void idempotencyKey_obligatoriaEnLosPostQueCreanPedidos_issue14() throws Exception {
        JsonNode doc = documento();
        for (String ruta : new String[] {"/api/v1/pedidos/mesa", "/api/v1/pedidos/para-llevar",
                "/api/v1/cuentas/{id}/pedidos", "/api/v1/cuentas/{id}/taper", "/api/v1/cuentas/{id}/pagos",
                "/api/v1/gastos"}) {
            JsonNode post = doc.path("paths").path(ruta).path("post");
            JsonNode header = null;
            for (JsonNode p : post.path("parameters")) {
                if ("Idempotency-Key".equals(p.path("name").asText())) {
                    header = p;
                }
            }
            assertThat(header).as("%s documenta Idempotency-Key", ruta).isNotNull();
            assertThat(header.path("in").asText()).isEqualTo("header");
            assertThat(header.path("required").asBoolean()).isTrue();
            assertThat(header.path("schema").path("format").asText()).isEqualTo("uuid");
            assertThat(doc.path("paths").path(ruta).path("post").toString()).as("POST %s", ruta)
                    .doesNotContain("SOLICITUD_EN_PROCESO");
            for (String codigo : new String[] {"400", "422"}) {
                assertThat(refProblem(respuesta(doc, ruta, "post", codigo))).as("POST %s %s", ruta, codigo)
                        .isEqualTo(REF_PROBLEM);
            }
            assertThat(respuesta(doc, ruta, "post", "422").path("description").asText())
                    .contains("IDEMPOTENCY_KEY_REUTILIZADA");
        }
        assertThat(doc.path("paths").path("/api/v1/avisos").path("post").path("parameters").toString())
                .doesNotContain("Idempotency-Key");
    }

    @Test
    void insumos_documentanRolYErrores_hu30() throws Exception {
        JsonNode doc = documento();
        String ruta = "/api/v1/insumos";
        assertThat(doc.path("paths").path(ruta).path("get").path("description").asText())
                .startsWith("Rol: autenticado");
        assertThat(doc.path("paths").path(ruta).path("put").path("description").asText()).startsWith("Rol: ADMIN");
        for (String codigo : new String[] {"400", "401", "403", "409", "422"}) {
            assertThat(refProblem(respuesta(doc, ruta, "put", codigo))).as("PUT %s %s", ruta, codigo)
                    .isEqualTo(REF_PROBLEM);
        }
    }

    @Test
    void esquemaProblemDetail_traeElCodigoEstable() throws Exception {
        JsonNode esquema = documento().path("components").path("schemas").path("ProblemDetail");
        assertThat(esquema.path("properties").has("code")).isTrue();
        assertThat(esquema.path("properties").has("fields")).isTrue();
    }
}
