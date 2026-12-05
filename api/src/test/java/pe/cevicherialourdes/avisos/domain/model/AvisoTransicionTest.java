package pe.cevicherialourdes.avisos.domain.model;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.Instant;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

import pe.cevicherialourdes.shared.domain.exception.ConflictoNegocioException;

/** HU-29: PENDIENTE -> PREPARANDO -> LISTO, un paso por vez. */
class AvisoTransicionTest {

    private static final Instant CREADO = Instant.parse("2026-12-06T15:00:00Z");
    private static final Instant AHORA = Instant.parse("2026-12-06T15:05:00Z");

    private static AvisoInsumo en(EstadoAviso estado) {
        return AvisoInsumo.reconstituir(70L, 4L, "Cebolla", 2L, Prioridad.URGENTE, estado, CREADO,
                estado == EstadoAviso.PENDIENTE ? null : CREADO.plusSeconds(60),
                estado == EstadoAviso.LISTO ? CREADO.plusSeconds(120) : null);
    }

    @Test
    void pendiente_aPreparando_guardaLaHora() {
        AvisoInsumo aviso = en(EstadoAviso.PENDIENTE);

        aviso.avanzarA(EstadoAviso.PREPARANDO, AHORA);

        assertThat(aviso.getEstado()).isEqualTo(EstadoAviso.PREPARANDO);
        assertThat(aviso.getPreparandoEn()).isEqualTo(AHORA);
        assertThat(aviso.getListoEn()).isNull();
    }

    @Test
    void preparando_aListo_guardaLaHora() {
        AvisoInsumo aviso = en(EstadoAviso.PREPARANDO);

        aviso.avanzarA(EstadoAviso.LISTO, AHORA);

        assertThat(aviso.getEstado()).isEqualTo(EstadoAviso.LISTO);
        assertThat(aviso.getListoEn()).isEqualTo(AHORA);
        assertThat(aviso.getPreparandoEn()).isEqualTo(CREADO.plusSeconds(60));
    }

    @ParameterizedTest(name = "{0} -> {1}")
    @CsvSource({"PENDIENTE,LISTO", "PENDIENTE,PENDIENTE", "PREPARANDO,PREPARANDO", "PREPARANDO,PENDIENTE",
            "LISTO,LISTO", "LISTO,PREPARANDO", "LISTO,PENDIENTE"})
    void transicionInvalida_409_sinCambios(EstadoAviso desde, EstadoAviso hacia) {
        AvisoInsumo aviso = en(desde);

        assertThatThrownBy(() -> aviso.avanzarA(hacia, AHORA))
                .isInstanceOf(ConflictoNegocioException.class)
                .hasFieldOrPropertyWithValue("codigo", "AVISO_TRANSICION_INVALIDA");
        assertThat(aviso.getEstado()).isEqualTo(desde);
    }
}
