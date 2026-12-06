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
import java.util.List;
import java.util.Map;
import java.util.Optional;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import pe.cevicherialourdes.caja.domain.model.Caja;
import pe.cevicherialourdes.caja.domain.model.CuentasSinCobrar;
import pe.cevicherialourdes.caja.domain.model.EstadoCaja;
import pe.cevicherialourdes.caja.domain.model.MetodoPago;
import pe.cevicherialourdes.caja.domain.model.VentasPorMetodo;
import pe.cevicherialourdes.caja.domain.port.out.CajaRepositorio;
import pe.cevicherialourdes.caja.domain.port.out.CuentasPorCobrar;
import pe.cevicherialourdes.caja.domain.port.out.PagoRepositorio;
import pe.cevicherialourdes.shared.domain.exception.RecursoNoEncontradoException;
import pe.cevicherialourdes.shared.domain.model.Dinero;

@ExtendWith(MockitoExtension.class)
class CerrarCajaServiceTest {

    private static final Instant AHORA = Instant.parse("2026-12-06T20:10:00Z");
    private static final LocalDate HOY = LocalDate.of(2026, 12, 6);
    private static final VentasPorMetodo VENTAS = VentasPorMetodo.de(Map.of(
            MetodoPago.EFECTIVO, Dinero.de("30.00"), MetodoPago.YAPE, Dinero.de("15.00")));

    @Mock CajaRepositorio cajas;
    @Mock PagoRepositorio pagos;
    @Mock CuentasPorCobrar cuentas;

    private CerrarCajaService servicio() {
        return new CerrarCajaService(cajas, pagos, cuentas, Clock.fixed(AHORA, ZoneId.of("America/Lima")));
    }

    private void cajaAbierta() {
        when(cajas.buscarParaCerrar(7L)).thenReturn(Optional.of(Caja.reconstituir(7L, HOY, Dinero.de("50.00"),
                EstadoCaja.ABIERTA, 1L, AHORA.minusSeconds(3600), null, null)));
    }

    @Test
    void cierra_conVentasEsperadoYDiferencia_conElUsuarioYLaHoraDelClock() {
        cajaAbierta();
        when(pagos.ventasDeCaja(7L)).thenReturn(VENTAS);
        when(cuentas.sinCobrar()).thenReturn(CuentasSinCobrar.NINGUNA);
        when(cajas.guardarCierre(any())).thenAnswer(i -> i.getArgument(0));

        var r = servicio().cerrar(7L, Dinero.de("78.00"), "Faltan 2 soles", 4L);

        assertThat(r.ventas()).isEqualTo(VENTAS);
        assertThat(r.efectivoEsperado()).isEqualTo(Dinero.de("80.00"));
        assertThat(r.caja().getDiferencia()).isEqualTo(Dinero.de("-2.00"));
        assertThat(r.caja().getCerradaPor()).isEqualTo(4L);
        assertThat(r.caja().getCerradaEn()).isEqualTo(AHORA);
        verify(cajas).guardarCierre(r.caja());
    }

    @Test
    void inexistente_404_sinConsultarNada() {
        when(cajas.buscarParaCerrar(99L)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> servicio().cerrar(99L, Dinero.de("1"), null, 1L))
                .isInstanceOf(RecursoNoEncontradoException.class)
                .hasFieldOrPropertyWithValue("codigo", "CAJA_NO_ENCONTRADA");
        verifyNoInteractions(pagos, cuentas);
    }

    @Test
    void conCuentasAbiertas_409_noGuarda() {
        cajaAbierta();
        when(pagos.ventasDeCaja(7L)).thenReturn(VENTAS);
        when(cuentas.sinCobrar()).thenReturn(new CuentasSinCobrar(1, List.of(new CuentasSinCobrar.CuentaSinCobrar(
                30L, "PARA_LLEVAR", null, "Rosa", new java.math.BigDecimal("15.00"), AHORA))));

        assertThatThrownBy(() -> servicio().cerrar(7L, Dinero.de("80.00"), null, 1L))
                .hasFieldOrPropertyWithValue("codigo", "CUENTAS_ABIERTAS");
        verify(cajas, never()).guardarCierre(any());
    }

    @Test
    void diferenciaSinObservacion_422_noGuarda() {
        cajaAbierta();
        when(pagos.ventasDeCaja(7L)).thenReturn(VENTAS);
        when(cuentas.sinCobrar()).thenReturn(CuentasSinCobrar.NINGUNA);

        assertThatThrownBy(() -> servicio().cerrar(7L, Dinero.de("81.00"), null, 1L))
                .hasFieldOrPropertyWithValue("codigo", "OBSERVACION_REQUERIDA");
        verify(cajas, never()).guardarCierre(any());
    }
}
