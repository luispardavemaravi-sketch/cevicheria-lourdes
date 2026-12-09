package pe.cevicherialourdes.pedidos.application.usecase;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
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
import pe.cevicherialourdes.shared.domain.exception.RecursoNoEncontradoException;
import pe.cevicherialourdes.shared.domain.model.Dinero;

@ExtendWith(MockitoExtension.class)
class ConsultarCuentaServiceTest {

    private static final Instant ABIERTA_EN = Instant.parse("2026-12-08T15:00:00Z");

    @Mock CuentaRepositorio cuentas;
    @Mock PedidoRepositorio pedidos;
    @InjectMocks ConsultarCuentaService servicio;

    @Test
    void devuelveLaCuentaConSusPedidosEnOrden() {
        Cuenta cuenta = Cuenta.reconstituir(20L, TipoCuenta.MESA, new NumeroMesa(5), null, EstadoCuenta.ABIERTA,
                Dinero.de("45.00"), ABIERTA_EN, 0L);
        Pedido primero = Pedido.reconstituir(1L, 20L, 2L, EstadoPedido.ENTREGADO, ABIERTA_EN, null, ABIERTA_EN,
                List.of());
        Pedido segundo = Pedido.reconstituir(2L, 20L, 2L, EstadoPedido.PENDIENTE, ABIERTA_EN.plusSeconds(600), null,
                null, List.of());
        when(cuentas.buscarPorId(20L)).thenReturn(Optional.of(cuenta));
        when(pedidos.deCuenta(20L)).thenReturn(List.of(primero, segundo));

        var detalle = servicio.detalle(20L);

        assertThat(detalle.cuenta()).isSameAs(cuenta);
        assertThat(detalle.pedidos()).containsExactly(primero, segundo);
    }

    @Test
    void cuentaInexistente_404_sinLeerPedidos() {
        when(cuentas.buscarPorId(99L)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> servicio.detalle(99L))
                .isInstanceOf(RecursoNoEncontradoException.class)
                .extracting("codigo").isEqualTo("CUENTA_NO_ENCONTRADA");
        verifyNoInteractions(pedidos);
    }
}
