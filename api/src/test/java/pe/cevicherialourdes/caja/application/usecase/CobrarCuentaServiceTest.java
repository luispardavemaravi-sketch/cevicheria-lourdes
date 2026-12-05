package pe.cevicherialourdes.caja.application.usecase;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.inOrder;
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
import org.mockito.InOrder;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import pe.cevicherialourdes.caja.domain.model.Caja;
import pe.cevicherialourdes.caja.domain.model.CuentaPorCobrar;
import pe.cevicherialourdes.caja.domain.model.EstadoCaja;
import pe.cevicherialourdes.caja.domain.model.MetodoPago;
import pe.cevicherialourdes.caja.domain.model.Pago;
import pe.cevicherialourdes.caja.domain.port.out.CajaRepositorio;
import pe.cevicherialourdes.caja.domain.port.out.CuentasPorCobrar;
import pe.cevicherialourdes.caja.domain.port.out.PagoRepositorio;
import pe.cevicherialourdes.shared.domain.exception.ConflictoNegocioException;
import pe.cevicherialourdes.shared.domain.model.Dinero;

@ExtendWith(MockitoExtension.class)
class CobrarCuentaServiceTest {

    private static final Instant AHORA = Instant.parse("2026-12-06T20:40:00Z");
    private static final LocalDate HOY = LocalDate.of(2026, 12, 6);
    private static final CuentaPorCobrar CUENTA = new CuentaPorCobrar(20L, 5, null, Dinero.de("45.00"), 3L);

    @Mock CajaRepositorio cajas;
    @Mock CuentasPorCobrar cuentas;
    @Mock PagoRepositorio pagos;

    private CobrarCuentaService servicio() {
        return new CobrarCuentaService(cajas, cuentas, pagos, Clock.fixed(AHORA, ZoneId.of("America/Lima")));
    }

    private void cajaHoy(EstadoCaja estado) {
        when(cajas.buscarPorFechaParaCobrar(HOY)).thenReturn(Optional.of(Caja.reconstituir(7L, HOY, Dinero.de("50"), estado,
                1L, AHORA.minusSeconds(3600), estado == EstadoCaja.CERRADA ? 1L : null, estado == EstadoCaja.CERRADA ? AHORA : null)));
    }

    @Test
    void efectivo_marcaPagadaAntesDeGuardarElPago_yDevuelveElVuelto() {
        cajaHoy(EstadoCaja.ABIERTA);
        when(cuentas.buscar(20L)).thenReturn(CUENTA);
        when(pagos.guardar(any())).thenAnswer(i -> {
            Pago p = i.getArgument(0);
            return Pago.reconstituir(90L, p.getCuentaId(), p.getCajaId(), p.getMetodo(), p.getMonto(),
                    p.getRecibido(), p.getVuelto(), p.getNroOperacion(), 1L, p.getRegistradoEn());
        });

        var r = servicio().cobrar(20L, MetodoPago.EFECTIVO, Dinero.de("50.00"), null, 1L);

        assertThat(r.pago().getId()).isEqualTo(90L);
        assertThat(r.pago().getVuelto()).isEqualTo(Dinero.de("5.00"));
        assertThat(r.pago().getCajaId()).isEqualTo(7L);
        assertThat(r.cuenta()).isEqualTo(CUENTA);
        InOrder orden = inOrder(cuentas, pagos);
        orden.verify(cuentas).marcarPagada(CUENTA, AHORA);
        orden.verify(pagos).guardar(any());
    }

    @Test
    void sinCajaHoy_409_sinTocarLaCuenta_rn11() {
        when(cajas.buscarPorFechaParaCobrar(HOY)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> servicio().cobrar(20L, MetodoPago.YAPE, null, null, 1L))
                .isInstanceOf(ConflictoNegocioException.class)
                .hasFieldOrPropertyWithValue("codigo", "CAJA_NO_ABIERTA");
        verifyNoInteractions(cuentas, pagos);
    }

    @Test
    void cajaDeHoyCerrada_409_rn11() {
        cajaHoy(EstadoCaja.CERRADA);

        assertThatThrownBy(() -> servicio().cobrar(20L, MetodoPago.YAPE, null, null, 1L))
                .hasFieldOrPropertyWithValue("codigo", "CAJA_NO_ABIERTA");
        verifyNoInteractions(cuentas, pagos);
    }

    @Test
    void efectivoInsuficiente_422_sinMarcarPagada() {
        cajaHoy(EstadoCaja.ABIERTA);
        when(cuentas.buscar(20L)).thenReturn(CUENTA);

        assertThatThrownBy(() -> servicio().cobrar(20L, MetodoPago.EFECTIVO, Dinero.de("44.99"), null, 1L))
                .hasFieldOrPropertyWithValue("codigo", "EFECTIVO_INSUFICIENTE");
        verify(cuentas, never()).marcarPagada(any(), any());
        verifyNoInteractions(pagos);
    }

    @Test
    void cuentaYaPagada_409_rn09() {
        cajaHoy(EstadoCaja.ABIERTA);
        when(cuentas.buscar(20L)).thenThrow(new ConflictoNegocioException("CUENTA_PAGADA", "Pagada"));

        assertThatThrownBy(() -> servicio().cobrar(20L, MetodoPago.YAPE, null, null, 1L))
                .hasFieldOrPropertyWithValue("codigo", "CUENTA_PAGADA");
        verifyNoInteractions(pagos);
    }

    @Test
    void otroCobroGanoLaCarrera_409_sinGuardarPago() {
        cajaHoy(EstadoCaja.ABIERTA);
        when(cuentas.buscar(20L)).thenReturn(CUENTA);
        org.mockito.Mockito.doThrow(new ConflictoNegocioException("CONFLICTO_CONCURRENTE", "Cambio"))
                .when(cuentas).marcarPagada(CUENTA, AHORA);

        assertThatThrownBy(() -> servicio().cobrar(20L, MetodoPago.YAPE, null, null, 1L))
                .hasFieldOrPropertyWithValue("codigo", "CONFLICTO_CONCURRENTE");
        verifyNoInteractions(pagos);
    }
}
