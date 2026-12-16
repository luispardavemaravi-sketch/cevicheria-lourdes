package pe.cevicherialourdes.pedidos.application.usecase;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.util.List;
import java.util.Optional;

import org.junit.jupiter.api.Test;

import pe.cevicherialourdes.pedidos.domain.model.Cuenta;
import pe.cevicherialourdes.pedidos.domain.model.EstadoCuenta;
import pe.cevicherialourdes.pedidos.domain.model.EstadoMesa;
import pe.cevicherialourdes.pedidos.domain.model.MesaDeCuentaCambiada;
import pe.cevicherialourdes.pedidos.domain.model.MesaEstadoCambiado;
import pe.cevicherialourdes.pedidos.domain.model.NumeroMesa;
import pe.cevicherialourdes.pedidos.domain.model.Pedido;
import pe.cevicherialourdes.pedidos.domain.model.TipoCuenta;
import pe.cevicherialourdes.pedidos.domain.port.out.CuentaRepositorio;
import pe.cevicherialourdes.pedidos.domain.port.out.NotificadorCocina;
import pe.cevicherialourdes.pedidos.domain.port.out.NotificadorMesas;
import pe.cevicherialourdes.pedidos.domain.port.out.PedidoRepositorio;
import pe.cevicherialourdes.shared.domain.exception.ConflictoNegocioException;
import pe.cevicherialourdes.shared.domain.exception.RecursoNoEncontradoException;
import pe.cevicherialourdes.shared.domain.exception.ReglaNegocioException;
import pe.cevicherialourdes.shared.domain.model.Dinero;

class CambiarMesaServiceTest {

    private static final Instant AHORA = Instant.parse("2026-12-15T18:00:00Z");
    private static final Clock CLOCK = Clock.fixed(AHORA, ZoneId.of("America/Lima"));

    private final CuentaRepositorio cuentas = mock(CuentaRepositorio.class);
    private final PedidoRepositorio pedidos = mock(PedidoRepositorio.class);
    private final NotificadorMesas mesas = mock(NotificadorMesas.class);
    private final NotificadorCocina cocina = mock(NotificadorCocina.class);
    private final CambiarMesaService servicio = new CambiarMesaService(cuentas, pedidos, mesas, cocina, CLOCK);

    private static Cuenta cuentaMesa(int mesa, EstadoCuenta estado) {
        return Cuenta.reconstituir(10L, TipoCuenta.MESA, new NumeroMesa(mesa), null, estado,
                Dinero.de("40.00"), AHORA.minusSeconds(300), 1L);
    }

    @Test
    void cambiaMesaLibre_publicaMesasYSiHayPendientesPublicaCocina() {
        Cuenta c = cuentaMesa(3, EstadoCuenta.ABIERTA);
        when(cuentas.buscarPorId(10L)).thenReturn(Optional.of(c));
        when(cuentas.existeAbiertaEnMesa(new NumeroMesa(8))).thenReturn(false);
        when(cuentas.guardar(any())).thenAnswer(inv -> inv.getArgument(0));
        when(pedidos.idsListosDeCuenta(10L)).thenReturn(List.of(99L));
        when(pedidos.pendientesDeCuenta(10L)).thenReturn(List.of(mock(Pedido.class)));

        var res = servicio.cambiar(10L, new NumeroMesa(8));

        assertThat(res.mesaOrigen()).isEqualTo(3);
        assertThat(res.mesaDestino()).isEqualTo(8);
        assertThat(res.cuenta().getMesa().valor()).isEqualTo(8);
        verify(mesas).estadoCambiado(new MesaEstadoCambiado(3, EstadoMesa.LIBRE));
        verify(mesas).estadoCambiado(new MesaEstadoCambiado(8, EstadoMesa.PEDIDO_LISTO));
        verify(cocina).mesaCambiada(new MesaDeCuentaCambiada(10L, 3, 8, AHORA));
    }

    @Test
    void sinPendientesNoNotificaCocina_ySinListosPoneOcupada() {
        Cuenta c = cuentaMesa(2, EstadoCuenta.ABIERTA);
        when(cuentas.buscarPorId(10L)).thenReturn(Optional.of(c));
        when(cuentas.existeAbiertaEnMesa(new NumeroMesa(5))).thenReturn(false);
        when(cuentas.guardar(any())).thenAnswer(inv -> inv.getArgument(0));
        when(pedidos.idsListosDeCuenta(10L)).thenReturn(List.of());
        when(pedidos.pendientesDeCuenta(10L)).thenReturn(List.of());

        servicio.cambiar(10L, new NumeroMesa(5));

        verify(mesas).estadoCambiado(new MesaEstadoCambiado(2, EstadoMesa.LIBRE));
        verify(mesas).estadoCambiado(new MesaEstadoCambiado(5, EstadoMesa.OCUPADA));
        verify(cocina, never()).mesaCambiada(any());
    }

    @Test
    void erroresDeNegocio_404_409_422() {
        when(cuentas.buscarPorId(404L)).thenReturn(Optional.empty());
        assertThatThrownBy(() -> servicio.cambiar(404L, new NumeroMesa(2)))
                .isInstanceOf(RecursoNoEncontradoException.class)
                .hasFieldOrPropertyWithValue("codigo", "CUENTA_NO_ENCONTRADA");

        Cuenta paraLlevar = Cuenta.reconstituir(11L, TipoCuenta.PARA_LLEVAR, null, "Rosa",
                EstadoCuenta.ABIERTA, Dinero.de("20.00"), AHORA, 1L);
        when(cuentas.buscarPorId(11L)).thenReturn(Optional.of(paraLlevar));
        assertThatThrownBy(() -> servicio.cambiar(11L, new NumeroMesa(2)))
                .isInstanceOf(ReglaNegocioException.class)
                .hasFieldOrPropertyWithValue("codigo", "CUENTA_NO_ES_DE_MESA");

        when(cuentas.buscarPorId(12L)).thenReturn(Optional.of(cuentaMesa(4, EstadoCuenta.PAGADA)));
        assertThatThrownBy(() -> servicio.cambiar(12L, new NumeroMesa(5)))
                .isInstanceOf(ConflictoNegocioException.class)
                .hasFieldOrPropertyWithValue("codigo", "CUENTA_PAGADA");

        when(cuentas.buscarPorId(13L)).thenReturn(Optional.of(cuentaMesa(4, EstadoCuenta.ABIERTA)));
        assertThatThrownBy(() -> servicio.cambiar(13L, new NumeroMesa(4)))
                .isInstanceOf(ReglaNegocioException.class)
                .hasFieldOrPropertyWithValue("codigo", "MESA_DESTINO_IGUAL");

        when(cuentas.existeAbiertaEnMesa(new NumeroMesa(9))).thenReturn(true);
        assertThatThrownBy(() -> servicio.cambiar(13L, new NumeroMesa(9)))
                .isInstanceOf(ConflictoNegocioException.class)
                .hasFieldOrPropertyWithValue("codigo", "MESA_OCUPADA");
    }
}
