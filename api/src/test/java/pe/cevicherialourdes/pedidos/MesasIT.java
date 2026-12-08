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
import pe.cevicherialourdes.pedidos.domain.port.in.ConsultarMesasUseCase;
import pe.cevicherialourdes.support.IntegracionBase;

/** HU-11 contra PostgreSQL real. Usa las mesas 11 a 13 (las libera antes y despues). */
@SuppressWarnings({"rawtypes", "unchecked"})
class MesasIT extends IntegracionBase {

    @Autowired ConsultarMesasUseCase consultar;
    @Autowired EntityManagerFactory emf;

    private Map<String, Object> pedir(String token, int mesa) {
        ResponseEntity<Map> r = llamar(HttpMethod.POST, "/api/v1/pedidos/mesa", token,
                Map.of("mesa", mesa, "items", List.of(Map.of("productoId", productoId("Ceviche de pescado"),
                        "cantidad", 1))), Map.class);
        assertThat(r.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        return r.getBody();
    }

    private static long id(Object valor) {
        return ((Number) valor).longValue();
    }

    private List<Map<String, Object>> mesas(String token) {
        ResponseEntity<List> r = llamar(HttpMethod.GET, "/api/v1/mesas", token, null, List.class);
        assertThat(r.getStatusCode()).isEqualTo(HttpStatus.OK);
        return r.getBody();
    }

    private void liberar() {
        liberarMesa(11);
        liberarMesa(12);
        liberarMesa(13);
    }

    @Test
    void lasCatorceMesas_conLibreOcupadaYPedidoListo() {
        liberar();
        String mozo = tokenDe("MOZO");
        Map<String, Object> ocupada = pedir(mozo, 11);
        Map<String, Object> conListo = pedir(mozo, 12);
        Map<String, Object> anulada = pedir(mozo, 13);

        long pedidoListo = id(((Map<String, Object>) conListo.get("pedido")).get("id"));
        assertThat(llamar(HttpMethod.PATCH, "/api/v1/pedidos/" + pedidoListo + "/estado", tokenDe("COCINA"),
                Map.of("accion", "MARCAR_LISTO"), Map.class).getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(llamar(HttpMethod.POST, "/api/v1/cuentas/" + id(anulada.get("cuentaId")) + "/anulacion",
                tokenAdmin(), Map.of("motivo", "prueba HU-11"), Map.class).getStatusCode()).isEqualTo(HttpStatus.OK);

        List<Map<String, Object>> mesas = mesas(mozo);

        assertThat(mesas).extracting(m -> id(m.get("numero")))
                .containsExactly(1L, 2L, 3L, 4L, 5L, 6L, 7L, 8L, 9L, 10L, 11L, 12L, 13L, 14L);
        assertThat(mesas.get(10)).containsEntry("estado", "OCUPADA").containsEntry("pedidosListos", 0)
                .containsEntry("cuentaId", ocupada.get("cuentaId")).containsKeys("total", "abiertaEn");
        assertThat(mesas.get(11)).containsEntry("estado", "PEDIDO_LISTO").containsEntry("pedidosListos", 1);
        assertThat(mesas.get(12)).as("RN-20: la cuenta anulada libera la mesa")
                .containsEntry("estado", "LIBRE").doesNotContainKeys("cuentaId", "total", "abiertaEn");
        liberar();
    }

    @Test
    void unaSolaConsulta_sinNMasUno() {
        liberar();
        String mozo = tokenDe("MOZO");
        pedir(mozo, 11);
        pedir(mozo, 12);
        pedir(mozo, 13);

        Statistics stats = emf.unwrap(SessionFactory.class).getStatistics();
        stats.clear();
        assertThat(consultar.mesas()).hasSize(14);

        assertThat(stats.getPrepareStatementCount()).as("las 14 mesas en una sola consulta").isEqualTo(1);
        liberar();
    }

    @Test
    void cocinaNoVeLasMesas_403() {
        assertThat(llamar(HttpMethod.GET, "/api/v1/mesas", tokenDe("COCINA"), null, Map.class).getStatusCode())
                .isEqualTo(HttpStatus.FORBIDDEN);
    }
}
