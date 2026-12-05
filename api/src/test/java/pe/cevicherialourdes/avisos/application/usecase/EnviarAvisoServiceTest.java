package pe.cevicherialourdes.avisos.application.usecase;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.util.Optional;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import pe.cevicherialourdes.avisos.domain.model.AvisoInsumo;
import pe.cevicherialourdes.avisos.domain.model.AvisoPublicado;
import pe.cevicherialourdes.avisos.domain.model.EstadoAviso;
import pe.cevicherialourdes.avisos.domain.model.Insumo;
import pe.cevicherialourdes.avisos.domain.model.Prioridad;
import pe.cevicherialourdes.avisos.domain.port.out.AvisoRepositorio;
import pe.cevicherialourdes.avisos.domain.port.out.InsumoRepositorio;
import pe.cevicherialourdes.avisos.domain.port.out.NotificadorAvisos;
import pe.cevicherialourdes.shared.domain.exception.ConflictoNegocioException;
import pe.cevicherialourdes.shared.domain.exception.ReglaNegocioException;

@ExtendWith(MockitoExtension.class)
class EnviarAvisoServiceTest {

    private static final Instant AHORA = Instant.parse("2026-12-06T15:30:00Z");

    @Mock InsumoRepositorio insumos;
    @Mock AvisoRepositorio avisos;
    @Mock NotificadorAvisos notificador;

    private EnviarAvisoService servicio() {
        return new EnviarAvisoService(insumos, avisos, notificador, Clock.fixed(AHORA, ZoneId.of("America/Lima")));
    }

    @Test
    void enviar_guardaPendiente_yPublica() {
        when(insumos.buscarPorId(4L)).thenReturn(Optional.of(Insumo.reconstituir(4L, "Cebolla", 4, true)));
        when(avisos.buscarNoListoDe(4L)).thenReturn(Optional.empty());
        when(avisos.guardar(any())).thenAnswer(i -> {
            AvisoInsumo a = i.getArgument(0);
            return AvisoInsumo.reconstituir(70L, a.getInsumoId(), a.getInsumoNombre(), a.getCreadoPor(),
                    a.getPrioridad(), a.getEstado(), a.getCreadoEn(), null, null);
        });

        var enviado = servicio().enviar(4L, 2L, Prioridad.URGENTE);
        AvisoInsumo r = enviado.aviso();

        assertThat(enviado.escalado()).isFalse();

        assertThat(r.getId()).isEqualTo(70L);
        assertThat(r.getEstado()).isEqualTo(EstadoAviso.PENDIENTE);
        assertThat(r.getCreadoEn()).isEqualTo(AHORA);
        ArgumentCaptor<AvisoPublicado> evento = ArgumentCaptor.forClass(AvisoPublicado.class);
        verify(notificador).publicar(evento.capture());
        assertThat(evento.getValue().aviso().getId()).isEqualTo(70L);
    }

    @Test
    void insumoInexistente_422() {
        when(insumos.buscarPorId(99L)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> servicio().enviar(99L, 2L, Prioridad.NORMAL))
                .isInstanceOf(ReglaNegocioException.class)
                .hasFieldOrPropertyWithValue("codigo", "INSUMO_NO_ENCONTRADO");
        verifyNoInteractions(avisos, notificador);
    }

    @Test
    void insumoInactivo_422_sinGuardar() {
        when(insumos.buscarPorId(4L)).thenReturn(Optional.of(Insumo.reconstituir(4L, "Cebolla", 4, false)));

        assertThatThrownBy(() -> servicio().enviar(4L, 2L, Prioridad.NORMAL))
                .hasFieldOrPropertyWithValue("codigo", "INSUMO_INACTIVO");
        verifyNoInteractions(avisos, notificador);
    }

    private static AvisoInsumo existente(Prioridad prioridad, EstadoAviso estado) {
        return AvisoInsumo.reconstituir(60L, 4L, "Cebolla", 3L, prioridad, estado, AHORA.minusSeconds(120),
                estado == EstadoAviso.PREPARANDO ? AHORA.minusSeconds(60) : null, null);
    }

    private void hayUno(Prioridad prioridad, EstadoAviso estado) {
        when(insumos.buscarPorId(4L)).thenReturn(Optional.of(Insumo.reconstituir(4L, "Cebolla", 4, true)));
        when(avisos.buscarNoListoDe(4L)).thenReturn(Optional.of(existente(prioridad, estado)));
    }

    @org.junit.jupiter.params.ParameterizedTest
    @org.junit.jupiter.params.provider.CsvSource({"URGENTE,URGENTE", "URGENTE,NORMAL", "NORMAL,NORMAL"})
    void yaHayUnoNoListo_conIgualOMenorPrioridad_409_rn15(Prioridad actual, Prioridad nueva) {
        hayUno(actual, EstadoAviso.PENDIENTE);

        assertThatThrownBy(() -> servicio().enviar(4L, 2L, nueva))
                .isInstanceOf(ConflictoNegocioException.class)
                .hasFieldOrPropertyWithValue("codigo", "AVISO_YA_PENDIENTE");
        verify(avisos, never()).guardar(any());
        verify(avisos, never()).escalar(any(), any());
        verifyNoInteractions(notificador);
    }

    @org.junit.jupiter.params.ParameterizedTest
    @org.junit.jupiter.params.provider.EnumSource(value = EstadoAviso.class, names = {"PENDIENTE", "PREPARANDO"})
    void conMayorPrioridad_escalaElExistente_yRepublica_rn19(EstadoAviso estado) {
        hayUno(Prioridad.NORMAL, estado);
        when(avisos.escalar(any(), any())).thenReturn(true);

        var enviado = servicio().enviar(4L, 2L, Prioridad.URGENTE);

        assertThat(enviado.escalado()).isTrue();
        assertThat(enviado.aviso().getId()).as("el mismo aviso, no uno nuevo").isEqualTo(60L);
        assertThat(enviado.aviso().getPrioridad()).isEqualTo(Prioridad.URGENTE);
        assertThat(enviado.aviso().getEstado()).isEqualTo(estado);
        verify(avisos).escalar(enviado.aviso(), Prioridad.NORMAL);
        verify(avisos, never()).guardar(any());
        ArgumentCaptor<AvisoPublicado> evento = ArgumentCaptor.forClass(AvisoPublicado.class);
        verify(notificador).publicar(evento.capture());
        assertThat(evento.getValue().aviso().getPrioridad()).isEqualTo(Prioridad.URGENTE);
    }

    @Test
    void escaladoConcurrente_409ConflictoConcurrente_sinPublicar() {
        hayUno(Prioridad.NORMAL, EstadoAviso.PENDIENTE);
        when(avisos.escalar(any(), any())).thenReturn(false);

        assertThatThrownBy(() -> servicio().enviar(4L, 2L, Prioridad.URGENTE))
                .hasFieldOrPropertyWithValue("codigo", "CONFLICTO_CONCURRENTE");
        verifyNoInteractions(notificador);
    }
}
