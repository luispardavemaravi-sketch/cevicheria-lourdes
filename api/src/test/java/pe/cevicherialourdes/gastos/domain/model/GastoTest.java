package pe.cevicherialourdes.gastos.domain.model;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.Instant;
import java.time.LocalDate;
import java.time.YearMonth;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

import pe.cevicherialourdes.shared.domain.exception.ReglaNegocioException;
import pe.cevicherialourdes.shared.domain.model.Dinero;

class GastoTest {

    private static final LocalDate HOY = LocalDate.of(2026, 12, 6);
    private static final Instant AHORA = Instant.parse("2026-12-06T15:30:00Z");

    @Test
    void diario_tomaLaFechaYElMesDeHoy_hu22() {
        Gasto g = Gasto.diario(CategoriaGasto.PESCADO_MARISCOS, Dinero.de("180.5"), "  Lenguado   del terminal ",
                HOY, 1L, AHORA);

        assertThat(g.getTipo()).isEqualTo(TipoGasto.DIARIO);
        assertThat(g.getFecha()).isEqualTo(HOY);
        assertThat(g.getMes()).isEqualTo(YearMonth.of(2026, 12));
        assertThat(g.getMonto()).isEqualTo(Dinero.de("180.50"));
        assertThat(g.getNota()).isEqualTo("Lenguado del terminal");
        assertThat(g.getRegistradoPor()).isEqualTo(1L);
        assertThat(g.getRegistradoEn()).isEqualTo(AHORA);
        assertThat(g.getId()).isNull();
    }

    @ParameterizedTest
    @ValueSource(strings = {"0", "0.00", "-1"})
    void montoNoPositivo_422(String monto) {
        assertThatThrownBy(() -> Gasto.diario(CategoriaGasto.POTA, Dinero.de(monto), null, HOY, 1L, AHORA))
                .isInstanceOf(ReglaNegocioException.class)
                .hasFieldOrPropertyWithValue("codigo", "MONTO_INVALIDO");
    }

    @Test
    void sinMonto_422() {
        assertThatThrownBy(() -> Gasto.diario(CategoriaGasto.POTA, null, null, HOY, 1L, AHORA))
                .hasFieldOrPropertyWithValue("codigo", "MONTO_INVALIDO");
    }

    @Test
    void nota_vaciaEsNull_yDeMasDe120Es422() {
        assertThat(Gasto.diario(CategoriaGasto.OTROS, Dinero.de("5"), "   ", HOY, 1L, AHORA).getNota()).isNull();
        assertThatThrownBy(() -> Gasto.diario(CategoriaGasto.OTROS, Dinero.de("5"), "x".repeat(121), HOY, 1L, AHORA))
                .hasFieldOrPropertyWithValue("codigo", "NOTA_INVALIDA");
    }

    @Test
    void todasLasCategoriasDeHu22SonDiarias() {
        assertThat(CategoriaGasto.values()).extracting(CategoriaGasto::tipo).containsOnly(TipoGasto.DIARIO);
        assertThat(CategoriaGasto.values()).extracting(Enum::name).containsExactly("PESCADO_MARISCOS", "POTA",
                "VERDURAS", "ABARROTES", "BEBIDAS", "OTROS");
    }
}
