package pe.cevicherialourdes.cocina.application.usecase;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.when;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import pe.cevicherialourdes.cocina.domain.model.PorcionesDelDia;
import pe.cevicherialourdes.cocina.domain.model.PorcionesPlato;
import pe.cevicherialourdes.cocina.domain.port.out.PorcionesCocina;
import pe.cevicherialourdes.cocina.domain.port.out.PorcionesCocina.Totales;
import pe.cevicherialourdes.shared.domain.model.Pagina;
import pe.cevicherialourdes.shared.domain.model.Paginacion;

@ExtendWith(MockitoExtension.class)
class ConsultarPorcionesServiceTest {

    private static final ZoneId LIMA = ZoneId.of("America/Lima");

    @Mock PorcionesCocina porciones;

    /** 2026-12-07 03:30Z son las 22:30 del 6 en Lima: el dia es el 6, no el 7 (RN-14). */
    @Test
    void elDiaEsElDeLima_de0a24h_rn14() {
        var servicio = new ConsultarPorcionesService(porciones,
                Clock.fixed(Instant.parse("2026-12-07T03:30:00Z"), LIMA));
        Instant desde = Instant.parse("2026-12-06T05:00:00Z");
        Instant hasta = Instant.parse("2026-12-07T05:00:00Z");
        Paginacion paginacion = new Paginacion(0, 50);
        var pagina = new Pagina<>(List.of(new PorcionesPlato(1L, "Ceviche de pescado", 10, 4)), 0, 50, 1);
        when(porciones.porPlato(desde, hasta, paginacion)).thenReturn(pagina);
        when(porciones.totales(desde, hasta)).thenReturn(new Totales(14, 4));

        PorcionesDelDia r = servicio.delDia(paginacion);

        assertThat(r.fecha()).isEqualTo(LocalDate.of(2026, 12, 6));
        assertThat(r.platos()).isSameAs(pagina);
        assertThat(r.totalVendidas()).isEqualTo(14);
        assertThat(r.totalPendientes()).isEqualTo(4);
        assertThat(r.totalPreparadas()).isEqualTo(10);
    }
}
