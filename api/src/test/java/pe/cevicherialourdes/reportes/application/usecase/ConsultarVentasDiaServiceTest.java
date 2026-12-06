package pe.cevicherialourdes.reportes.application.usecase;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import pe.cevicherialourdes.reportes.domain.model.Ventas;
import pe.cevicherialourdes.reportes.domain.port.out.ReporteVentas;
import pe.cevicherialourdes.shared.domain.exception.ReglaNegocioException;

@ExtendWith(MockitoExtension.class)
class ConsultarVentasDiaServiceTest {

    @Mock ReporteVentas reporte;

    /** 03:30Z del 7 = 22:30 del 6 en Lima. */
    private ConsultarVentasDiaService servicio() {
        return new ConsultarVentasDiaService(reporte, Clock.fixed(Instant.parse("2026-12-07T03:30:00Z"),
                ZoneId.of("America/Lima")));
    }

    @Test
    void sinFecha_esHoyEnLima_rn14() {
        when(reporte.ventas(Instant.parse("2026-12-06T05:00:00Z"), Instant.parse("2026-12-07T05:00:00Z")))
                .thenReturn(Ventas.NINGUNA);

        var r = servicio().ventasDelDia(null);

        assertThat(r.fecha()).isEqualTo(LocalDate.of(2026, 12, 6));
        assertThat(r.ventas()).isSameAs(Ventas.NINGUNA);
    }

    @Test
    void fechaPasada_usaEseDia() {
        when(reporte.ventas(Instant.parse("2026-11-30T05:00:00Z"), Instant.parse("2026-12-01T05:00:00Z")))
                .thenReturn(Ventas.NINGUNA);

        assertThat(servicio().ventasDelDia(LocalDate.of(2026, 11, 30)).fecha()).isEqualTo(LocalDate.of(2026, 11, 30));
    }

    @Test
    void fechaFutura_422() {
        assertThatThrownBy(() -> servicio().ventasDelDia(LocalDate.of(2026, 12, 7)))
                .isInstanceOf(ReglaNegocioException.class)
                .hasFieldOrPropertyWithValue("codigo", "FECHA_FUTURA");
        verifyNoInteractions(reporte);
    }
}
