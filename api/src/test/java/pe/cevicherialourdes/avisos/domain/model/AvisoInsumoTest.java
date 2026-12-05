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

    private static AvisoInsumo existente(Prioridad prioridad) {
        return AvisoInsumo.reconstituir(70L, 4L, "Cebolla", 2L, prioridad, EstadoAviso.PREPARANDO, AHORA,
                AHORA.plusSeconds(30), null);
    }

    @Test
    void escalarA_mayorPrioridad_soloCambiaLaPrioridad_rn19() {
        AvisoInsumo aviso = existente(Prioridad.NORMAL);

        aviso.escalarA(Prioridad.URGENTE);

        assertThat(aviso.getPrioridad()).isEqualTo(Prioridad.URGENTE);
        assertThat(aviso.getEstado()).isEqualTo(EstadoAviso.PREPARANDO);
        assertThat(aviso.getPreparandoEn()).isEqualTo(AHORA.plusSeconds(30));
    }

    @Test
    void escalarA_igualOMenor_409() {
        assertThatThrownBy(() -> existente(Prioridad.URGENTE).escalarA(Prioridad.URGENTE))
                .isInstanceOf(pe.cevicherialourdes.shared.domain.exception.ConflictoNegocioException.class)
                .hasFieldOrPropertyWithValue("codigo", "AVISO_YA_PENDIENTE");
        assertThatThrownBy(() -> existente(Prioridad.URGENTE).escalarA(Prioridad.NORMAL))
                .hasFieldOrPropertyWithValue("codigo", "AVISO_YA_PENDIENTE");
        assertThatThrownBy(() -> existente(Prioridad.NORMAL).escalarA(Prioridad.NORMAL))
                .hasFieldOrPropertyWithValue("codigo", "AVISO_YA_PENDIENTE");
    }

    @Test
    void prioridad_orden() {
        assertThat(Prioridad.URGENTE.esMayorQue(Prioridad.NORMAL)).isTrue();
        assertThat(Prioridad.NORMAL.esMayorQue(Prioridad.URGENTE)).isFalse();
        assertThat(Prioridad.URGENTE.esMayorQue(Prioridad.URGENTE)).isFalse();
    }

    @Test
    void insumoDesactivado_422() {
        assertThatThrownBy(() -> AvisoInsumo.nuevo(Insumo.reconstituir(4L, "Cebolla", 4, false), 2L,
                Prioridad.NORMAL, AHORA))
                .isInstanceOf(ReglaNegocioException.class)
                .hasFieldOrPropertyWithValue("codigo", "INSUMO_INACTIVO");
    }
}
