package pe.cevicherialourdes.shared.application.usecase;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.util.Optional;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import pe.cevicherialourdes.shared.domain.model.RespuestaGuardada;
import pe.cevicherialourdes.shared.domain.model.SolicitudIdempotente;
import pe.cevicherialourdes.shared.domain.port.out.SolicitudIdempotenteRepositorio;

@ExtendWith(MockitoExtension.class)
class IdempotenciaServiceTest {

    private static final Instant AHORA = Instant.parse("2026-12-06T15:30:00Z");
    private static final UUID CLAVE = UUID.fromString("0b5b3c1e-8a7d-4a51-9a52-2f1f0c4b9d11");
    private static final RespuestaGuardada CREADO = new RespuestaGuardada(201, "application/json", "{\"id\":1}");

    @Mock SolicitudIdempotenteRepositorio solicitudes;

    private IdempotenciaService servicio() {
        return new IdempotenciaService(solicitudes, Clock.fixed(AHORA, ZoneId.of("America/Lima")));
    }

    @Test
    void primeraVez_reservaEnProceso_yHayQueEjecutar() {
        when(solicitudes.buscar(CLAVE)).thenReturn(Optional.empty());
        when(solicitudes.insertarSiNoExiste(any())).thenReturn(true);

        assertThat(servicio().reservar(CLAVE, "h1")).isEmpty();

        ArgumentCaptor<SolicitudIdempotente> reserva = ArgumentCaptor.forClass(SolicitudIdempotente.class);
        verify(solicitudes).insertarSiNoExiste(reserva.capture());
        assertThat(reserva.getValue().getHuella()).isEqualTo("h1");
        assertThat(reserva.getValue().getExpiraEn()).isEqualTo(AHORA.plus(SolicitudIdempotente.VIGENCIA));
    }

    @Test
    void reintentoCompletado_devuelveLaRespuestaGuardada_sinInsertar() {
        when(solicitudes.buscar(CLAVE)).thenReturn(Optional.of(
                SolicitudIdempotente.reconstituir(CLAVE, "h1", CREADO, AHORA, AHORA.plusSeconds(60))));

        assertThat(servicio().reservar(CLAVE, "h1")).contains(CREADO);
        verify(solicitudes, never()).insertarSiNoExiste(any());
    }

    @Test
    void otraSolicitudLaReservoAlMismoTiempo_409() {
        when(solicitudes.buscar(CLAVE)).thenReturn(Optional.empty(),
                Optional.of(SolicitudIdempotente.enProceso(CLAVE, "h1", AHORA)));
        when(solicitudes.insertarSiNoExiste(any())).thenReturn(false);

        assertThatThrownBy(() -> servicio().reservar(CLAVE, "h1"))
                .hasFieldOrPropertyWithValue("codigo", "SOLICITUD_EN_PROCESO");
    }

    @Test
    void mismaClaveOtroCuerpo_422() {
        when(solicitudes.buscar(CLAVE)).thenReturn(Optional.of(
                SolicitudIdempotente.reconstituir(CLAVE, "h1", CREADO, AHORA, AHORA.plusSeconds(60))));

        assertThatThrownBy(() -> servicio().reservar(CLAVE, "otra"))
                .hasFieldOrPropertyWithValue("codigo", "IDEMPOTENCY_KEY_REUTILIZADA");
    }

    @Test
    void vencida_seBorra_yLaClaveSeVuelveAUsar() {
        when(solicitudes.buscar(CLAVE)).thenReturn(Optional.of(SolicitudIdempotente.reconstituir(CLAVE, "vieja",
                CREADO, AHORA.minusSeconds(90_000), AHORA.minusSeconds(3_600))));
        when(solicitudes.insertarSiNoExiste(any())).thenReturn(true);

        assertThat(servicio().reservar(CLAVE, "nueva")).isEmpty();
        verify(solicitudes).borrarVencidas(AHORA);
    }

    @Test
    void completarLiberarYPurgar_delegan() {
        servicio().completar(CLAVE, CREADO);
        servicio().liberar(CLAVE);
        when(solicitudes.borrarVencidas(AHORA)).thenReturn(3);

        assertThat(servicio().purgarVencidas()).isEqualTo(3);
        verify(solicitudes).completar(CLAVE, CREADO);
        verify(solicitudes).borrarEnProceso(CLAVE);
    }
}
