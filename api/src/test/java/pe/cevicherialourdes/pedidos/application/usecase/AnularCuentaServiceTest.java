package pe.cevicherialourdes.pedidos.application.usecase;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.verifyNoMoreInteractions;
import static org.mockito.Mockito.when;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.util.List;
import java.util.Optional;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InOrder;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import pe.cevicherialourdes.pedidos.domain.model.AvisoPedidoListo;
import pe.cevicherialourdes.pedidos.domain.model.Cuenta;
import pe.cevicherialourdes.pedidos.domain.model.EstadoCuenta;
import pe.cevicherialourdes.pedidos.domain.model.EstadoPedido;
import pe.cevicherialourdes.pedidos.domain.model.EstadoMesa;
import pe.cevicherialourdes.pedidos.domain.model.MesaEstadoCambiado;
import pe.cevicherialourdes.pedidos.domain.model.NumeroMesa;
import pe.cevicherialourdes.pedidos.domain.model.Pedido;
import pe.cevicherialourdes.pedidos.domain.port.out.NotificadorCocina;
import pe.cevicherialourdes.pedidos.domain.model.PedidoAnulado;
import pe.cevicherialourdes.pedidos.domain.model.TipoCuenta;
import pe.cevicherialourdes.pedidos.domain.port.out.CuentaRepositorio;
import pe.cevicherialourdes.pedidos.domain.port.out.NotificadorMesas;
import pe.cevicherialourdes.pedidos.domain.port.out.NotificadorPedidosListos;
import pe.cevicherialourdes.pedidos.domain.port.out.PedidoRepositorio;
import pe.cevicherialourdes.shared.domain.exception.RecursoNoEncontradoException;
import pe.cevicherialourdes.shared.domain.model.Dinero;

@ExtendWith(MockitoExtension.class)
class AnularCuentaServiceTest {

    private static final Instant ABIERTA_EN = Instant.parse("2026-12-06T15:00:00Z");
    private static final Instant AHORA = Instant.parse("2026-12-06T16:00:00Z");

    @Mock CuentaRepositorio cuentas;
    @Mock PedidoRepositorio pedidos;
    @Mock NotificadorMesas mesas;
    @Mock NotificadorCocina cocina;
    @Mock NotificadorPedidosListos listos;

    private AnularCuentaService servicio() {
        return new AnularCuentaService(cuentas, pedidos, mesas, cocina, listos,
                Clock.fixed(AHORA, ZoneId.of("America/Lima")));
    }

    private static Cuenta mesa5(EstadoCuenta estado) {
        return Cuenta.reconstituir(20L, TipoCuenta.MESA, new NumeroMesa(5), null, estado, Dinero.de("45.00"),
                ABIERTA_EN, estado == EstadoCuenta.PAGADA ? ABIERTA_EN : null, 3L);
    }

    private static Pedido pendiente(long id) {
        return Pedido.reconstituir(id, 20L, 2L, EstadoPedido.PENDIENTE, ABIERTA_EN, null, null, List.of(), 0L);
    }

    @Test
    void mesa_guardaLaCuentaRetiraLosPendientes_yLiberaLaMesa() {
        when(cuentas.buscarPorId(20L)).thenReturn(Optional.of(mesa5(EstadoCuenta.ABIERTA)));
        when(cuentas.guardar(any())).thenAnswer(i -> i.getArgument(0));
        when(pedidos.pendientesDeCuenta(20L)).thenReturn(List.of(pendiente(50L), pendiente(51L)));

        var r = servicio().anular(20L, "Se fueron sin pedir la cuenta", 1L);

        assertThat(r.pedidosRetirados()).isEqualTo(2);
        assertThat(r.cuenta().getEstado()).isEqualTo(EstadoCuenta.ANULADA);
        assertThat(r.cuenta().getAnulacion()).isEqualTo(new Cuenta.Anulacion(1L, AHORA,
                "Se fueron sin pedir la cuenta"));
        InOrder orden = inOrder(cuentas, pedidos, mesas);
        orden.verify(cuentas).guardar(any());
        ArgumentCaptor<Pedido> anulado = ArgumentCaptor.forClass(Pedido.class);
        orden.verify(pedidos, org.mockito.Mockito.times(2)).actualizarEstado(anulado.capture());
        assertThat(anulado.getAllValues()).extracting(Pedido::getEstado).containsOnly(EstadoPedido.ANULADO);
        orden.verify(mesas).estadoCambiado(new MesaEstadoCambiado(5, EstadoMesa.LIBRE));
        verify(cocina).pedidoAnulado(new PedidoAnulado(50L, 20L, 5));
        verify(cocina).pedidoAnulado(new PedidoAnulado(51L, 20L, 5));
        verifyNoMoreInteractions(cocina);
        verifyNoInteractions(listos);
    }

    /** RN-20: lo LISTO no se revierte, pero los mozos reciben PEDIDO_ANULADO por cada uno para quitar el aviso. */
    @Test
    void mesaConPedidosListos_avisaALosMozosPorCadaUno() {
        when(cuentas.buscarPorId(20L)).thenReturn(Optional.of(mesa5(EstadoCuenta.ABIERTA)));
        when(cuentas.guardar(any())).thenAnswer(i -> i.getArgument(0));
        when(pedidos.pendientesDeCuenta(20L)).thenReturn(List.of());
        when(pedidos.idsListosDeCuenta(20L)).thenReturn(List.of(52L, 53L));

        var r = servicio().anular(20L, "Se fueron", 1L);

        assertThat(r.pedidosRetirados()).isZero();
        verify(listos).avisar(new AvisoPedidoListo(AvisoPedidoListo.Tipo.PEDIDO_ANULADO, 52L, 20L, 5, null, AHORA));
        verify(listos).avisar(new AvisoPedidoListo(AvisoPedidoListo.Tipo.PEDIDO_ANULADO, 53L, 20L, 5, null, AHORA));
        verifyNoMoreInteractions(listos);
        verify(pedidos, never()).actualizarEstado(any());
        verifyNoInteractions(cocina);
    }

    @Test
    void paraLlevar_noLiberaMesa() {
        when(cuentas.buscarPorId(30L)).thenReturn(Optional.of(Cuenta.reconstituir(30L, TipoCuenta.PARA_LLEVAR, null,
                "Rosa", EstadoCuenta.ABIERTA, Dinero.de("15.00"), ABIERTA_EN, 1L)));
        when(cuentas.guardar(any())).thenAnswer(i -> i.getArgument(0));
        when(pedidos.pendientesDeCuenta(30L)).thenReturn(List.of());

        assertThat(servicio().anular(30L, "No volvio", 1L).pedidosRetirados()).isZero();
        verifyNoInteractions(mesas, cocina, listos);
    }

    @Test
    void inexistente_404() {
        when(cuentas.buscarPorId(99L)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> servicio().anular(99L, "x", 1L))
                .isInstanceOf(RecursoNoEncontradoException.class)
                .hasFieldOrPropertyWithValue("codigo", "CUENTA_NO_ENCONTRADA");
        verifyNoInteractions(pedidos, mesas, cocina, listos);
    }

    @Test
    void pagada_409_sinGuardarNiAvisar_rn09() {
        when(cuentas.buscarPorId(20L)).thenReturn(Optional.of(mesa5(EstadoCuenta.PAGADA)));

        assertThatThrownBy(() -> servicio().anular(20L, "x", 1L))
                .hasFieldOrPropertyWithValue("codigo", "CUENTA_PAGADA");
        verify(cuentas, never()).guardar(any());
        verifyNoInteractions(pedidos, mesas, listos);
    }

    @Test
    void sinMotivo_422_sinGuardar() {
        when(cuentas.buscarPorId(20L)).thenReturn(Optional.of(mesa5(EstadoCuenta.ABIERTA)));

        assertThatThrownBy(() -> servicio().anular(20L, " ", 1L))
                .hasFieldOrPropertyWithValue("codigo", "MOTIVO_REQUERIDO");
        verify(cuentas, never()).guardar(any());
    }
}
