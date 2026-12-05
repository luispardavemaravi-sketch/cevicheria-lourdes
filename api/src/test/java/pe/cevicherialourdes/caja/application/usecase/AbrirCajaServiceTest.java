package pe.cevicherialourdes.caja.application.usecase;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.Optional;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import pe.cevicherialourdes.caja.domain.model.Caja;
import pe.cevicherialourdes.caja.domain.model.EstadoCaja;
import pe.cevicherialourdes.caja.domain.port.out.CajaRepositorio;
import pe.cevicherialourdes.shared.domain.exception.ConflictoNegocioException;
import pe.cevicherialourdes.shared.domain.model.Dinero;

@ExtendWith(MockitoExtension.class)
class AbrirCajaServiceTest {

    /** 23:30 del 6 en Lima = 04:30 UTC del 7: el dia operativo es el 6 (RN-14). */
    private static final Instant NOCHE = Instant.parse("2026-12-07T04:30:00Z");
    private static final LocalDate HOY_LIMA = LocalDate.of(2026, 12, 6);

    @Mock CajaRepositorio cajas;

    private AbrirCajaService servicio() {
        return new AbrirCajaService(cajas, Clock.fixed(NOCHE, ZoneId.of("America/Lima")));
    }

    @Test
    void abre_conLaFechaDeLima_rn14() {
        when(cajas.buscarPorFecha(HOY_LIMA)).thenReturn(Optional.empty());
        when(cajas.guardarNueva(any())).thenAnswer(i -> {
            Caja c = i.getArgument(0);
            return Caja.reconstituir(9L, c.getFecha(), c.getMontoInicial(), c.getEstado(), c.getAbiertaPor(),
                    c.getAbiertaEn(), null, null);
        });

        Caja r = servicio().abrir(Dinero.de("80.50"), 1L);

        assertThat(r.getId()).isEqualTo(9L);
        ArgumentCaptor<Caja> nueva = ArgumentCaptor.forClass(Caja.class);
        verify(cajas).guardarNueva(nueva.capture());
        assertThat(nueva.getValue().getFecha()).isEqualTo(HOY_LIMA);
        assertThat(nueva.getValue().getAbiertaEn()).isEqualTo(NOCHE);
        assertThat(nueva.getValue().getMontoInicial()).isEqualTo(Dinero.de("80.50"));
    }

    @Test
    void yaAbiertaHoy_409_sinGuardar() {
        when(cajas.buscarPorFecha(HOY_LIMA)).thenReturn(Optional.of(
                Caja.reconstituir(1L, HOY_LIMA, Dinero.de("50"), EstadoCaja.ABIERTA, 1L, NOCHE, null, null)));

        assertThatThrownBy(() -> servicio().abrir(Dinero.de("50"), 1L))
                .isInstanceOf(ConflictoNegocioException.class)
                .hasFieldOrPropertyWithValue("codigo", "CAJA_YA_ABIERTA");
        verify(cajas, never()).guardarNueva(any());
    }

    @Test
    void cerradaHoy_409_noSeReabre_rn11() {
        when(cajas.buscarPorFecha(HOY_LIMA)).thenReturn(Optional.of(
                Caja.reconstituir(1L, HOY_LIMA, Dinero.de("50"), EstadoCaja.CERRADA, 1L, NOCHE, 1L, NOCHE)));

        assertThatThrownBy(() -> servicio().abrir(Dinero.de("50"), 1L))
                .hasFieldOrPropertyWithValue("codigo", "CAJA_YA_CERRADA");
        verify(cajas, never()).guardarNueva(any());
    }

    @Test
    void negativo_422_sinConsultar() {
        assertThatThrownBy(() -> servicio().abrir(Dinero.de("-1"), 1L))
                .hasFieldOrPropertyWithValue("codigo", "MONTO_INICIAL_INVALIDO");
        verifyNoInteractions(cajas);
    }
}
