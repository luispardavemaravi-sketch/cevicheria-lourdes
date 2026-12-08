package pe.cevicherialourdes.reportes;

import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.util.List;
import java.util.Map;

import org.hibernate.SessionFactory;
import org.hibernate.stat.Statistics;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;

import jakarta.persistence.EntityManagerFactory;
import pe.cevicherialourdes.reportes.domain.port.in.ConsultarRankingUseCase;
import pe.cevicherialourdes.shared.domain.model.Paginacion;
import pe.cevicherialourdes.support.IntegracionBase;

/**
 * HU-26 contra PostgreSQL real. La base es compartida: las cuentas se dan por pagadas (en la base) en un dia pasado
 * que ninguna otra IT usa, y el ranking se pide solo para ese dia. Usa la mesa 9.
 */
@SuppressWarnings({"rawtypes", "unchecked"})
class RankingIT extends IntegracionBase {

    private static final int MESA = 9;
    /** Dia propio de esta prueba: las demas IT cobran "hoy". */
    private static final LocalDate DIA = hoyEnLima().minusDays(200);

    @Autowired ConsultarRankingUseCase ranking;
    @Autowired EntityManagerFactory emf;

    private String mozo;
    private String admin;

    @BeforeEach
    void preparar() {
        liberarMesa(MESA);
        mozo = tokenDe("MOZO");
        admin = tokenAdmin();
    }

    @AfterEach
    void limpiar() {
        liberarMesa(MESA);
    }

    private Map<String, Object> item(String producto, int cantidad) {
        return Map.of("productoId", productoId(producto), "cantidad", cantidad);
    }

    /** Abre la mesa con esos items; devuelve la respuesta del pedido. */
    private Map<String, Object> pedir(List<Map<String, Object>> items) {
        ResponseEntity<Map> r = llamar(HttpMethod.POST, "/api/v1/pedidos/mesa", mozo,
                Map.of("mesa", MESA, "items", items), Map.class);
        assertThat(r.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        return r.getBody();
    }

    private static long cuentaId(Map<String, Object> r) {
        return ((Number) r.get("cuentaId")).longValue();
    }

    /** Simula el cobro en la base (a las 13:00 de Lima de ese dia), asi no depende de la caja de hoy. */
    private void pagadaEl(long cuenta, LocalDate dia) {
        jdbc.update("UPDATE cuenta SET estado = 'PAGADA', pagada_en = ? WHERE id = ?",
                java.sql.Timestamp.from(ZonedDateTime.of(dia, LocalTime.of(13, 0), ZoneId.of("America/Lima"))
                        .toInstant()), cuenta);
    }

    private BigDecimal precio(String producto) {
        return jdbc.queryForObject("SELECT precio FROM producto WHERE nombre = ?", BigDecimal.class, producto);
    }

    private List<Map<String, Object>> platosDe(LocalDate desde, LocalDate hasta) {
        ResponseEntity<Map> r = llamar(HttpMethod.GET, "/api/v1/reportes/ranking?desde=" + desde + "&hasta=" + hasta,
                admin, null, Map.class);
        assertThat(r.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(r.getBody()).containsEntry("desde", desde.toString()).containsEntry("hasta", hasta.toString());
        return (List<Map<String, Object>>) ((Map<String, Object>) r.getBody().get("platos")).get("contenido");
    }

    @Test
    void soloPagadasDelRango_soloPlatos_sinAnulados_ordenadoPorPorciones() {
        // Pagada en el dia: 3 ceviches, 1 chaufa y 5 Inca Kola (bebida: no entra al ranking).
        pagadaEl(cuentaId(pedir(List.of(item("Ceviche de pescado", 3), item("Chaufa de mariscos", 1),
                Map.of("productoId", productoId("Inca Kola"), "presentacionId", presentacionId("Inca Kola",
                        "Personal"), "cantidad", 5)))), DIA);
        // Pagada en el dia: 1 chaufa y 4 ceviches anulados (RN-10: no cuentan).
        Map<String, Object> conAnulado = pedir(List.of(item("Chaufa de mariscos", 1), item("Ceviche de pescado", 4)));
        Map<String, Object> pedido = (Map<String, Object>) conAnulado.get("pedido");
        Object ceviche = ((List<Map<String, Object>>) pedido.get("items")).get(1).get("id");
        assertThat(llamar(HttpMethod.DELETE, "/api/v1/pedidos/" + pedido.get("id") + "/items/" + ceviche, admin,
                Map.of("motivo", "prueba HU-26"), Map.class).getStatusCode()).isEqualTo(HttpStatus.OK);
        pagadaEl(cuentaId(conAnulado), DIA);
        // Pagada el dia anterior: fuera del rango.
        pagadaEl(cuentaId(pedir(List.of(item("Ceviche de pescado", 9)))), DIA.minusDays(1));
        // Anulada (RN-20): no suma.
        long anulada = cuentaId(pedir(List.of(item("Chaufa de mariscos", 7))));
        assertThat(llamar(HttpMethod.POST, "/api/v1/cuentas/" + anulada + "/anulacion", admin,
                Map.of("motivo", "prueba HU-26"), Map.class).getStatusCode()).isEqualTo(HttpStatus.OK);
        // Abierta (RN-09): no suma.
        pedir(List.of(item("Chaufa de mariscos", 6)));

        List<Map<String, Object>> platos = platosDe(DIA, DIA);

        assertThat(platos).extracting(p -> p.get("nombre")).containsExactly("Ceviche de pescado", "Chaufa de mariscos");
        assertThat(platos.get(0)).containsEntry("posicion", 1).containsEntry("cantidad", 3);
        assertThat(new BigDecimal(platos.get(0).get("importe").toString()))
                .isEqualByComparingTo(precio("Ceviche de pescado").multiply(BigDecimal.valueOf(3)));
        assertThat(platos.get(1)).containsEntry("posicion", 2).containsEntry("cantidad", 2);

        assertThat(platosDe(DIA.minusDays(1), DIA)).extracting(p -> p.get("cantidad"))
                .as("con el dia anterior: 12 ceviches").containsExactly(12, 2);
    }

    @Test
    void dosConsultasPorPagina_sinNMasUno() {
        pagadaEl(cuentaId(pedir(List.of(item("Ceviche de pescado", 1), item("Chaufa de mariscos", 1)))), DIA);
        pagadaEl(cuentaId(pedir(List.of(item("Ceviche de pescado", 2)))), DIA);

        Statistics stats = emf.unwrap(SessionFactory.class).getStatistics();
        stats.clear();
        var r = ranking.ranking(DIA, DIA, new Paginacion(0, 1));

        assertThat(stats.getPrepareStatementCount()).as("total y pagina").isEqualTo(2);
        assertThat(r.platos().contenido()).singleElement().satisfies(p -> assertThat(p.posicion()).isEqualTo(1));
        assertThat(r.platos().totalElementos()).isEqualTo(2);
        assertThat(ranking.ranking(DIA, DIA, new Paginacion(1, 1)).platos().contenido().get(0).posicion())
                .as("la posicion sigue en la pagina 2").isEqualTo(2);
    }

    @Test
    void rangoDeUnAnoOFuturo_422_yMozo_403() {
        ResponseEntity<Map> largo = llamar(HttpMethod.GET, "/api/v1/reportes/ranking?desde=" + DIA.minusYears(1)
                + "&hasta=" + DIA, admin, null, Map.class);
        assertThat(largo.getStatusCode()).isEqualTo(HttpStatus.UNPROCESSABLE_ENTITY);
        assertThat(largo.getBody()).containsEntry("code", "RANGO_DEMASIADO_GRANDE");

        assertThat(llamar(HttpMethod.GET, "/api/v1/reportes/ranking?hasta=" + hoyEnLima().plusDays(1), admin, null,
                Map.class).getBody()).containsEntry("code", "FECHA_FUTURA");
        assertThat(llamar(HttpMethod.GET, "/api/v1/reportes/ranking", mozo, null, Map.class).getStatusCode())
                .isEqualTo(HttpStatus.FORBIDDEN);
    }
}
