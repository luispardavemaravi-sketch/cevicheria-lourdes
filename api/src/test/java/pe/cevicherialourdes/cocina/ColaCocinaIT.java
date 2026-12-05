package pe.cevicherialourdes.cocina;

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
import pe.cevicherialourdes.cocina.domain.model.ComandaEnCola;
import pe.cevicherialourdes.cocina.domain.port.in.ConsultarColaCocinaUseCase;
import pe.cevicherialourdes.shared.domain.model.Pagina;
import pe.cevicherialourdes.shared.domain.model.Paginacion;
import pe.cevicherialourdes.support.IntegracionBase;

/** HU-14 contra PostgreSQL real. Usa las mesas 1 a 6 (las libera antes y despues). */
@SuppressWarnings({"rawtypes", "unchecked"})
class ColaCocinaIT extends IntegracionBase {

    @Autowired ConsultarColaCocinaUseCase cola;
    @Autowired EntityManagerFactory emf;

    private long pedir(String token, int mesa, List<Map<String, Object>> items) {
        ResponseEntity<Map> r = llamar(HttpMethod.POST, "/api/v1/pedidos/mesa", token,
                Map.of("mesa", mesa, "items", items), Map.class);
        assertThat(r.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        return ((Number) ((Map<String, Object>) r.getBody().get("pedido")).get("id")).longValue();
    }

    private Map<String, Object> ceviche() {
        return Map.of("productoId", productoId("Ceviche de pescado"), "cantidad", 1);
    }

    private Map<String, Object> incaKola() {
        return Map.of("productoId", productoId("Inca Kola"), "presentacionId", presentacionId("Inca Kola", "Personal"),
                "cantidad", 1);
    }

    private List<Map<String, Object>> colaDe(String token, List<Long> mios) {
        ResponseEntity<Map> r = llamar(HttpMethod.GET, "/api/v1/cocina/cola?size=100", token, null, Map.class);
        assertThat(r.getStatusCode()).isEqualTo(HttpStatus.OK);
        return ((List<Map<String, Object>>) r.getBody().get("contenido")).stream()
                .filter(c -> mios.contains(((Number) c.get("pedidoId")).longValue())).toList();
    }

    private void liberar(int... mesas) {
        for (int m : mesas) {
            liberarMesa(m);
        }
    }

    @Test
    void ordenDeLlegada_minutosDeEspera_ySoloLineasDeCocina() {
        liberar(1, 2, 3);
        String mozo = tokenDe("MOZO");
        long reciente = pedir(mozo, 1, List.of(ceviche()));
        long antiguo = pedir(mozo, 2, List.of(Map.of("productoId", productoId("Ceviche de pescado"), "cantidad", 2,
                "nota", "bien picante", "sinAcompanamientos", List.of(acompanamientoId("Cebolla"),
                        acompanamientoId("Camote"))), incaKola()));
        long soloBebida = pedir(mozo, 3, List.of(incaKola()));
        jdbc.update("UPDATE pedido SET creado_en = now() - interval '12 minutes 10 seconds' WHERE id = ?", antiguo);
        jdbc.update("UPDATE pedido SET creado_en = now() - interval '3 minutes 10 seconds' WHERE id = ?", reciente);

        List<Map<String, Object>> mias = colaDe(tokenDe("COCINA"), List.of(reciente, antiguo, soloBebida));

        assertThat(mias).extracting(c -> ((Number) c.get("pedidoId")).longValue())
                .as("RN-17: el de solo bebidas no esta; el mas antiguo primero").containsExactly(antiguo, reciente);
        assertThat(((Number) mias.get(0).get("minutosEspera")).longValue()).isBetween(12L, 13L);
        assertThat(mias.get(0)).containsEntry("mesa", 2);
        List<Map<String, Object>> items = (List<Map<String, Object>>) mias.get(0).get("items");
        assertThat(items).as("RN-06: la Inca Kola no va a cocina").singleElement().satisfies(i -> {
            assertThat(i).containsEntry("descripcion", "Ceviche de pescado").containsEntry("cantidad", 2)
                    .containsEntry("nota", "bien picante");
            assertThat((List<String>) i.get("sin")).containsExactly("Camote", "Cebolla");
        });
        liberar(1, 2, 3);
    }

    @Test
    void paraLlevar_apareceRecienAlPagarse_rn03() {
        String cliente = unico("Rosa");
        ResponseEntity<Map> r = llamar(HttpMethod.POST, "/api/v1/pedidos/para-llevar", tokenDe("MOZO"),
                Map.of("cliente", cliente, "items", List.of(ceviche())), Map.class);
        long cuentaId = ((Number) r.getBody().get("cuentaId")).longValue();
        long pedidoId = ((Number) ((Map<String, Object>) r.getBody().get("pedido")).get("id")).longValue();
        String cocina = tokenDe("COCINA");

        assertThat(colaDe(cocina, List.of(pedidoId))).as("sin pagar no entra").isEmpty();

        // Hasta HU-19 no hay endpoint de cobro: se simula el pago en la base.
        jdbc.update("UPDATE cuenta SET estado = 'PAGADA', pagada_en = now() - interval '2 minutes 5 seconds' "
                + "WHERE id = ?", cuentaId);
        List<Map<String, Object>> mias = colaDe(cocina, List.of(pedidoId));
        assertThat(mias).singleElement().satisfies(c -> {
            assertThat(c).containsEntry("cliente", cliente).doesNotContainKey("mesa");
            assertThat(((Number) c.get("minutosEspera")).longValue()).as("se cuenta desde el pago").isBetween(2L, 3L);
        });
        borrarCuentasDeCliente(cliente);
    }

    @Test
    void lineaAnulada_noAparece() {
        liberar(4);
        String mozo = tokenDe("MOZO");
        long pedido = pedir(mozo, 4, List.of(ceviche(), Map.of("productoId", productoId("Chilcano"), "cantidad", 1)));
        long adminId = jdbc.queryForObject("SELECT id FROM usuario WHERE username = ?", Long.class, ADMIN_USERNAME);
        jdbc.update("""
                UPDATE detalle_pedido SET anulado = TRUE, motivo_anulacion = 'prueba', anulado_por = ?, anulado_en = now()
                WHERE pedido_id = ? AND producto_id = ?""", adminId, pedido, productoId("Chilcano"));

        List<Map<String, Object>> items = (List<Map<String, Object>>) colaDe(tokenDe("COCINA"), List.of(pedido))
                .get(0).get("items");

        assertThat(items).extracting(i -> i.get("descripcion")).containsExactly("Ceviche de pescado");
        liberar(4);
    }

    /** Sin N+1: la cola cuesta las mismas consultas con 1 pedido que con 6, con lineas y acompanamientos quitados. */
    @Test
    void sinNMasUno_lasConsultasNoCrecenConLosPedidos() {
        liberar(1, 2, 3, 4, 5, 6);
        String mozo = tokenDe("MOZO");
        Map<String, Object> conSin = Map.of("productoId", productoId("Ceviche de pescado"), "cantidad", 1,
                "sinAcompanamientos", List.of(acompanamientoId("Cebolla")));
        pedir(mozo, 1, List.of(conSin, ceviche()));
        long conUno = consultasDeUnaPagina();

        for (int mesa = 2; mesa <= 6; mesa++) {
            pedir(mozo, mesa, List.of(conSin, Map.of("productoId", productoId("Chaufa de mariscos"), "cantidad", 2)));
        }
        long conSeis = consultasDeUnaPagina();

        assertThat(conUno).as("la medicion ve las consultas: total, pagina, lineas y acompanamientos").isEqualTo(4);
        assertThat(conSeis).as("6 pedidos, 12 lineas: mismas consultas").isEqualTo(conUno);
        liberar(1, 2, 3, 4, 5, 6);
    }

    private long consultasDeUnaPagina() {
        Statistics stats = emf.unwrap(SessionFactory.class).getStatistics();
        stats.clear();
        Pagina<ComandaEnCola> pagina = cola.cola(new Paginacion(0, 100));
        assertThat(pagina.contenido()).isNotEmpty();
        return stats.getPrepareStatementCount();
    }

    @Test
    void mozoNoVeLaCola_403() {
        assertThat(llamar(HttpMethod.GET, "/api/v1/cocina/cola", tokenDe("MOZO"), null, Map.class).getStatusCode())
                .isEqualTo(HttpStatus.FORBIDDEN);
    }
}
