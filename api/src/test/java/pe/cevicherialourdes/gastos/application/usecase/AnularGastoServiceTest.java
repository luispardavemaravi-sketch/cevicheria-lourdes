package pe.cevicherialourdes.gastos.application.usecase;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.ZoneId;
import java.util.Optional;

import org.junit.jupiter.api.Test;

import pe.cevicherialourdes.gastos.domain.model.CategoriaGasto;
import pe.cevicherialourdes.gastos.domain.model.Gasto;
import pe.cevicherialourdes.gastos.domain.port.out.GastoRepositorio;
import pe.cevicherialourdes.shared.domain.exception.ConflictoNegocioException;
import pe.cevicherialourdes.shared.domain.exception.RecursoNoEncontradoException;
import pe.cevicherialourdes.shared.domain.model.Dinero;

class AnularGastoServiceTest {

    private static final Instant AHORA = Instant.parse("2026-12-15T18:00:00Z");
    private static final Clock CLOCK = Clock.fixed(AHORA, ZoneId.of("America/Lima"));

    private final GastoRepositorio repo = mock(GastoRepositorio.class);
    private final AnularGastoService servicio = new AnularGastoService(repo, CLOCK);

    @Test
    void anulaGastoDelMesActualConAuditoria() {
        Gasto gasto = Gasto.reconstituir(5L, CategoriaGasto.POTA, Dinero.de("50.00"),
                LocalDate.of(2026, 12, 15), YearMonth.of(2026, 12), "Pota", 1L, AHORA.minusSeconds(60));
        when(repo.buscarPorId(5L)).thenReturn(Optional.of(gasto));
        when(repo.guardar(any())).thenAnswer(inv -> inv.getArgument(0));

        Gasto res = servicio.anular(5L, "  Error de digitacion  ", 1L);

        assertThat(res.isAnulado()).isTrue();
        assertThat(res.getAnulacion().motivo()).isEqualTo("Error de digitacion");
        assertThat(res.getAnulacion().por()).isEqualTo(1L);
        assertThat(res.getAnulacion().en()).isEqualTo(AHORA);
    }

    @Test
    void inexistente_404_yMesPasado_409_yYaAnulado_409() {
        when(repo.buscarPorId(99L)).thenReturn(Optional.empty());
        assertThatThrownBy(() -> servicio.anular(99L, "Motivo", 1L))
                .isInstanceOf(RecursoNoEncontradoException.class)
                .hasFieldOrPropertyWithValue("codigo", "GASTO_NO_ENCONTRADO");

        Gasto mesPasado = Gasto.reconstituir(6L, CategoriaGasto.LUZ, Dinero.de("120.00"),
                null, YearMonth.of(2026, 11), null, 1L, AHORA.minusSeconds(86400 * 20));
        when(repo.buscarPorId(6L)).thenReturn(Optional.of(mesPasado));
        assertThatThrownBy(() -> servicio.anular(6L, "Tarde", 1L))
                .isInstanceOf(ConflictoNegocioException.class)
                .hasFieldOrPropertyWithValue("codigo", "GASTO_MES_CERRADO");

        Gasto yaAnulado = Gasto.reconstituir(7L, CategoriaGasto.POTA, Dinero.de("30.00"),
                LocalDate.of(2026, 12, 10), YearMonth.of(2026, 12), null, 1L, AHORA,
                new Gasto.Anulacion(1L, AHORA, "Previo"));
        when(repo.buscarPorId(7L)).thenReturn(Optional.of(yaAnulado));
        assertThatThrownBy(() -> servicio.anular(7L, "Otra vez", 1L))
                .isInstanceOf(ConflictoNegocioException.class)
                .hasFieldOrPropertyWithValue("codigo", "GASTO_YA_ANULADO");
    }
}
