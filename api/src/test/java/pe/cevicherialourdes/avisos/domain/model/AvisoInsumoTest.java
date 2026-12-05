package pe.cevicherialourdes.avisos.domain.model;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.Instant;

import org.junit.jupiter.api.Test;

import pe.cevicherialourdes.shared.domain.exception.ReglaNegocioException;

class AvisoInsumoTest {

    private static final Instant AHORA = Instant.parse("2026-12-06T15:30:00Z");

    @Test
    void nuevo_nacePendiente_conElNombreDelInsumo() {
        AvisoInsumo aviso = AvisoInsumo.nuevo(Insumo.reconstituir(4L, "Cebolla", 4, true), 2L, Prioridad.URGENTE,
                AHORA);

        assertThat(aviso.getEstado()).isEqualTo(EstadoAviso.PENDIENTE);
        assertThat(aviso.getInsumoNombre()).isEqualTo("Cebolla");
        assertThat(aviso.getPrioridad()).isEqualTo(Prioridad.URGENTE);
        assertThat(aviso.getCreadoEn()).isEqualTo(AHORA);
        assertThat(aviso.getPreparandoEn()).isNull();
        assertThat(aviso.getListoEn()).isNull();
    }

    @Test
    void insumoDesactivado_422() {
        assertThatThrownBy(() -> AvisoInsumo.nuevo(Insumo.reconstituir(4L, "Cebolla", 4, false), 2L,
                Prioridad.NORMAL, AHORA))
                .isInstanceOf(ReglaNegocioException.class)
                .hasFieldOrPropertyWithValue("codigo", "INSUMO_INACTIVO");
    }
}
