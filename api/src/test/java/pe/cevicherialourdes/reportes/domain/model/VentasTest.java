package pe.cevicherialourdes.reportes.domain.model;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.Test;

import pe.cevicherialourdes.shared.domain.model.Dinero;

class VentasTest {

    @Test
    void porMetodo_traeTodosLosMetodos_enCeroSiNoHubo() {
        Ventas v = new Ventas(Dinero.de("30"), Map.of(MetodoCobro.YAPE, Dinero.de("30")), null, 1, 0, 1, 0);

        assertThat(v.porMetodo()).containsOnlyKeys(MetodoCobro.EFECTIVO, MetodoCobro.YAPE);
        assertThat(v.de(MetodoCobro.EFECTIVO)).isEqualTo(Dinero.CERO);
        assertThat(v.de(MetodoCobro.YAPE)).isEqualTo(Dinero.de("30.00"));
        assertThat(v.porProducto()).isEmpty();
        assertThat(Ventas.NINGUNA.total()).isEqualTo(Dinero.CERO);
        assertThat(Ventas.NINGUNA.porMetodo()).hasSize(2);
    }

    @Test
    void porProducto_esInmutable() {
        var lista = new java.util.ArrayList<VentaProducto>(List.of(new VentaProducto(1L, null, "Ceviche", "PLATO", 2,
                Dinero.de("30"))));
        Ventas v = new Ventas(Dinero.de("30"), Map.of(), lista, 1, 0, 1, 0);
        lista.clear();

        assertThat(v.porProducto()).hasSize(1);
    }

    /** RN-14: el dia de Lima va de 05:00Z a 05:00Z (UTC-5, sin horario de verano). */
    @Test
    void diaOperativo_deLima() {
        DiaOperativo d = DiaOperativo.de(LocalDate.of(2026, 12, 6), ZoneId.of("America/Lima"));

        assertThat(d.desde()).isEqualTo(Instant.parse("2026-12-06T05:00:00Z"));
        assertThat(d.hasta()).isEqualTo(Instant.parse("2026-12-07T05:00:00Z"));
    }
}
