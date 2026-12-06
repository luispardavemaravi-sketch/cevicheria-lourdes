package pe.cevicherialourdes.gastos.application.usecase;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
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

import pe.cevicherialourdes.gastos.domain.model.CategoriaGasto;
import pe.cevicherialourdes.gastos.domain.model.Gasto;
import pe.cevicherialourdes.gastos.domain.port.out.GastoRepositorio;
import pe.cevicherialourdes.shared.domain.model.Dinero;

@ExtendWith(MockitoExtension.class)
class RegistrarGastoServiceTest {

    @Mock GastoRepositorio gastos;

    /** 03:30Z del 7 = 22:30 del 6 en Lima: el gasto es del 6 (RN-14). */
    private RegistrarGastoService servicio() {
        return new RegistrarGastoService(gastos, Clock.fixed(Instant.parse("2026-12-07T03:30:00Z"),
                ZoneId.of("America/Lima")));
    }

    @Test
    void fechaDelClockEnLima_yRegistradoPorDelParametro() {
        when(gastos.guardar(any())).thenAnswer(i -> {
            Gasto g = i.getArgument(0);
            return Gasto.reconstituir(9L, g.getCategoria(), g.getMonto(), g.getFecha(), g.getMes(), g.getNota(),
                    g.getRegistradoPor(), g.getRegistradoEn());
        });

        Gasto g = servicio().registrar(CategoriaGasto.VERDURAS, Dinero.de("42.30"), null, 1L);

        assertThat(g.getId()).isEqualTo(9L);
        assertThat(g.getFecha()).isEqualTo(LocalDate.of(2026, 12, 6));
        assertThat(g.getRegistradoEn()).isEqualTo(Instant.parse("2026-12-07T03:30:00Z"));
        assertThat(g.getRegistradoPor()).isEqualTo(1L);
    }

    /** 03:30Z del 1 de enero = 22:30 del 31 de diciembre en Lima: el gasto fijo es de diciembre (RN-14). */
    @Test
    void fijo_mesDelClockEnLima_hu23() {
        var servicio = new RegistrarGastoService(gastos, Clock.fixed(Instant.parse("2027-01-01T03:30:00Z"),
                ZoneId.of("America/Lima")));
        when(gastos.guardar(any())).thenAnswer(i -> i.getArgument(0));

        Gasto g = servicio.registrar(CategoriaGasto.LOCAL, Dinero.de("1500"), null, 1L);

        assertThat(g.getMes()).isEqualTo(java.time.YearMonth.of(2026, 12));
        assertThat(g.getFecha()).isNull();
    }

    @Test
    void montoInvalido_noGuarda() {
        assertThatThrownBy(() -> servicio().registrar(CategoriaGasto.VERDURAS, Dinero.CERO, null, 1L))
                .hasFieldOrPropertyWithValue("codigo", "MONTO_INVALIDO");
        verifyNoInteractions(gastos);
    }
}
