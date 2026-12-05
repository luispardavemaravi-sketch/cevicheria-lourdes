package pe.cevicherialourdes.shared.application.usecase;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicInteger;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InOrder;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import pe.cevicherialourdes.shared.domain.model.RespuestaGuardada;
import pe.cevicherialourdes.shared.domain.model.RespuestaHttp;
import pe.cevicherialourdes.shared.domain.model.SolicitudIdempotente;
import pe.cevicherialourdes.shared.domain.port.in.IdempotenciaUseCase.Ejecucion;
import pe.cevicherialourdes.shared.domain.port.in.IdempotenciaUseCase.Operacion;
import pe.cevicherialourdes.shared.domain.port.in.IdempotenciaUseCase.RespuestaSinExito;
import pe.cevicherialourdes.shared.domain.port.out.SolicitudIdempotenteRepositorio;

@ExtendWith(MockitoExtension.class)
class IdempotenciaServiceTest {

    private static final Instant AHORA = Instant.parse("2026-12-06T15:30:00Z");
    private static final UUID CLAVE = UUID.fromString("0b5b3c1e-8a7d-4a51-9a52-2f1f0c4b9d11");
    private static final RespuestaHttp CREADO = new RespuestaHttp(201, "application/json", "{\"id\":1}");

    @Mock SolicitudIdempotenteRepositorio solicitudes;

    private final AtomicInteger ejecuciones = new AtomicInteger();

    private IdempotenciaService servicio() {
        return new IdempotenciaService(solicitudes, Clock.fixed(AHORA, ZoneId.of("America/Lima")));
    }

    private Operacion responde(RespuestaHttp respuesta) {
        return () -> {
            ejecuciones.incrementAndGet();
            return respuesta;
        };
    }

    @Test
    void claveNueva_2xx_ejecutaYGuardaLaRespuesta_enEseOrden() {
        when(solicitudes.insertarSiNoExiste(any())).thenReturn(true);

        Ejecucion e = servicio().ejecutar(CLAVE, "h1", responde(CREADO));

        assertThat(e).isEqualTo(new Ejecucion(CREADO, false));
        assertThat(ejecuciones).hasValue(1);
        InOrder orden = inOrder(solicitudes);
        orden.verify(solicitudes).borrarSiVencida(CLAVE, AHORA);
        ArgumentCaptor<SolicitudIdempotente> reserva = ArgumentCaptor.forClass(SolicitudIdempotente.class);
        orden.verify(solicitudes).insertarSiNoExiste(reserva.capture());
        orden.verify(solicitudes).completar(CLAVE, RespuestaGuardada.de(CREADO));
        assertThat(reserva.getValue().getExpiraEn()).isEqualTo(AHORA.plus(SolicitudIdempotente.VIGENCIA));
    }

    @Test
    void sinExito_lanzaParaRevertirTodo_sinGuardar() {
        when(solicitudes.insertarSiNoExiste(any())).thenReturn(true);
        RespuestaHttp ocupada = new RespuestaHttp(409, "application/problem+json", "{\"code\":\"MESA_OCUPADA\"}");

        assertThatThrownBy(() -> servicio().ejecutar(CLAVE, "h1", responde(ocupada)))
                .isInstanceOfSatisfying(RespuestaSinExito.class, e -> assertThat(e.respuesta()).isEqualTo(ocupada));
        verify(solicitudes, never()).completar(any(), any());
    }

    /** Si guardar la respuesta falla, la excepcion sale de la transaccion: se revierte tambien la operacion. */
    @Test
    void fallaGuardarLaRespuesta_propagaParaRevertirLaOperacion() {
        when(solicitudes.insertarSiNoExiste(any())).thenReturn(true);
        doThrow(new IllegalStateException("falla")).when(solicitudes).completar(any(), any());

        assertThatThrownBy(() -> servicio().ejecutar(CLAVE, "h1", responde(CREADO)))
                .isInstanceOf(IllegalStateException.class);
        assertThat(ejecuciones).hasValue(1);
    }

    @Test
    void claveConfirmada_mismaHuella_devuelveLaGuardada_sinEjecutar() {
        when(solicitudes.insertarSiNoExiste(any())).thenReturn(false);
        when(solicitudes.buscar(CLAVE)).thenReturn(Optional.of(SolicitudIdempotente.reconstituir(CLAVE, "h1",
                RespuestaGuardada.de(CREADO), AHORA, AHORA.plusSeconds(60))));

        assertThat(servicio().ejecutar(CLAVE, "h1", responde(CREADO))).isEqualTo(new Ejecucion(CREADO, true));
        assertThat(ejecuciones).hasValue(0);
        verify(solicitudes, never()).completar(any(), any());
    }

    @Test
    void claveConfirmada_otraHuella_422_sinEjecutar() {
        when(solicitudes.insertarSiNoExiste(any())).thenReturn(false);
        when(solicitudes.buscar(CLAVE)).thenReturn(Optional.of(SolicitudIdempotente.reconstituir(CLAVE, "h1",
                RespuestaGuardada.de(CREADO), AHORA, AHORA.plusSeconds(60))));

        assertThatThrownBy(() -> servicio().ejecutar(CLAVE, "otra", responde(CREADO)))
                .hasFieldOrPropertyWithValue("codigo", "IDEMPOTENCY_KEY_REUTILIZADA");
        assertThat(ejecuciones).hasValue(0);
    }

    @Test
    void purgar_delega() {
        when(solicitudes.borrarVencidas(AHORA)).thenReturn(3);

        assertThat(servicio().purgarVencidas()).isEqualTo(3);
    }
}
