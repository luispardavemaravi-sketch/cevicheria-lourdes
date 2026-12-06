package pe.cevicherialourdes.reportes.application.usecase;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.ZoneId;
import java.util.List;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import pe.cevicherialourdes.reportes.domain.model.DiaSinGasto;
import pe.cevicherialourdes.reportes.domain.model.GananciaMes;
import pe.cevicherialourdes.reportes.domain.port.out.ReporteGanancia;
import pe.cevicherialourdes.reportes.domain.port.out.ReporteGanancia.GastosDelMes;
import pe.cevicherialourdes.shared.domain.model.Dinero;

@ExtendWith(MockitoExtension.class)
class ConsultarGananciaMesServiceTest {

    private static final ZoneId LIMA = ZoneId.of("America/Lima");

    @Mock ReporteGanancia reporte;

    /** 03:30Z del 1 de enero = 22:30 del 31 de diciembre en Lima: el mes en curso es diciembre (RN-14). */
    private ConsultarGananciaMesService servicio() {
        return new ConsultarGananciaMesService(reporte, Clock.fixed(Instant.parse("2027-01-01T03:30:00Z"), LIMA));
    }

    @Test
    void sinMes_esElMesEnCursoEnLima_conLimitesDeLima_rn12() {
        Instant desde = Instant.parse("2026-12-01T05:00:00Z");
        Instant hasta = Instant.parse("2027-01-01T05:00:00Z");
        when(reporte.ventas(desde, hasta)).thenReturn(Dinero.de("1000"));
        when(reporte.gastos(YearMonth.of(2026, 12))).thenReturn(new GastosDelMes(Dinero.de("300"), Dinero.de("500")));
        var dias = List.of(new DiaSinGasto(LocalDate.of(2026, 12, 6), Dinero.de("200")));
        when(reporte.diasConVentasSinGasto(desde, hasta, LIMA)).thenReturn(dias);

        GananciaMes g = servicio().gananciaDelMes(null);

        assertThat(g.mes()).isEqualTo(YearMonth.of(2026, 12));
        assertThat(g.ganancia()).isEqualTo(Dinero.de("200.00"));
        assertThat(g.diasConVentasSinGasto()).isEqualTo(dias);
    }

    @Test
    void mesFuturo_422() {
        assertThatThrownBy(() -> servicio().gananciaDelMes(YearMonth.of(2027, 1)))
                .hasFieldOrPropertyWithValue("codigo", "MES_FUTURO");
        verifyNoInteractions(reporte);
    }
}
