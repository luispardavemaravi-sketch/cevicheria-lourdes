package pe.cevicherialourdes.pedidos.application.usecase;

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
import java.time.ZoneId;
import java.util.List;
import java.util.Optional;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InOrder;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import pe.cevicherialourdes.pedidos.domain.model.AvisoPedidoListo;
import pe.cevicherialourdes.pedidos.domain.model.Cuenta;
import pe.cevicherialourdes.pedidos.domain.model.EstadoCuenta;
import pe.cevicherialourdes.pedidos.domain.model.EstadoMesa;
import pe.cevicherialourdes.pedidos.domain.model.EstadoPedido;
import pe.cevicherialourdes.pedidos.domain.model.MesaEstadoCambiado;
import pe.cevicherialourdes.pedidos.domain.model.NumeroMesa;
import pe.cevicherialourdes.pedidos.domain.model.Pedido;
import pe.cevicherialourdes.pedidos.domain.model.SituacionMesa;
import pe.cevicherialourdes.pedidos.domain.model.TipoCuenta;
import pe.cevicherialourdes.pedidos.domain.port.out.CuentaRepositorio;
import pe.cevicherialourdes.pedidos.domain.port.out.NotificadorMesas;
import pe.cevicherialourdes.pedidos.domain.port.out.NotificadorPedidosListos;
import pe.cevicherialourdes.pedidos.domain.port.out.PedidoRepositorio;
import pe.cevicherialourdes.pedidos.domain.port.out.TableroMesas;
import pe.cevicherialourdes.shared.domain.exception.ConflictoNegocioException;
import pe.cevicherialourdes.shared.domain.exception.RecursoNoEncontradoException;
import pe.cevicherialourdes.shared.domain.model.Dinero;

@ExtendWith(MockitoExtension.class)
class CambiarEstadoPedidoServiceTest {

    private static final Instant AHORA = Instant.parse("2026-12-06T15:30:00Z");
    private static final Clock RELOJ = Clock.fixed(AHORA, ZoneId.of("America/Lima"));
    private static final NumeroMesa MESA = new NumeroMesa(5);

    @Mock PedidoRepositorio pedidos;
    @Mock CuentaRepositorio cuentas;
    @Mock NotificadorPedidosListos listos;
    @Mock TableroMesas tablero;
    @Mock NotificadorMesas mesas;

    private CambiarEstadoPedidoService servicio() {
        return new CambiarEstadoPedidoService(pedidos, cuentas, listos, tablero, mesas, RELOJ);
    }

    private static Pedido pedido(EstadoPedido estado, Instant listoEn) {
        return Pedido.reconstituir(50L, 20L, 2L, estado, AHORA.minusSeconds(600), listoEn, null, List.of(), 4L);
    }

    private static Cuenta cuenta(TipoCuenta tipo, EstadoCuenta estado) {
        return Cuenta.reconstituir(20L, tipo, tipo == TipoCuenta.MESA ? MESA : null,
                tipo == TipoCuenta.MESA ? null : "Rosa", estado, Dinero.de("15"), AHORA.minusSeconds(900),
                estado == EstadoCuenta.PAGADA ? 1L : 0L);
    }

    private void dado(Pedido pedido, Cuenta cuenta) {
        when(pedidos.buscarPorId(50L)).thenReturn(Optional.of(pedido));
        when(cuentas.buscarPorId(20L)).thenReturn(Optional.of(cuenta));
    }

    private void guardadoDevuelveLoMismo() {
        when(pedidos.actualizarEstado(any())).thenAnswer(i -> i.getArgument(0));
    }

    /** La mesa 5 con {@code listosAntes} pedidos LISTO antes del cambio y {@code listosDespues} despues. */
    private void mesaConListos(int listosAntes, int listosDespues) {
        when(tablero.deMesa(MESA)).thenReturn(
                SituacionMesa.ocupada(MESA, 20L, Dinero.de("15"), AHORA, listosAntes),
                SituacionMesa.ocupada(MESA, 20L, Dinero.de("15"), AHORA, listosDespues));
    }

    private static AvisoPedidoListo aviso(AvisoPedidoListo.Tipo tipo, Integer mesa, String cliente) {
        return new AvisoPedidoListo(tipo, 50L, 20L, mesa, cliente, AHORA);
    }

    @Test
    void marcarListo_conLaHoraDelClock_avisaAlMozo_yLaMesaPasaAPedidoListo() {
        dado(pedido(EstadoPedido.PENDIENTE, null), cuenta(TipoCuenta.MESA, EstadoCuenta.ABIERTA));
        guardadoDevuelveLoMismo();
        mesaConListos(0, 1);

        Pedido r = servicio().marcarListo(50L);

        assertThat(r.getEstado()).isEqualTo(EstadoPedido.LISTO);
        assertThat(r.getListoEn()).isEqualTo(AHORA);
        assertThat(r.getVersion()).isEqualTo(4L);
        InOrder orden = inOrder(tablero, pedidos, listos, mesas);
        orden.verify(tablero).deMesa(MESA);
        orden.verify(pedidos).actualizarEstado(any());
        orden.verify(listos).avisar(aviso(AvisoPedidoListo.Tipo.PEDIDO_LISTO, 5, null));
        orden.verify(mesas).estadoCambiado(new MesaEstadoCambiado(5, EstadoMesa.PEDIDO_LISTO));
    }

    @Test
    void marcarListo_conOtroPedidoYaListo_laMesaNoCambia_noSeAnuncia() {
        dado(pedido(EstadoPedido.PENDIENTE, null), cuenta(TipoCuenta.MESA, EstadoCuenta.ABIERTA));
        guardadoDevuelveLoMismo();
        mesaConListos(1, 2);

        servicio().marcarListo(50L);

        verify(listos).avisar(any());
        verifyNoInteractions(mesas);
    }

    @Test
    void marcarListo_paraLlevarPagado_avisaConElCliente_sinMesa() {
        dado(pedido(EstadoPedido.PENDIENTE, null), cuenta(TipoCuenta.PARA_LLEVAR, EstadoCuenta.PAGADA));
        guardadoDevuelveLoMismo();

        assertThat(servicio().marcarListo(50L).getEstado()).isEqualTo(EstadoPedido.LISTO);
        verify(listos).avisar(aviso(AvisoPedidoListo.Tipo.PEDIDO_LISTO, null, "Rosa"));
        verifyNoInteractions(tablero, mesas);
    }

    @Test
    void marcarListo_paraLlevarSinPagar_409_rn03_sinAvisos() {
        dado(pedido(EstadoPedido.PENDIENTE, null), cuenta(TipoCuenta.PARA_LLEVAR, EstadoCuenta.ABIERTA));

        assertThatThrownBy(() -> servicio().marcarListo(50L))
                .isInstanceOf(ConflictoNegocioException.class)
                .hasFieldOrPropertyWithValue("codigo", "PARA_LLEVAR_SIN_PAGAR");
        verify(pedidos, never()).actualizarEstado(any());
        verifyNoInteractions(listos, mesas);
    }

    @Test
    void marcarListo_yaListo_409_sinGuardar() {
        dado(pedido(EstadoPedido.LISTO, AHORA.minusSeconds(3)), cuenta(TipoCuenta.MESA, EstadoCuenta.ABIERTA));

        assertThatThrownBy(() -> servicio().marcarListo(50L))
                .hasFieldOrPropertyWithValue("codigo", "PEDIDO_NO_PENDIENTE");
        verify(pedidos, never()).actualizarEstado(any());
        verifyNoInteractions(listos, mesas);
    }

    @Test
    void pedidoInexistente_404() {
        when(pedidos.buscarPorId(99L)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> servicio().marcarListo(99L))
                .isInstanceOf(RecursoNoEncontradoException.class)
                .hasFieldOrPropertyWithValue("codigo", "PEDIDO_NO_ENCONTRADO");
        assertThatThrownBy(() -> servicio().deshacerListo(99L))
                .hasFieldOrPropertyWithValue("codigo", "PEDIDO_NO_ENCONTRADO");
        assertThatThrownBy(() -> servicio().marcarEntregado(99L))
                .hasFieldOrPropertyWithValue("codigo", "PEDIDO_NO_ENCONTRADO");
    }

    @Test
    void deshacer_dentroDeLos10s_publicaListoDeshecho_yLaMesaVuelveAOcupada() {
        dado(pedido(EstadoPedido.LISTO, AHORA.minusSeconds(10)), cuenta(TipoCuenta.MESA, EstadoCuenta.ABIERTA));
        guardadoDevuelveLoMismo();
        mesaConListos(1, 0);

        Pedido r = servicio().deshacerListo(50L);

        assertThat(r.getEstado()).isEqualTo(EstadoPedido.PENDIENTE);
        assertThat(r.getListoEn()).isNull();
        verify(listos).avisar(aviso(AvisoPedidoListo.Tipo.PEDIDO_LISTO_DESHECHO, 5, null));
        verify(mesas).estadoCambiado(new MesaEstadoCambiado(5, EstadoMesa.OCUPADA));
    }

    @Test
    void deshacer_pasados10sSegunElClock_409_sinGuardarNiAvisar() {
        dado(pedido(EstadoPedido.LISTO, AHORA.minusSeconds(11)), cuenta(TipoCuenta.MESA, EstadoCuenta.ABIERTA));

        assertThatThrownBy(() -> servicio().deshacerListo(50L))
                .isInstanceOf(ConflictoNegocioException.class)
                .hasFieldOrPropertyWithValue("codigo", "DESHACER_EXPIRADO");
        verify(pedidos, never()).actualizarEstado(any());
        verifyNoInteractions(listos, mesas);
    }

    @Test
    void entregar_desdeListo_avisaEntregado_yLaMesaVuelveAOcupada() {
        dado(pedido(EstadoPedido.LISTO, AHORA.minusSeconds(60)), cuenta(TipoCuenta.MESA, EstadoCuenta.ABIERTA));
        guardadoDevuelveLoMismo();
        mesaConListos(1, 0);

        Pedido r = servicio().marcarEntregado(50L);

        assertThat(r.getEstado()).isEqualTo(EstadoPedido.ENTREGADO);
        assertThat(r.getEntregadoEn()).isEqualTo(AHORA);
        verify(listos).avisar(aviso(AvisoPedidoListo.Tipo.PEDIDO_ENTREGADO, 5, null));
        verify(mesas).estadoCambiado(new MesaEstadoCambiado(5, EstadoMesa.OCUPADA));
    }

    @Test
    void entregar_sinEstarListo_409_sinGuardarNiAvisar() {
        dado(pedido(EstadoPedido.PENDIENTE, null), cuenta(TipoCuenta.MESA, EstadoCuenta.ABIERTA));

        assertThatThrownBy(() -> servicio().marcarEntregado(50L))
                .isInstanceOf(ConflictoNegocioException.class)
                .hasFieldOrPropertyWithValue("codigo", "PEDIDO_NO_LISTO");
        verify(pedidos, never()).actualizarEstado(any());
        verifyNoInteractions(listos, mesas);
    }
}
