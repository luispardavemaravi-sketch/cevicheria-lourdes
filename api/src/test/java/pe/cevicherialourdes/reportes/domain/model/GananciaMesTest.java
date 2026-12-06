package pe.cevicherialourdes.reportes.domain.model;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.LocalDate;
import java.time.YearMonth;
import java.util.List;

import org.junit.jupiter.api.Test;

import pe.cevicherialourdes.shared.domain.model.Dinero;

class GananciaMesTest {

    @Test
    void rn12_ventasMenosGastosDiariosMenosFijos() {
        GananciaMes g = new GananciaMes(YearMonth.of(2026, 12), Dinero.de("12500.40"), Dinero.de("6200.15"),
                Dinero.de("2300"), null);

        assertThat(g.ganancia()).isEqualTo(Dinero.de("4000.25"));
        assertThat(g.gastos()).isEqualTo(Dinero.de("8500.15"));
        assertThat(g.diasConVentasSinGasto()).isEmpty();
    }

    @Test
    void mesConPerdida_gananciaNegativa() {
        GananciaMes g = new GananciaMes(YearMonth.of(2026, 12), Dinero.de("100"), Dinero.de("80"), Dinero.de("1500"),
                List.of(new DiaSinGasto(LocalDate.of(2026, 12, 6), Dinero.de("100"))));

        assertThat(g.ganancia()).isEqualTo(Dinero.de("-1480.00"));
        assertThat(g.ganancia().esNegativo()).isTrue();
        assertThat(g.diasConVentasSinGasto()).hasSize(1);
    }
}
