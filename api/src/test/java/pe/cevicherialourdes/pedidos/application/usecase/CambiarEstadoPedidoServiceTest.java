package pe.cevicherialourdes.pedidos.application.usecase;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.util.List;
import java.util.Optional;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import pe.cevicherialourdes.pedidos.domain.model.Cuenta;
import pe.cevicherialourdes.pedidos.domain.model.EstadoCuenta;
import pe.cevicherialourdes.pedidos.domain.model.EstadoPedido;
import pe.cevicherialourdes.pedidos.domain.model.NumeroMesa;
import pe.cevicherialourdes.pedidos.domain.model.Pedido;
import pe.cevicherialourdes.pedidos.domain.model.TipoCuenta;
import pe.cevicherialourdes.pedidos.domain.port.out.CuentaRepositorio;
import pe.cevicherialourdes.pedidos.domain.port.out.PedidoRepositorio;
import pe.cevicherialourdes.shared.domain.exception.ConflictoNegocioException;
import pe.cevicherialourdes.shared.domain.exception.RecursoNoEncontradoException;
import pe.cevicherialourdes.shared.domain.model.Dinero;

@ExtendWith(MockitoExtension.class)
class CambiarEstadoPedidoServiceTest {

    private static final Instant AHORA = Instant.parse("2026-12-06T15:30:00Z");
    private static final Clock RELOJ = Clock.fixed(AHORA, ZoneId.of("America/Lima"));

    @Mock PedidoRepositorio pedidos;
    @Mock CuentaRepositorio cuentas;

    private CambiarEstadoPedidoService servicio() {
        return new CambiarEstadoPedidoService(pedidos, cuentas, RELOJ);
    }

    private static Pedido pedido(EstadoPedido estado, Instant listoEn) {
        return Pedido.reconstituir(50L, 20L, 2L, estado, AHORA.minusSeconds(600), listoEn, null, List.of(), 4L);
    }

    private static Cuenta cuenta(TipoCuenta tipo, EstadoCuenta estado) {
        return Cuenta.reconstituir(20L, tipo, tipo == TipoCuenta.MESA ? new NumeroMesa(5) : null,
                tipo == TipoCuenta.MESA ? null : "Rosa", estado, Dinero.de("15"), AHORA.minusSeconds(900),
                estado == EstadoCuenta.PAGADA ? 1L : 0L);
    }

    private void guardadoDevuelveLoMismo() {
        when(pedidos.actualizarEstado(any())).thenAnswer(i -> i.getArgument(0));
    }

    @Test
    void marcarListo_conLaHoraDelClock_yGuardaConLaVersionLeida() {
        when(pedidos.buscarPorId(50L)).thenReturn(Optional.of(pedido(EstadoPedido.PENDIENTE, null)));
        when(cuentas.buscarPorId(20L)).thenReturn(Optional.of(cuenta(TipoCuenta.MESA, EstadoCuenta.ABIERTA)));
        guardadoDevuelveLoMismo();

        Pedido r = servicio().marcarListo(50L);

        assertThat(r.getEstado()).isEqualTo(EstadoPedido.LISTO);
        assertThat(r.getListoEn()).isEqualTo(AHORA);
        assertThat(r.getVersion()).isEqualTo(4L);
    }

    @Test
    void marcarListo_paraLlevarPagado_sePermite() {
        when(pedidos.buscarPorId(50L)).thenReturn(Optional.of(pedido(EstadoPedido.PENDIENTE, null)));
        when(cuentas.buscarPorId(20L)).thenReturn(Optional.of(cuenta(TipoCuenta.PARA_LLEVAR, EstadoCuenta.PAGADA)));
        guardadoDevuelveLoMismo();

        assertThat(servicio().marcarListo(50L).getEstado()).isEqualTo(EstadoPedido.LISTO);
    }

    @Test
    void marcarListo_paraLlevarSinPagar_409_rn03() {
        when(pedidos.buscarPorId(50L)).thenReturn(Optional.of(pedido(EstadoPedido.PENDIENTE, null)));
        when(cuentas.buscarPorId(20L)).thenReturn(Optional.of(cuenta(TipoCuenta.PARA_LLEVAR, EstadoCuenta.ABIERTA)));

        assertThatThrownBy(() -> servicio().marcarListo(50L))
                .isInstanceOf(ConflictoNegocioException.class)
                .hasFieldOrPropertyWithValue("codigo", "PARA_LLEVAR_SIN_PAGAR");
        verify(pedidos, never()).actualizarEstado(any());
    }

    @Test
    void marcarListo_yaListo_409_sinGuardar() {
        when(pedidos.buscarPorId(50L)).thenReturn(Optional.of(pedido(EstadoPedido.LISTO, AHORA.minusSeconds(3))));
        when(cuentas.buscarPorId(20L)).thenReturn(Optional.of(cuenta(TipoCuenta.MESA, EstadoCuenta.ABIERTA)));

        assertThatThrownBy(() -> servicio().marcarListo(50L))
                .hasFieldOrPropertyWithValue("codigo", "PEDIDO_NO_PENDIENTE");
        verify(pedidos, never()).actualizarEstado(any());
    }

    @Test
    void pedidoInexistente_404() {
        when(pedidos.buscarPorId(99L)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> servicio().marcarListo(99L))
                .isInstanceOf(RecursoNoEncontradoException.class)
                .hasFieldOrPropertyWithValue("codigo", "PEDIDO_NO_ENCONTRADO");
        assertThatThrownBy(() -> servicio().deshacerListo(99L))
                .hasFieldOrPropertyWithValue("codigo", "PEDIDO_NO_ENCONTRADO");
    }

    @Test
    void deshacer_dentroDeLos10sDelClock_vuelveAPendiente() {
        when(pedidos.buscarPorId(50L)).thenReturn(Optional.of(pedido(EstadoPedido.LISTO, AHORA.minusSeconds(10))));
        guardadoDevuelveLoMismo();

        Pedido r = servicio().deshacerListo(50L);

        assertThat(r.getEstado()).isEqualTo(EstadoPedido.PENDIENTE);
        assertThat(r.getListoEn()).isNull();
    }

    @Test
    void deshacer_pasados10sSegunElClock_409_sinGuardar() {
        when(pedidos.buscarPorId(50L)).thenReturn(Optional.of(pedido(EstadoPedido.LISTO, AHORA.minusSeconds(11))));

        assertThatThrownBy(() -> servicio().deshacerListo(50L))
                .isInstanceOf(ConflictoNegocioException.class)
                .hasFieldOrPropertyWithValue("codigo", "DESHACER_EXPIRADO");
        verify(pedidos, never()).actualizarEstado(any());
    }
}
