package pe.cevicherialourdes.avisos.application.usecase;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.util.Optional;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import pe.cevicherialourdes.avisos.domain.model.AvisoInsumo;
import pe.cevicherialourdes.avisos.domain.model.EstadoAviso;
import pe.cevicherialourdes.avisos.domain.model.Prioridad;
import pe.cevicherialourdes.avisos.domain.port.out.AvisoRepositorio;
import pe.cevicherialourdes.avisos.domain.port.out.NotificadorAvisos;
import pe.cevicherialourdes.shared.domain.exception.ConflictoNegocioException;
import pe.cevicherialourdes.shared.domain.exception.RecursoNoEncontradoException;

@ExtendWith(MockitoExtension.class)
class AtenderAvisoServiceTest {

    private static final Instant AHORA = Instant.parse("2026-12-06T15:30:00Z");

    @Mock AvisoRepositorio avisos;
    @Mock NotificadorAvisos notificador;

    private AtenderAvisoService servicio() {
        return new AtenderAvisoService(avisos, notificador, Clock.fixed(AHORA, ZoneId.of("America/Lima")));
    }

    private static AvisoInsumo pendiente() {
        return AvisoInsumo.reconstituir(70L, 4L, "Cebolla", 2L, Prioridad.NORMAL, EstadoAviso.PENDIENTE,
                AHORA.minusSeconds(300), null, null);
    }

    @Test
    void avanzar_guardaComparandoElEstadoLeido_yPublica() {
        when(avisos.buscarPorId(70L)).thenReturn(Optional.of(pendiente()));
        when(avisos.actualizarEstado(any(), any())).thenReturn(true);

        AvisoInsumo r = servicio().avanzar(70L, EstadoAviso.PREPARANDO);

        assertThat(r.getEstado()).isEqualTo(EstadoAviso.PREPARANDO);
        assertThat(r.getPreparandoEn()).isEqualTo(AHORA);
        verify(avisos).actualizarEstado(r, EstadoAviso.PENDIENTE);
        verify(notificador).publicar(any());
    }

    @Test
    void otroLoCambioEnMedio_409ConflictoConcurrente_sinPublicar() {
        when(avisos.buscarPorId(70L)).thenReturn(Optional.of(pendiente()));
        when(avisos.actualizarEstado(any(), any())).thenReturn(false);

        assertThatThrownBy(() -> servicio().avanzar(70L, EstadoAviso.PREPARANDO))
                .isInstanceOf(ConflictoNegocioException.class)
                .hasFieldOrPropertyWithValue("codigo", "CONFLICTO_CONCURRENTE");
        verifyNoInteractions(notificador);
    }

    @Test
    void transicionInvalida_409_sinGuardar() {
        when(avisos.buscarPorId(70L)).thenReturn(Optional.of(pendiente()));

        assertThatThrownBy(() -> servicio().avanzar(70L, EstadoAviso.LISTO))
                .hasFieldOrPropertyWithValue("codigo", "AVISO_TRANSICION_INVALIDA");
        verify(avisos, org.mockito.Mockito.never()).actualizarEstado(any(), any());
        verifyNoInteractions(notificador);
    }

    @Test
    void inexistente_404() {
        when(avisos.buscarPorId(99L)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> servicio().avanzar(99L, EstadoAviso.PREPARANDO))
                .isInstanceOf(RecursoNoEncontradoException.class)
                .hasFieldOrPropertyWithValue("codigo", "AVISO_NO_ENCONTRADO");
    }
}
