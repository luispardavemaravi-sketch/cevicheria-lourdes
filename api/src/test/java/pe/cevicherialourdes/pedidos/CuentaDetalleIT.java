package pe.cevicherialourdes.pedidos;

import static org.assertj.core.api.Assertions.assertThat;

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
import pe.cevicherialourdes.pedidos.domain.port.in.ConsultarCuentaUseCase;
import pe.cevicherialourdes.support.IntegracionBase;

/** B-01 contra PostgreSQL real. Usa la mesa 10 (la libera antes y despues). */
@SuppressWarnings({"rawtypes", "unchecked"})
class CuentaDetalleIT extends IntegracionBase {

    private static final int MESA = 10;

    @Autowired ConsultarCuentaUseCase consultar;
    @Autowired EntityManagerFactory emf;

    private static long id(Object valor) {
        return ((Number) valor).longValue();
    }

    /** Mesa 10: 2 ceviches sin camote con nota; luego una Inca Kola (nace ENTREGADO, RN-17); luego un taper. */
    private long cuentaConTresPedidos(String mozo) {
        ResponseEntity<Map> abierta = llamar(HttpMethod.POST, "/api/v1/pedidos/mesa", mozo, Map.of("mesa", MESA,
                "items", List.of(Map.of("productoId", productoId("Ceviche de pescado"), "cantidad", 2,
                        "nota", "bien picante", "sinAcompanamientos", List.of(acompanamientoId("Camote"))))),
                Map.class);
        assertThat(abierta.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        long cuentaId = id(abierta.getBody().get("cuentaId"));
        assertThat(llamar(HttpMethod.POST, "/api/v1/cuentas/" + cuentaId + "/pedidos", mozo,
                Map.of("items", List.of(Map.of("productoId", productoId("Inca Kola"),
                        "presentacionId", presentacionId("Inca Kola", "1 L"), "cantidad", 1))), Map.class)
                .getStatusCode()).isEqualTo(HttpStatus.CREATED);
        assertThat(llamar(HttpMethod.POST, "/api/v1/cuentas/" + cuentaId + "/taper", mozo, Map.of("cantidad", 1),
                Map.class).getStatusCode()).isEqualTo(HttpStatus.CREATED);
        return cuentaId;
    }

    @Test
    void detalleConPedidosEnOrdenItemsVigentesYTotalDelBackend() {
        liberarMesa(MESA);
        String mozo = tokenDe("MOZO");
        long cuentaId = cuentaConTresPedidos(mozo);

        ResponseEntity<Map> r = llamar(HttpMethod.GET, "/api/v1/cuentas/" + cuentaId, mozo, null, Map.class);

        assertThat(r.getStatusCode()).isEqualTo(HttpStatus.OK);
        Map<String, Object> cuenta = r.getBody();
        assertThat(cuenta).containsEntry("tipo", "MESA").containsEntry("mesa", MESA)
                .containsEntry("estado", "ABIERTA").containsKey("abiertaEn").doesNotContainKeys("cliente", "pagadaEn");
        List<Map<String, Object>> pedidos = (List<Map<String, Object>>) cuenta.get("pedidos");
        assertThat(pedidos).extracting(p -> p.get("estado")).containsExactly("PENDIENTE", "ENTREGADO", "ENTREGADO");
        Map<String, Object> ceviche = ((List<Map<String, Object>>) pedidos.get(0).get("items")).get(0);
        assertThat(ceviche).containsEntry("descripcion", "Ceviche de pescado").containsEntry("cantidad", 2)
                .containsEntry("nota", "bien picante");
        assertThat((List<Map<String, Object>>) ceviche.get("sinAcompanamientos"))
                .extracting(a -> a.get("nombre")).containsExactly("Camote");
        double suma = pedidos.stream().mapToDouble(p -> ((Number) p.get("subtotal")).doubleValue()).sum();
        assertThat(((Number) cuenta.get("total")).doubleValue()).as("total = suma de los subtotales")
                .isEqualTo(suma);
        liberarMesa(MESA);
    }

    @Test
    void unItemAnulado_noAparece_niSuma_rn10() {
        liberarMesa(MESA);
        String mozo = tokenDe("MOZO");
        long cuentaId = cuentaConTresPedidos(mozo);
        Map<String, Object> antes = llamar(HttpMethod.GET, "/api/v1/cuentas/" + cuentaId, mozo, null, Map.class)
                .getBody();
        Map<String, Object> bebida = ((List<Map<String, Object>>) antes.get("pedidos")).get(1);
        Map<String, Object> item = ((List<Map<String, Object>>) bebida.get("items")).get(0);
        assertThat(llamar(HttpMethod.DELETE, "/api/v1/pedidos/" + id(bebida.get("id")) + "/items/" + id(item.get("id")),
                tokenAdmin(), Map.of("motivo", "se equivoco de bebida"), Map.class).getStatusCode().is2xxSuccessful())
                .isTrue();

        Map<String, Object> despues = llamar(HttpMethod.GET, "/api/v1/cuentas/" + cuentaId, mozo, null, Map.class)
                .getBody();

        Map<String, Object> sinBebida = ((List<Map<String, Object>>) despues.get("pedidos")).get(1);
        assertThat((List<?>) sinBebida.get("items")).isEmpty();
        assertThat(((Number) despues.get("total")).doubleValue())
                .isEqualTo(((Number) antes.get("total")).doubleValue() - ((Number) item.get("importe")).doubleValue());
        liberarMesa(MESA);
    }

    @Test
    void consultasFijas_sinNMasUno() {
        liberarMesa(MESA);
        long cuentaId = cuentaConTresPedidos(tokenDe("MOZO"));

        Statistics stats = emf.unwrap(SessionFactory.class).getStatistics();
        stats.clear();
        assertThat(consultar.detalle(cuentaId).pedidos()).hasSize(3);

        assertThat(stats.getPrepareStatementCount()).as("cuenta + pedidos + lineas + acompanamientos")
                .isEqualTo(4);
        liberarMesa(MESA);
    }

    @Test
    void cuentaInexistente_404_yCocina_403() {
        ResponseEntity<Map> noExiste = llamar(HttpMethod.GET, "/api/v1/cuentas/999999", tokenDe("MOZO"), null,
                Map.class);
        assertThat(noExiste.getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);
        assertThat(noExiste.getBody()).containsEntry("code", "CUENTA_NO_ENCONTRADA");
        assertThat(llamar(HttpMethod.GET, "/api/v1/cuentas/1", tokenDe("COCINA"), null, Map.class).getStatusCode())
                .isEqualTo(HttpStatus.FORBIDDEN);
    }
}
