package pe.cevicherialourdes.caja.application.usecase;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.Map;
import java.util.Optional;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import pe.cevicherialourdes.caja.domain.model.Caja;
import pe.cevicherialourdes.caja.domain.model.EstadoCaja;
import pe.cevicherialourdes.caja.domain.model.MetodoPago;
import pe.cevicherialourdes.caja.domain.model.VentasPorMetodo;
import pe.cevicherialourdes.caja.domain.port.in.ConsultarCajaActualUseCase.CajaActual;
import pe.cevicherialourdes.caja.domain.port.out.CajaRepositorio;
import pe.cevicherialourdes.caja.domain.port.out.PagoRepositorio;
import pe.cevicherialourdes.shared.domain.exception.RecursoNoEncontradoException;
import pe.cevicherialourdes.shared.domain.model.Dinero;

@ExtendWith(MockitoExtension.class)
class ConsultarCajaActualServiceTest {

    /** 23:30 del 6 en Lima = 04:30 UTC del 7: el dia operativo es el 6 (RN-14). */
    private static final Instant NOCHE = Instant.parse("2026-12-07T04:30:00Z");
    private static final LocalDate HOY_LIMA = LocalDate.of(2026, 12, 6);

    @Mock CajaRepositorio cajas;
    @Mock PagoRepositorio pagos;

    private ConsultarCajaActualService servicio() {
        return new ConsultarCajaActualService(cajas, pagos, Clock.fixed(NOCHE, ZoneId.of("America/Lima")));
    }

    @Test
    void cajaAbierta_devuelveDetalleYVentasDelDiaDeLima_rn14() {
        Caja abierta = Caja.reconstituir(5L, HOY_LIMA, Dinero.de("50.00"), EstadoCaja.ABIERTA, 1L,
                NOCHE.minusSeconds(3600), null, null);
        VentasPorMetodo ventas = VentasPorMetodo.de(Map.of(MetodoPago.EFECTIVO, Dinero.de("30.00"),
                MetodoPago.YAPE, Dinero.de("20.00")));
        when(cajas.buscarPorFecha(HOY_LIMA)).thenReturn(Optional.of(abierta));
        when(pagos.ventasDeCaja(5L)).thenReturn(ventas);

        CajaActual actual = servicio().actual();

        verify(cajas).buscarPorFecha(HOY_LIMA);
        assertThat(actual.caja()).isSameAs(abierta);
        assertThat(actual.ventas().total()).isEqualTo(Dinero.de("50.00"));
        assertThat(actual.efectivoEsperado()).isEqualTo(Dinero.de("80.00"));
    }

    @Test
    void sinCajaHoy_404_sinConsultarPagos() {
        when(cajas.buscarPorFecha(HOY_LIMA)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> servicio().actual())
                .isInstanceOf(RecursoNoEncontradoException.class)
                .hasFieldOrPropertyWithValue("codigo", "CAJA_NO_ABIERTA");
        verifyNoInteractions(pagos);
    }

    @Test
    void cajaDeHoyCerrada_404_sinConsultarPagos() {
        Caja cerrada = Caja.reconstituir(5L, HOY_LIMA, Dinero.de("50.00"), EstadoCaja.CERRADA, 1L,
                NOCHE.minusSeconds(7200), 1L, NOCHE, Dinero.de("50.00"), Dinero.CERO, null);
        when(cajas.buscarPorFecha(HOY_LIMA)).thenReturn(Optional.of(cerrada));

        assertThatThrownBy(() -> servicio().actual())
                .isInstanceOf(RecursoNoEncontradoException.class)
                .hasFieldOrPropertyWithValue("codigo", "CAJA_NO_ABIERTA");
        verifyNoInteractions(pagos);
    }
}
