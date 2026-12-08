package pe.cevicherialourdes.reportes.application.usecase;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;

import org.junit.jupiter.api.Test;

import pe.cevicherialourdes.reportes.domain.model.PlatoVendido;
import pe.cevicherialourdes.reportes.domain.port.out.ReporteRanking;
import pe.cevicherialourdes.shared.domain.exception.ReglaNegocioException;
import pe.cevicherialourdes.shared.domain.model.Dinero;
import pe.cevicherialourdes.shared.domain.model.Pagina;
import pe.cevicherialourdes.shared.domain.model.Paginacion;

class ConsultarRankingServiceTest {

    /** 2026-12-07 23:30 en Lima = 2026-12-08 04:30 UTC: el "hoy" debe ser el 7 (RN-14). */
    private static final Clock RELOJ = Clock.fixed(Instant.parse("2026-12-08T04:30:00Z"), ZoneId.of("America/Lima"));

    private final ReporteRanking reporte = mock(ReporteRanking.class);
    private final ConsultarRankingService service = new ConsultarRankingService(reporte, RELOJ);

    @Test
    void porDefecto_mesEnCursoHastaHoyEnLima_conLimitesEnInstantes() {
        Paginacion pag = new Paginacion(0, 20);
        Instant desde = Instant.parse("2026-12-01T05:00:00Z");
        Instant hasta = Instant.parse("2026-12-08T05:00:00Z");
        var pagina = new Pagina<>(List.of(new PlatoVendido(1, 1L, "Ceviche de pescado", 3, Dinero.de("75.00"))), 0,
                20, 1);
        when(reporte.platos(desde, hasta, pag)).thenReturn(pagina);

        var r = service.ranking(null, null, pag);

        assertThat(r.rango().desde()).isEqualTo(LocalDate.of(2026, 12, 1));
        assertThat(r.rango().hasta()).isEqualTo(LocalDate.of(2026, 12, 7));
        assertThat(r.platos()).isEqualTo(pagina);
        verify(reporte).platos(desde, hasta, pag);
    }

    @Test
    void rangoDeUnAno_422_sinConsultar() {
        assertThatThrownBy(() -> service.ranking(LocalDate.of(2025, 12, 7), LocalDate.of(2026, 12, 7),
                new Paginacion(0, 20)))
                .isInstanceOf(ReglaNegocioException.class).extracting("codigo").isEqualTo("RANGO_DEMASIADO_GRANDE");
        verifyNoInteractions(reporte);
    }
}
