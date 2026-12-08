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
import org.mockito.ArgumentCaptor;
import org.mockito.InOrder;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import pe.cevicherialourdes.pedidos.domain.model.AvisoPedidoListo;
import pe.cevicherialourdes.pedidos.domain.model.Cuenta;
import pe.cevicherialourdes.pedidos.domain.model.DetallePedido;
import pe.cevicherialourdes.pedidos.domain.model.EstadoCuenta;
import pe.cevicherialourdes.pedidos.domain.model.EstadoMesa;
import pe.cevicherialourdes.pedidos.domain.model.EstadoPedido;
import pe.cevicherialourdes.pedidos.domain.model.MesaEstadoCambiado;
import pe.cevicherialourdes.pedidos.domain.model.SituacionMesa;
import pe.cevicherialourdes.pedidos.domain.model.ItemDeComandaAnulado;
import pe.cevicherialourdes.pedidos.domain.model.NumeroMesa;
import pe.cevicherialourdes.pedidos.domain.model.Pedido;
import pe.cevicherialourdes.pedidos.domain.model.PedidoAnulado;
import pe.cevicherialourdes.pedidos.domain.model.TipoCuenta;
import pe.cevicherialourdes.pedidos.domain.port.out.CuentaRepositorio;
import pe.cevicherialourdes.pedidos.domain.port.out.NotificadorCocina;
import pe.cevicherialourdes.pedidos.domain.port.out.NotificadorMesas;
import pe.cevicherialourdes.pedidos.domain.port.out.NotificadorPedidosListos;
import pe.cevicherialourdes.pedidos.domain.port.out.TableroMesas;
import pe.cevicherialourdes.pedidos.domain.port.out.PedidoRepositorio;
import pe.cevicherialourdes.shared.domain.exception.ConflictoNegocioException;
import pe.cevicherialourdes.shared.domain.exception.RecursoNoEncontradoException;
import pe.cevicherialourdes.shared.domain.model.Dinero;

@ExtendWith(MockitoExtension.class)
class AnularItemServiceTest {

    private static final Instant CREADO = Instant.parse("2026-12-06T15:00:00Z");
    private static final Instant AHORA = Instant.parse("2026-12-06T15:05:00Z");

    @Mock PedidoRepositorio pedidos;
    @Mock CuentaRepositorio cuentas;
    @Mock NotificadorCocina cocina;
    @Mock NotificadorPedidosListos listos;
    @Mock TableroMesas tablero;
    @Mock NotificadorMesas mesas;

    private AnularItemService servicio() {
        return new AnularItemService(pedidos, cuentas, cocina, listos, tablero, mesas,
                Clock.fixed(AHORA, ZoneId.of("America/Lima")));
    }

    private static Cuenta mesa5(EstadoCuenta estado) {
        return Cuenta.reconstituir(20L, TipoCuenta.MESA, new NumeroMesa(5), null, estado, Dinero.de("53.50"), CREADO,
                estado == EstadoCuenta.PAGADA ? AHORA : null, 3L);
    }

    private static Cuenta paraLlevarSinPagar() {
        return Cuenta.reconstituir(20L, TipoCuenta.PARA_LLEVAR, null, "Rosa", EstadoCuenta.ABIERTA,
                Dinero.de("53.50"), CREADO, 3L);
    }

    private static DetallePedido ceviche(long id) {
        return DetallePedido.reconstituir(id, 1L, null, "Ceviche de pescado", 2, Dinero.de("25.00"), true, false);
    }

    private static DetallePedido incaKola(long id) {
        return DetallePedido.reconstituir(id, 2L, 5L, "Inca Kola Personal", 1, Dinero.de("3.50"), false, false);
    }

    private static Pedido pendiente(DetallePedido... lineas) {
        return Pedido.reconstituir(50L, 20L, 2L, EstadoPedido.PENDIENTE, CREADO, null, null, List.of(lineas), 0L);
    }

    private void dado(Pedido pedido, Cuenta cuenta) {
        when(pedidos.buscarParaModificarItems(50L)).thenReturn(Optional.of(pedido));
        when(cuentas.buscarPorId(20L)).thenReturn(Optional.of(cuenta));
    }

    private void guardaTalCual() {
        when(cuentas.guardar(any())).thenAnswer(i -> i.getArgument(0));
        when(pedidos.registrarAnulacion(any(), any())).thenAnswer(i -> i.getArgument(0));
    }

    @Test
    void descuentaDeLaCuenta_auditaDelJwt_yTachaElPlatoDeLaComanda() {
        dado(pendiente(ceviche(101L), ceviche(102L)), mesa5(EstadoCuenta.ABIERTA));
        guardaTalCual();

        var r = servicio().anular(50L, 101L, "Cambio de plato", 1L);

        assertThat(r.cuenta().getTotal()).isEqualTo(Dinero.de("3.50"));
        assertThat(r.pedido().getEstado()).isEqualTo(EstadoPedido.PENDIENTE);
        assertThat(r.item()).isEqualTo(new Pedido.ItemAnulado(50L, 101L, Dinero.de("50.00"), "Cambio de plato", 1L,
                AHORA, false, true));
        InOrder orden = inOrder(pedidos, cuentas, cocina);
        orden.verify(pedidos).buscarParaModificarItems(50L);
        orden.verify(cuentas).guardar(any());
        orden.verify(pedidos).registrarAnulacion(any(), any());
        orden.verify(cocina).itemAnulado(new ItemDeComandaAnulado(50L, 101L, 5));
        verify(cocina, never()).pedidoAnulado(any());
    }

    @Test
    void anularUnaBebida_noAvisaACocina_rn06() {
        dado(pendiente(ceviche(101L), incaKola(102L)), mesa5(EstadoCuenta.ABIERTA));
        guardaTalCual();

        servicio().anular(50L, 102L, "Ya no la quiere", 1L);

        verifyNoInteractions(cocina);
    }

    @Test
    void sinItemsDeCocina_publicaPedidoAnuladoEnCocina() {
        dado(pendiente(ceviche(101L), incaKola(102L)), mesa5(EstadoCuenta.ABIERTA));
        guardaTalCual();

        var r = servicio().anular(50L, 101L, "No hay pescado", 1L);

        assertThat(r.pedido().getEstado()).isEqualTo(EstadoPedido.ENTREGADO);
        ArgumentCaptor<PedidoAnulado> evento = ArgumentCaptor.forClass(PedidoAnulado.class);
        verify(cocina).pedidoAnulado(evento.capture());
        assertThat(evento.getValue()).isEqualTo(new PedidoAnulado(50L, 20L, 5));
        verify(cocina, never()).itemAnulado(any());
    }

    @Test
    void paraLlevarSinPagar_noAvisaACocina_nuncaLlego_rn03() {
        dado(pendiente(ceviche(101L)), paraLlevarSinPagar());
        guardaTalCual();

        var r = servicio().anular(50L, 101L, "Se arrepintio", 1L);

        assertThat(r.pedido().getEstado()).isEqualTo(EstadoPedido.ANULADO);
        verifyNoInteractions(cocina);
    }

    /**
     * HU-16: un pedido LISTO que se queda sin items deja de estar listo; si era el unico, la mesa vuelve a OCUPADA y
     * los mozos reciben PEDIDO_ANULADO para quitar el aviso de llevarlo.
     */
    @Test
    void listoQueQuedaAnulado_laMesaVuelveAOcupada_yAvisaALosMozos() {
        Pedido listo = Pedido.reconstituir(50L, 20L, 2L, EstadoPedido.LISTO, CREADO, CREADO, null,
                List.of(ceviche(101L)), 0L);
        dado(listo, mesa5(EstadoCuenta.ABIERTA));
        guardaTalCual();
        NumeroMesa cinco = new NumeroMesa(5);
        when(tablero.deMesa(cinco)).thenReturn(SituacionMesa.ocupada(cinco, 20L, Dinero.de("53.50"), CREADO, 1),
                SituacionMesa.ocupada(cinco, 20L, Dinero.de("3.50"), CREADO, 0));

        servicio().anular(50L, 101L, "Llego frio", 1L);

        verify(mesas).estadoCambiado(new MesaEstadoCambiado(5, EstadoMesa.OCUPADA));
        verify(listos).avisar(new AvisoPedidoListo(AvisoPedidoListo.Tipo.PEDIDO_ANULADO, 50L, 20L, 5, null, AHORA));
        verifyNoInteractions(cocina);
    }

    /** Si al pedido LISTO le quedan items, sigue listo: el aviso al mozo sigue vigente. */
    @Test
    void listoConItemsRestantes_noAvisaALosMozos() {
        Pedido listo = Pedido.reconstituir(50L, 20L, 2L, EstadoPedido.LISTO, CREADO, CREADO, null,
                List.of(ceviche(101L), ceviche(102L)), 0L);
        dado(listo, mesa5(EstadoCuenta.ABIERTA));
        guardaTalCual();
        NumeroMesa cinco = new NumeroMesa(5);
        SituacionMesa conListo = SituacionMesa.ocupada(cinco, 20L, Dinero.de("53.50"), CREADO, 1);
        when(tablero.deMesa(cinco)).thenReturn(conListo, conListo);

        var r = servicio().anular(50L, 101L, "Llego frio", 1L);

        assertThat(r.pedido().getEstado()).isEqualTo(EstadoPedido.LISTO);
        verifyNoInteractions(listos, mesas, cocina);
    }

    /** Un PENDIENTE que se anula sale de la cola (cocina), pero nunca hubo aviso al mozo. */
    @Test
    void pendienteQueQuedaAnulado_noAvisaALosMozos() {
        dado(pendiente(ceviche(101L)), mesa5(EstadoCuenta.ABIERTA));
        guardaTalCual();

        servicio().anular(50L, 101L, "No hay pescado", 1L);

        verify(cocina).pedidoAnulado(new PedidoAnulado(50L, 20L, 5));
        verifyNoInteractions(listos);
    }

    @Test
    void pedidoInexistente_404() {
        when(pedidos.buscarParaModificarItems(50L)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> servicio().anular(50L, 101L, "x", 1L))
                .isInstanceOf(RecursoNoEncontradoException.class)
                .extracting("codigo").isEqualTo("PEDIDO_NO_ENCONTRADO");
    }

    @Test
    void cuentaPagada_409_sinTocarNada_rn09() {
        dado(pendiente(ceviche(101L)), mesa5(EstadoCuenta.PAGADA));

        assertThatThrownBy(() -> servicio().anular(50L, 101L, "x", 1L))
                .isInstanceOf(ConflictoNegocioException.class).extracting("codigo").isEqualTo("CUENTA_PAGADA");
        verify(cuentas, never()).guardar(any());
        verify(pedidos, never()).registrarAnulacion(any(), any());
        verifyNoInteractions(cocina);
    }

    @Test
    void itemYaAnulado_409() {
        dado(pendiente(ceviche(102L)), mesa5(EstadoCuenta.ABIERTA));
        when(pedidos.itemAnulado(50L, 101L)).thenReturn(true);

        assertThatThrownBy(() -> servicio().anular(50L, 101L, "x", 1L))
                .isInstanceOf(ConflictoNegocioException.class).extracting("codigo").isEqualTo("ITEM_YA_ANULADO");
        verify(cuentas, never()).guardar(any());
    }

    @Test
    void itemQueNoEsDelPedido_404() {
        dado(pendiente(ceviche(102L)), mesa5(EstadoCuenta.ABIERTA));
        when(pedidos.itemAnulado(50L, 999L)).thenReturn(false);

        assertThatThrownBy(() -> servicio().anular(50L, 999L, "x", 1L))
                .isInstanceOf(RecursoNoEncontradoException.class)
                .extracting("codigo").isEqualTo("ITEM_NO_ENCONTRADO");
        verify(cuentas, never()).guardar(any());
    }
}
