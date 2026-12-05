package pe.cevicherialourdes.caja.domain.model;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.Instant;
import java.time.LocalDate;

import org.junit.jupiter.api.Test;

import pe.cevicherialourdes.shared.domain.exception.ReglaNegocioException;
import pe.cevicherialourdes.shared.domain.model.Dinero;

class CajaTest {

    private static final Instant AHORA = Instant.parse("2026-12-06T12:30:00Z");
    private static final LocalDate HOY = LocalDate.of(2026, 12, 6);

    @Test
    void abrir_quedaAbierta_conElSencillo() {
        Caja caja = Caja.abrir(HOY, Dinero.de("50.00"), 1L, AHORA);

        assertThat(caja.getEstado()).isEqualTo(EstadoCaja.ABIERTA);
        assertThat(caja.estaAbierta()).isTrue();
        assertThat(caja.getMontoInicial()).isEqualTo(Dinero.de("50.00"));
        assertThat(caja.getFecha()).isEqualTo(HOY);
        assertThat(caja.getAbiertaEn()).isEqualTo(AHORA);
        assertThat(caja.getCerradaEn()).isNull();
        assertThat(caja.getId()).isNull();
    }

    @Test
    void abrir_conCero_sePermite() {
        assertThat(Caja.abrir(HOY, Dinero.CERO, 1L, AHORA).getMontoInicial()).isEqualTo(Dinero.CERO);
    }

    @Test
    void abrir_negativo_422() {
        assertThatThrownBy(() -> Caja.abrir(HOY, Dinero.de("-0.01"), 1L, AHORA))
                .isInstanceOf(ReglaNegocioException.class)
                .hasFieldOrPropertyWithValue("codigo", "MONTO_INICIAL_INVALIDO");
    }

    @Test
    void yaExiste_abierta409_cerrada409NoSeReabre() {
        Caja abierta = Caja.reconstituir(1L, HOY, Dinero.de("50"), EstadoCaja.ABIERTA, 1L, AHORA, null, null);
        Caja cerrada = Caja.reconstituir(1L, HOY, Dinero.de("50"), EstadoCaja.CERRADA, 1L, AHORA, 1L, AHORA.plusSeconds(60));

        assertThat(abierta.yaExiste()).hasFieldOrPropertyWithValue("codigo", "CAJA_YA_ABIERTA");
        assertThat(cerrada.yaExiste()).hasFieldOrPropertyWithValue("codigo", "CAJA_YA_CERRADA");
        assertThat(cerrada.estaAbierta()).isFalse();
    }
}
