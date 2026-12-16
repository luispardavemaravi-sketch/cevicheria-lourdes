package pe.cevicherialourdes.gastos;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.math.BigDecimal;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;

import pe.cevicherialourdes.support.IntegracionBase;

/** HU-22 contra PostgreSQL real (V11). */
@SuppressWarnings({"rawtypes", "unchecked"})
class GastoIT extends IntegracionBase {

    private ResponseEntity<Map> registrar(String token, Map<String, Object> cuerpo) {
        return llamar(HttpMethod.POST, "/api/v1/gastos", token, cuerpo, Map.class);
    }

    @Test
    void registra_conFechaDeHoyEnLima_yAuditoriaDelToken_hu22() {
        String nota = unico("Lenguado");
        ResponseEntity<Map> r = registrar(tokenAdmin(), Map.of("categoria", "PESCADO_MARISCOS", "monto",
                new BigDecimal("180.50"), "nota", nota, "registradoPor", 999999, "fecha", "2020-01-01"));

        assertThat(r.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        assertThat(r.getBody()).containsEntry("fecha", hoyEnLima().toString()).containsEntry("tipo", "DIARIO");
        long id = ((Number) r.getBody().get("id")).longValue();
        Map<String, Object> fila = jdbc.queryForMap(
                "SELECT tipo, fecha, mes, categoria, monto, registrado_por, registrado_en FROM gasto WHERE id = ?", id);
        assertThat(fila.get("fecha").toString()).isEqualTo(hoyEnLima().toString());
        assertThat(fila.get("mes")).isEqualTo(hoyEnLima().toString().substring(0, 7));
        assertThat((BigDecimal) fila.get("monto")).isEqualByComparingTo("180.50");
        assertThat(((Number) fila.get("registrado_por")).longValue()).isEqualTo(idAdmin());
        assertThat(fila.get("registrado_en")).isNotNull();
    }

    @Test
    void fijo_delMesEnCursoEnLima_sinFecha_hu23() {
        String nota = unico("Alquiler");
        ResponseEntity<Map> r = registrar(tokenAdmin(), Map.of("categoria", "LOCAL", "monto", new BigDecimal("1500"),
                "nota", nota, "mes", "2020-01"));

        assertThat(r.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        assertThat(r.getBody()).containsEntry("tipo", "FIJO").containsEntry("mes", hoyEnLima().toString()
                .substring(0, 7)).doesNotContainKey("fecha");
        Map<String, Object> fila = jdbc.queryForMap("SELECT tipo, fecha, mes, registrado_por FROM gasto WHERE nota = ?",
                nota);
        assertThat(fila.get("fecha")).isNull();
        assertThat(fila.get("mes")).isEqualTo(hoyEnLima().toString().substring(0, 7));
        assertThat(((Number) fila.get("registrado_por")).longValue()).isEqualTo(idAdmin());
    }

    @Test
    void mismaIdempotencyKey_unSoloGasto() {
        String nota = unico("Doble toque");
        String clave = UUID.randomUUID().toString();
        Map<String, Object> cuerpo = Map.of("categoria", "POTA", "monto", 25, "nota", nota);

        ResponseEntity<Map> primero = llamar(HttpMethod.POST, "/api/v1/gastos", tokenAdmin(), cuerpo, Map.class, clave);
        ResponseEntity<Map> reintento = llamar(HttpMethod.POST, "/api/v1/gastos", tokenAdmin(), cuerpo, Map.class,
                clave);

        assertThat(primero.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        assertThat(reintento.getHeaders().getFirst("Idempotency-Replayed")).isEqualTo("true");
        assertThat(jdbc.queryForObject("SELECT count(*) FROM gasto WHERE nota = ?", Integer.class, nota)).isEqualTo(1);
    }

    @Test
    void montoCero_400_yMozo403() {
        assertThat(registrar(tokenAdmin(), Map.of("categoria", "POTA", "monto", 0)).getStatusCode())
                .isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(registrar(tokenDe("MOZO"), Map.of("categoria", "POTA", "monto", 5)).getStatusCode())
                .isEqualTo(HttpStatus.FORBIDDEN);
    }

    /** V11: las restricciones viven tambien en la base, no solo en el enum. */
    @Test
    void checksDeV11() {
        long admin = idAdmin();
        assertThatThrownBy(() -> jdbc.update("""
                INSERT INTO gasto (tipo, fecha, mes, categoria, monto, registrado_por, registrado_en)
                VALUES ('DIARIO', current_date, to_char(current_date, 'YYYY-MM'), 'LUZ', 10, ?, now())""", admin))
                .as("categoria de FIJO en un DIARIO").isInstanceOf(DataIntegrityViolationException.class);
        assertThatThrownBy(() -> jdbc.update("""
                INSERT INTO gasto (tipo, fecha, mes, categoria, monto, registrado_por, registrado_en)
                VALUES ('DIARIO', DATE '2026-12-06', '2026-11', 'POTA', 10, ?, now())""", admin))
                .as("mes distinto al de la fecha").isInstanceOf(DataIntegrityViolationException.class);
        assertThatThrownBy(() -> jdbc.update("""
                INSERT INTO gasto (tipo, fecha, mes, categoria, monto)
                VALUES ('DIARIO', current_date, to_char(current_date, 'YYYY-MM'), 'POTA', 10)"""))
                .as("sin auditoria").isInstanceOf(DataIntegrityViolationException.class);
        assertThatThrownBy(() -> jdbc.update("""
                INSERT INTO gasto (tipo, fecha, mes, categoria, monto, registrado_por, registrado_en)
                VALUES ('DIARIO', current_date, to_char(current_date, 'YYYY-MM'), 'POTA', 0, ?, now())""", admin))
                .as("monto 0").isInstanceOf(DataIntegrityViolationException.class);
        assertThatThrownBy(() -> jdbc.update("""
                INSERT INTO gasto (tipo, fecha, mes, categoria, monto, registrado_por, registrado_en)
                VALUES ('FIJO', current_date, to_char(current_date, 'YYYY-MM'), 'LUZ', 10, ?, now())""", admin))
                .as("un FIJO no lleva fecha").isInstanceOf(DataIntegrityViolationException.class);
        assertThatThrownBy(() -> jdbc.update("""
                INSERT INTO gasto (tipo, mes, categoria, monto, registrado_por, registrado_en)
                VALUES ('FIJO', '2026-12', 'POTA', 10, ?, now())""", admin))
                .as("categoria diaria en un FIJO").isInstanceOf(DataIntegrityViolationException.class);
    }

    @Test
    void listarYAnularGasto_excluyeDeGananciaMesYRestauraDiaSinGasto_hu33() {
        String nota = unico("Compra anulable");
        ResponseEntity<Map> creado = registrar(tokenAdmin(),
                Map.of("categoria", "POTA", "monto", new BigDecimal("77.50"), "nota", nota));
        assertThat(creado.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        long id = ((Number) creado.getBody().get("id")).longValue();
        String mesActual = hoyEnLima().toString().substring(0, 7);

        // Aparece en GET /gastos activo
        ResponseEntity<Map> listado = llamar(HttpMethod.GET,
                "/api/v1/gastos?mes=" + mesActual + "&tipo=DIARIO&size=100", tokenAdmin(), null, Map.class);
        assertThat(listado.getStatusCode()).isEqualTo(HttpStatus.OK);
        var contenido = (java.util.List<Map<String, Object>>) listado.getBody().get("contenido");
        assertThat(contenido).anyMatch(g -> ((Number) g.get("id")).longValue() == id);

        BigDecimal diariosAntes = new BigDecimal(
                llamar(HttpMethod.GET, "/api/v1/reportes/ganancia-mes?mes=" + mesActual, tokenAdmin(), null, Map.class)
                        .getBody().get("gastosDiarios").toString());

        // Anular logicamente
        ResponseEntity<Map> anulado = llamar(HttpMethod.DELETE, "/api/v1/gastos/" + id, tokenAdmin(),
                Map.of("motivo", "Registro duplicado"), Map.class);
        assertThat(anulado.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(anulado.getBody())
                .containsEntry("anulado", true)
                .containsEntry("motivoAnulacion", "Registro duplicado");

        // Re-anular -> 409 GASTO_YA_ANULADO
        ResponseEntity<Map> repetido = llamar(HttpMethod.DELETE, "/api/v1/gastos/" + id, tokenAdmin(),
                Map.of("motivo", "Otra vez"), Map.class);
        assertThat(repetido.getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
        assertThat(repetido.getBody()).containsEntry("code", "GASTO_YA_ANULADO");

        // Desaparece de GET /gastos por defecto, pero aparece con incluirAnulados=true
        var soloActivos = (java.util.List<Map<String, Object>>) llamar(HttpMethod.GET,
                "/api/v1/gastos?mes=" + mesActual + "&size=100", tokenAdmin(), null, Map.class)
                .getBody().get("contenido");
        assertThat(soloActivos).noneMatch(g -> ((Number) g.get("id")).longValue() == id);

        var conAnulados = (java.util.List<Map<String, Object>>) llamar(HttpMethod.GET,
                "/api/v1/gastos?mes=" + mesActual + "&incluirAnulados=true&size=100", tokenAdmin(), null, Map.class)
                .getBody().get("contenido");
        assertThat(conAnulados).anyMatch(g -> ((Number) g.get("id")).longValue() == id
                && Boolean.TRUE.equals(g.get("anulado")));

        // Ganancia del mes descuenta el gasto anulado
        BigDecimal diariosDespues = new BigDecimal(
                llamar(HttpMethod.GET, "/api/v1/reportes/ganancia-mes?mes=" + mesActual, tokenAdmin(), null, Map.class)
                        .getBody().get("gastosDiarios").toString());
        assertThat(diariosAntes.subtract(diariosDespues)).isEqualByComparingTo("77.50");

        // Gasto de mes anterior -> 409 GASTO_MES_CERRADO
        long idPasado = jdbc.queryForObject("""
                INSERT INTO gasto (tipo, mes, categoria, monto, nota, registrado_por, registrado_en)
                VALUES ('FIJO', '2025-01', 'LUZ', 100.00, ?, ?, now()) RETURNING id""",
                Long.class, unico("Mes pasado"), idAdmin());
        ResponseEntity<Map> cerrado = llamar(HttpMethod.DELETE, "/api/v1/gastos/" + idPasado, tokenAdmin(),
                Map.of("motivo", "Intento tardio"), Map.class);
        assertThat(cerrado.getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
        assertThat(cerrado.getBody()).containsEntry("code", "GASTO_MES_CERRADO");
    }
}
