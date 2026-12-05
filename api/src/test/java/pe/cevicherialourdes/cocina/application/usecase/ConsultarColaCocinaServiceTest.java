package pe.cevicherialourdes.cocina.application.usecase;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.when;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.util.List;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import pe.cevicherialourdes.cocina.domain.model.ComandaEnCola;
import pe.cevicherialourdes.cocina.domain.model.ComandaPendiente;
import pe.cevicherialourdes.cocina.domain.port.out.ColaCocina;
import pe.cevicherialourdes.shared.domain.model.Pagina;
import pe.cevicherialourdes.shared.domain.model.Paginacion;

@ExtendWith(MockitoExtension.class)
class ConsultarColaCocinaServiceTest {

    private static final Instant AHORA = Instant.parse("2026-12-06T15:30:00Z");

    @Mock ColaCocina cola;

    @Test
    void calculaLosMinutosConElClock_yRespetaOrdenYPaginacion() {
        var servicio = new ConsultarColaCocinaService(cola, Clock.fixed(AHORA, ZoneId.of("America/Lima")));
        var antigua = new ComandaPendiente(1L, 10L, 3, null, AHORA.minusSeconds(17 * 60), List.of());
        var reciente = new ComandaPendiente(2L, 11L, null, "Rosa", AHORA.minusSeconds(90), List.of());
        Paginacion paginacion = new Paginacion(1, 2);
        when(cola.pendientes(paginacion)).thenReturn(new Pagina<>(List.of(antigua, reciente), 1, 2, 7));

        Pagina<ComandaEnCola> r = servicio.cola(paginacion);

        assertThat(r.contenido()).extracting(ComandaEnCola::minutosEspera).containsExactly(17L, 1L);
        assertThat(r.contenido()).extracting(e -> e.comanda().pedidoId()).containsExactly(1L, 2L);
        assertThat(r.totalElementos()).isEqualTo(7);
        assertThat(r.pagina()).isEqualTo(1);
    }
}
