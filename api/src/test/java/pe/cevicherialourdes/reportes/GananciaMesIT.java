package pe.cevicherialourdes.reportes;

import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;

import pe.cevicherialourdes.support.IntegracionBase;

/**
 * HU-25 contra PostgreSQL real. Arma marzo de 2001 directo en la base (ninguna otra prueba usa ese mes), asi los
 * valores son exactos; el mes en curso se prueba por diferencias.
 */
@SuppressWarnings({"rawtypes", "unchecked"})
class GananciaMesIT extends IntegracionBase {

    private static final String MES = "2001-03";
    private static final String CLIENTE = "IT-HU25-";

    @AfterEach
    void limpiar() {
        jdbc.update("DELETE FROM gasto WHERE mes = ?", MES);
        jdbc.update("DELETE FROM cuenta WHERE cliente_nombre LIKE ?", CLIENTE + "%");
    }

    private void cuentaPagada(String sufijo, String total, String pagadaEn) {
        jdbc.update("""
                INSERT INTO cuenta (tipo, cliente_nombre, estado, total, abierta_en, pagada_en)
                VALUES ('PARA_LLEVAR', ?, 'PAGADA', ?, CAST(? AS timestamptz) - interval '1 hour',
                        CAST(? AS timestamptz))""", CLIENTE + sufijo, new BigDecimal(total), pagadaEn, pagadaEn);
    }

    private void gasto(String tipo, String fecha, String categoria, String monto) {
        jdbc.update("""
                INSERT INTO gasto (tipo, fecha, mes, categoria, monto, registrado_por, registrado_en)
                VALUES (?, CAST(? AS date), ?, ?, ?, ?, now())""", tipo, fecha, MES, categoria, new BigDecimal(monto),
                idAdmin());
    }

    private ResponseEntity<Map> ganancia(String mes) {
        return llamar(HttpMethod.GET, "/api/v1/reportes/ganancia-mes" + (mes == null ? "" : "?mes=" + mes),
                tokenAdmin(), null, Map.class);
    }

    private static BigDecimal dec(Object v) {
        return new BigDecimal(v.toString());
    }

    @Test
    void rn12_soloPagadas_limitesDeLima_yDiasSinGasto_hu25() {
        cuentaPagada("a", "100.00", "2001-03-05T15:00:00Z");      // 5 de marzo, con gasto
        cuentaPagada("b", "50.50", "2001-03-10T15:00:00Z");       // 10 de marzo, sin gasto
        cuentaPagada("c", "20.00", "2001-03-10T18:00:00Z");       // 10 de marzo, sin gasto
        cuentaPagada("d", "30.00", "2001-04-01T04:30:00Z");       // 31 de marzo 23:30 en Lima: es de marzo
        cuentaPagada("e", "999.00", "2001-03-01T04:59:00Z");      // 28 de febrero 23:59 en Lima: no es de marzo
        jdbc.update("""
                INSERT INTO cuenta (tipo, cliente_nombre, estado, total, abierta_en)
                VALUES ('PARA_LLEVAR', ?, 'ABIERTA', 70, TIMESTAMPTZ '2001-03-12T15:00:00Z')""", CLIENTE + "f");
        jdbc.update("""
                INSERT INTO cuenta (tipo, cliente_nombre, estado, total, abierta_en, anulada_en, anulada_por,
                                    motivo_anulacion)
                VALUES ('PARA_LLEVAR', ?, 'ANULADA', 80, TIMESTAMPTZ '2001-03-12T15:00:00Z',
                        TIMESTAMPTZ '2001-03-12T16:00:00Z', ?, 'Prueba')""", CLIENTE + "g", idAdmin());
        gasto("DIARIO", "2001-03-05", "PESCADO_MARISCOS", "40.25");
        gasto("DIARIO", "2001-03-20", "POTA", "9.75");            // dia sin ventas: no aparece en la lista
        gasto("FIJO", null, "LOCAL", "150.00");

        ResponseEntity<Map> r = ganancia(MES);

        assertThat(r.getStatusCode()).isEqualTo(HttpStatus.OK);
        Map<String, Object> b = r.getBody();
        assertThat(b).containsEntry("mes", MES);
        assertThat(dec(b.get("ventas"))).as("RN-09: sin ABIERTA ni ANULADA").isEqualByComparingTo("200.50");
        assertThat(dec(b.get("gastosDiarios"))).isEqualByComparingTo("50.00");
        assertThat(dec(b.get("gastosFijos"))).isEqualByComparingTo("150.00");
        assertThat(dec(b.get("ganancia"))).as("RN-12").isEqualByComparingTo("0.50");
        List<Map<String, Object>> dias = (List<Map<String, Object>>) b.get("diasConVentasSinGasto");
        assertThat(dias).extracting(d -> d.get("fecha")).containsExactly("2001-03-10", "2001-03-31");
        assertThat(dec(dias.get(0).get("ventas"))).isEqualByComparingTo("70.50");
    }

    @Test
    void mesEnCurso_gastosRestanDeLaGanancia() {
        Map<String, Object> antes = ganancia(null).getBody();

        llamar(HttpMethod.POST, "/api/v1/gastos", tokenAdmin(), Map.of("categoria", "VERDURAS", "monto", "12.40"),
                Map.class);
        llamar(HttpMethod.POST, "/api/v1/gastos", tokenAdmin(), Map.of("categoria", "AGUA", "monto", "100"),
                Map.class);
        Map<String, Object> despues = ganancia(null).getBody();

        assertThat(despues).containsEntry("mes", hoyEnLima().toString().substring(0, 7));
        assertThat(dec(despues.get("gastosDiarios")).subtract(dec(antes.get("gastosDiarios"))))
                .isEqualByComparingTo("12.40");
        assertThat(dec(despues.get("gastosFijos")).subtract(dec(antes.get("gastosFijos"))))
                .isEqualByComparingTo("100.00");
        assertThat(dec(despues.get("ganancia")).subtract(dec(antes.get("ganancia")))).isEqualByComparingTo("-112.40");
    }

    @Test
    void mesFuturo422_mesSinNada_enCero_mozo403() {
        assertThat(ganancia(hoyEnLima().plusMonths(1).toString().substring(0, 7)).getBody())
                .containsEntry("code", "MES_FUTURO");
        Map<String, Object> vacio = ganancia("2000-02").getBody();
        assertThat(dec(vacio.get("ganancia"))).isZero();
        assertThat((List<?>) vacio.get("diasConVentasSinGasto")).isEmpty();
        assertThat(llamar(HttpMethod.GET, "/api/v1/reportes/ganancia-mes", tokenDe("MOZO"), null, Map.class)
                .getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
    }
}
