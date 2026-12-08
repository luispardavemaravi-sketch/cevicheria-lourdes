package pe.cevicherialourdes.reportes.domain.model;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;

import org.junit.jupiter.api.Test;

import pe.cevicherialourdes.shared.domain.exception.ReglaNegocioException;

/** HU-26. */
class RangoFechasTest {

    private static final LocalDate HOY = LocalDate.of(2026, 12, 7);
    private static final ZoneId LIMA = ZoneId.of("America/Lima");

    @Test
    void porDefecto_delUnoDelMesAHoy() {
        assertThat(RangoFechas.de(null, null, HOY)).isEqualTo(new RangoFechas(LocalDate.of(2026, 12, 1), HOY));
    }

    @Test
    void soloHasta_desdeEsElUnoDeEseMes() {
        assertThat(RangoFechas.de(null, LocalDate.of(2026, 2, 14), HOY).desde()).isEqualTo(LocalDate.of(2026, 2, 1));
    }

    @Test
    void unDiaSolo_valido() {
        assertThat(RangoFechas.de(HOY, HOY, HOY).hasta()).isEqualTo(HOY);
    }

    @Test
    void casiUnAno_valido_unAnoCompleto_422() {
        assertThat(new RangoFechas(LocalDate.of(2026, 1, 1), LocalDate.of(2026, 12, 31))).isNotNull();
        assertThatThrownBy(() -> new RangoFechas(LocalDate.of(2025, 12, 7), HOY))
                .isInstanceOf(ReglaNegocioException.class)
                .extracting("codigo").isEqualTo("RANGO_DEMASIADO_GRANDE");
    }

    @Test
    void desdeDespuesDeHasta_422() {
        assertThatThrownBy(() -> RangoFechas.de(HOY, HOY.minusDays(1), HOY))
                .isInstanceOf(ReglaNegocioException.class).extracting("codigo").isEqualTo("RANGO_INVALIDO");
    }

    @Test
    void hastaFuturo_422() {
        assertThatThrownBy(() -> RangoFechas.de(HOY, HOY.plusDays(1), HOY))
                .isInstanceOf(ReglaNegocioException.class).extracting("codigo").isEqualTo("FECHA_FUTURA");
    }

    @Test
    void limites_sonDiasDeLima_rn14() {
        RangoFechas r = new RangoFechas(LocalDate.of(2026, 12, 1), LocalDate.of(2026, 12, 7));

        assertThat(r.inicio(LIMA)).isEqualTo(Instant.parse("2026-12-01T05:00:00Z"));
        assertThat(r.fin(LIMA)).as("exclusivo: inicio del dia siguiente")
                .isEqualTo(Instant.parse("2026-12-08T05:00:00Z"));
    }
}
