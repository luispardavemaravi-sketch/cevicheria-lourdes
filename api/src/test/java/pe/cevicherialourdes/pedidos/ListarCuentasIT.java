package pe.cevicherialourdes.pedidos;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

import org.hibernate.SessionFactory;
import org.hibernate.stat.Statistics;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;

import jakarta.persistence.EntityManagerFactory;
import pe.cevicherialourdes.pedidos.domain.model.EstadoCuenta;
import pe.cevicherialourdes.pedidos.domain.model.FiltroCuentas;
import pe.cevicherialourdes.pedidos.domain.model.TipoCuenta;
import pe.cevicherialourdes.pedidos.domain.port.in.ListarCuentasUseCase;
import pe.cevicherialourdes.shared.domain.model.Paginacion;
import pe.cevicherialourdes.support.IntegracionBase;

/** B-02 contra PostgreSQL real. Usa las mesas 11 y 12 y clientes unicos (se limpian siempre en finally). */
@SuppressWarnings({"rawtypes", "unchecked"})
class ListarCuentasIT extends IntegracionBase {

    private static final int MESA_A = 11;
    private static final int MESA_B = 12;

    @Autowired ListarCuentasUseCase listar;
    @Autowired EntityManagerFactory emf;

    private static long id(Object valor) {
        return ((Number) valor).longValue();
    }

    private Map<String, Object> crearParaLlevar(String mozo, String cliente) {
        ResponseEntity<Map> r = llamar(HttpMethod.POST, "/api/v1/pedidos/para-llevar", mozo,
                Map.of("cliente", cliente, "items", List.of(Map.of("productoId", productoId("Ceviche de pescado"),
                        "cantidad", 1))), Map.class);
        assertThat(r.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        return r.getBody();
    }

    private Map<String, Object> abrirMesa(String mozo, int mesa) {
        ResponseEntity<Map> r = llamar(HttpMethod.POST, "/api/v1/pedidos/mesa", mozo,
                Map.of("mesa", mesa, "items", List.of(Map.of("productoId", productoId("Ceviche de pescado"),
                        "cantidad", 1))), Map.class);
        assertThat(r.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        return r.getBody();
    }

    private void cobrarEnYape(String admin, long cuentaId) {
        abrirCajaDeHoy();
        ResponseEntity<Map> r = llamar(HttpMethod.POST, "/api/v1/cuentas/" + cuentaId + "/pagos", admin,
                Map.of("metodo", "YAPE"), Map.class);
        assertThat(r.getStatusCode()).isEqualTo(HttpStatus.CREATED);
    }

    private void marcarListo(String cocina, long pedidoId) {
        ResponseEntity<Map> r = llamar(HttpMethod.PATCH, "/api/v1/pedidos/" + pedidoId + "/estado", cocina,
                Map.of("accion", "MARCAR_LISTO"), Map.class);
        assertThat(r.getStatusCode()).isEqualTo(HttpStatus.OK);
    }

    private void anularCuenta(String admin, long cuentaId) {
        ResponseEntity<Map> r = llamar(HttpMethod.POST, "/api/v1/cuentas/" + cuentaId + "/anulacion", admin,
                Map.of("motivo", "prueba B-02"), Map.class);
        assertThat(r.getStatusCode()).isEqualTo(HttpStatus.OK);
    }

    @Test
    void filtraPorEstadoYTipo_enOrdenDeAntiguedad() {
        liberarMesa(MESA_A);
        String mozo = tokenDe("MOZO");
        String admin = tokenAdmin();
        String cAbierta1 = unico("Rosa");
        String cPagada = unico("Carlos");
        String cAnulada = unico("Luis");
        String cAbierta2 = unico("Ana");
        try {
            long idAbierta1 = id(crearParaLlevar(mozo, cAbierta1).get("cuentaId"));
            long idPagada = id(crearParaLlevar(mozo, cPagada).get("cuentaId"));
            cobrarEnYape(admin, idPagada);
            long idAnulada = id(crearParaLlevar(mozo, cAnulada).get("cuentaId"));
            anularCuenta(admin, idAnulada);
            long idMesa = id(abrirMesa(mozo, MESA_A).get("cuentaId"));
            long idAbierta2 = id(crearParaLlevar(mozo, cAbierta2).get("cuentaId"));

            ResponseEntity<Map> r = llamar(HttpMethod.GET,
                    "/api/v1/cuentas?estado=ABIERTA&tipo=PARA_LLEVAR&size=100", mozo, null, Map.class);
            assertThat(r.getStatusCode()).isEqualTo(HttpStatus.OK);
            List<Map<String, Object>> contenido = (List<Map<String, Object>>) r.getBody().get("contenido");
            List<Long> ids = contenido.stream().map(c -> id(c.get("id"))).toList();
            assertThat(ids).containsSubsequence(idAbierta1, idAbierta2)
                    .doesNotContain(idPagada, idAnulada, idMesa);
            Map<String, Object> primera = contenido.stream().filter(c -> id(c.get("id")) == idAbierta1)
                    .findFirst().orElseThrow();
            assertThat(primera).containsEntry("tipo", "PARA_LLEVAR").containsEntry("cliente", cAbierta1)
                    .containsEntry("estado", "ABIERTA").doesNotContainKeys("mesa", "pagadaEn");
            assertThat((List<?>) primera.get("pedidosListos")).isEmpty();

            ResponseEntity<Map> pagadas = llamar(HttpMethod.GET,
                    "/api/v1/cuentas?estado=PAGADA&tipo=PARA_LLEVAR&size=100", admin, null, Map.class);
            assertThat(pagadas.getStatusCode()).isEqualTo(HttpStatus.OK);
            List<Map<String, Object>> listaPagadas = (List<Map<String, Object>>) pagadas.getBody().get("contenido");
            Map<String, Object> encontrada = listaPagadas.stream().filter(c -> id(c.get("id")) == idPagada)
                    .findFirst().orElseThrow();
            assertThat(encontrada).containsEntry("cliente", cPagada).containsKey("pagadaEn");
        } finally {
            liberarMesa(MESA_A);
            borrarCuentasDeCliente(cAbierta1);
            borrarCuentasDeCliente(cPagada);
            borrarCuentasDeCliente(cAnulada);
            borrarCuentasDeCliente(cAbierta2);
        }
    }

    @Test
    void conPedidoListo_incluyeMesaAbiertaYParaLlevarPagado_yExcluyeCuentaAnulada_rn20() {
        liberarMesa(MESA_A);
        liberarMesa(MESA_B);
        String mozo = tokenDe("MOZO");
        String cocina = tokenDe("COCINA");
        String admin = tokenAdmin();
        String cListo = unico("Maria");
        String cPendiente = unico("Jorge");
        try {
            Map<String, Object> mesaLista = abrirMesa(mozo, MESA_A);
            long idMesaLista = id(mesaLista.get("cuentaId"));
            long pedidoMesa = id(((Map<String, Object>) mesaLista.get("pedido")).get("id"));
            marcarListo(cocina, pedidoMesa);

            Map<String, Object> paraLlevarListo = crearParaLlevar(mozo, cListo);
            long idParaLlevarListo = id(paraLlevarListo.get("cuentaId"));
            long pedidoParaLlevar = id(((Map<String, Object>) paraLlevarListo.get("pedido")).get("id"));
            cobrarEnYape(admin, idParaLlevarListo);
            marcarListo(cocina, pedidoParaLlevar);

            // Mesa con pedido LISTO y luego ANULADA: por RN-20 el pedido sigue LISTO en BD, pero no hay nada por llevar.
            Map<String, Object> mesaAnulada = abrirMesa(mozo, MESA_B);
            long idMesaAnulada = id(mesaAnulada.get("cuentaId"));
            long pedidoAnulado = id(((Map<String, Object>) mesaAnulada.get("pedido")).get("id"));
            marcarListo(cocina, pedidoAnulado);
            anularCuenta(admin, idMesaAnulada);

            // Para llevar sin pagar (PENDIENTE): no debe salir en conPedidoListo=true.
            long idPendiente = id(crearParaLlevar(mozo, cPendiente).get("cuentaId"));

            ResponseEntity<Map> r = llamar(HttpMethod.GET, "/api/v1/cuentas?conPedidoListo=true&size=100",
                    mozo, null, Map.class);
            assertThat(r.getStatusCode()).isEqualTo(HttpStatus.OK);
            List<Map<String, Object>> contenido = (List<Map<String, Object>>) r.getBody().get("contenido");
            List<Long> ids = contenido.stream().map(c -> id(c.get("id"))).toList();
            assertThat(ids).contains(idMesaLista, idParaLlevarListo)
                    .doesNotContain(idMesaAnulada, idPendiente);

            Map<String, Object> mesaResp = contenido.stream().filter(c -> id(c.get("id")) == idMesaLista)
                    .findFirst().orElseThrow();
            assertThat((List<Map<String, Object>>) mesaResp.get("pedidosListos"))
                    .extracting(p -> id(p.get("id"))).containsExactly(pedidoMesa);

            Map<String, Object> llevarResp = contenido.stream().filter(c -> id(c.get("id")) == idParaLlevarListo)
                    .findFirst().orElseThrow();
            assertThat(llevarResp).containsEntry("estado", "PAGADA").containsEntry("cliente", cListo);
            assertThat((List<Map<String, Object>>) llevarResp.get("pedidosListos"))
                    .extracting(p -> id(p.get("id"))).containsExactly(pedidoParaLlevar);

            // Al listar ANULADA sin conPedidoListo, tampoco informa pedidosListos pendientes de entrega.
            ResponseEntity<Map> anuladas = llamar(HttpMethod.GET, "/api/v1/cuentas?estado=ANULADA&size=100",
                    mozo, null, Map.class);
            Map<String, Object> anuladaResp = ((List<Map<String, Object>>) anuladas.getBody().get("contenido"))
                    .stream().filter(c -> id(c.get("id")) == idMesaAnulada).findFirst().orElseThrow();
            assertThat((List<?>) anuladaResp.get("pedidosListos")).isEmpty();
        } finally {
            liberarMesa(MESA_A);
            liberarMesa(MESA_B);
            borrarCuentasDeCliente(cListo);
            borrarCuentasDeCliente(cPendiente);
        }
    }

    @Test
    void paginacion_yConsultasFijasSinNMasUno() {
        String mozo = tokenDe("MOZO");
        List<String> clientes = new ArrayList<>();
        try {
            for (int i = 0; i < 4; i++) {
                String c = unico("Pag" + i);
                clientes.add(c);
                crearParaLlevar(mozo, c);
            }

            ResponseEntity<Map> p0 = llamar(HttpMethod.GET,
                    "/api/v1/cuentas?estado=ABIERTA&tipo=PARA_LLEVAR&page=0&size=2", mozo, null, Map.class);
            ResponseEntity<Map> p1 = llamar(HttpMethod.GET,
                    "/api/v1/cuentas?estado=ABIERTA&tipo=PARA_LLEVAR&page=1&size=2", mozo, null, Map.class);
            assertThat(p0.getStatusCode()).isEqualTo(HttpStatus.OK);
            assertThat(p1.getStatusCode()).isEqualTo(HttpStatus.OK);
            List<Map<String, Object>> c0 = (List<Map<String, Object>>) p0.getBody().get("contenido");
            List<Map<String, Object>> c1 = (List<Map<String, Object>>) p1.getBody().get("contenido");
            assertThat(c0).hasSize(2);
            assertThat(c1).hasSize(2);
            assertThat(c0.stream().map(x -> id(x.get("id"))).toList())
                    .doesNotContainAnyElementsOf(c1.stream().map(x -> id(x.get("id"))).toList());
            assertThat(((Number) p0.getBody().get("totalElementos")).longValue()).isGreaterThanOrEqualTo(4);

            // Sin N+1: 1 cuenta y 4 cuentas ejecutan exactamente la misma cantidad de sentencias SQL.
            Statistics stats = emf.unwrap(SessionFactory.class).getStatistics();
            var filtro = new FiltroCuentas(EstadoCuenta.ABIERTA, TipoCuenta.PARA_LLEVAR, false);
            stats.clear();
            assertThat(listar.listar(filtro, new Paginacion(0, 1)).contenido()).hasSize(1);
            long conUna = stats.getPrepareStatementCount();

            stats.clear();
            assertThat(listar.listar(filtro, new Paginacion(0, 4)).contenido()).hasSize(4);
            long conCuatro = stats.getPrepareStatementCount();

            assertThat(conCuatro).as("pagina + count + listosDeCuentas (sin N+1)")
                    .isEqualTo(conUna)
                    .isLessThanOrEqualTo(3);
        } finally {
            clientes.forEach(this::borrarCuentasDeCliente);
        }
    }

    @Test
    void seguridadYParametrosInvalidos() {
        assertThat(llamar(HttpMethod.GET, "/api/v1/cuentas", null, null, Map.class).getStatusCode())
                .isEqualTo(HttpStatus.UNAUTHORIZED);
        assertThat(llamar(HttpMethod.GET, "/api/v1/cuentas", tokenDe("COCINA"), null, Map.class).getStatusCode())
                .isEqualTo(HttpStatus.FORBIDDEN);
        ResponseEntity<Map> invalido = llamar(HttpMethod.GET, "/api/v1/cuentas?estado=OTRO", tokenDe("MOZO"),
                null, Map.class);
        assertThat(invalido.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(invalido.getBody()).containsEntry("code", "PARAMETRO_INVALIDO");
    }
}
