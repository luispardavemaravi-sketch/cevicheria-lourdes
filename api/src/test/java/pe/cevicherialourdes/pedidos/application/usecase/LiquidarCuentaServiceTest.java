package pe.cevicherialourdes.pedidos.application.usecase;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import pe.cevicherialourdes.pedidos.domain.model.ComandaRegistrada;
import pe.cevicherialourdes.pedidos.domain.model.Cuenta;
import pe.cevicherialourdes.pedidos.domain.model.DetallePedido;
import pe.cevicherialourdes.pedidos.domain.model.EstadoCuenta;
import pe.cevicherialourdes.pedidos.domain.model.EstadoPedido;
import pe.cevicherialourdes.pedidos.domain.model.EstadoMesa;
import pe.cevicherialourdes.pedidos.domain.model.MesaEstadoCambiado;
import pe.cevicherialourdes.pedidos.domain.model.NumeroMesa;
import pe.cevicherialourdes.pedidos.domain.model.Pedido;
import pe.cevicherialourdes.pedidos.domain.model.TipoCuenta;
import pe.cevicherialourdes.pedidos.domain.port.out.CuentaRepositorio;
import pe.cevicherialourdes.pedidos.domain.port.out.NotificadorCocina;
import pe.cevicherialourdes.pedidos.domain.port.out.NotificadorMesas;
import pe.cevicherialourdes.pedidos.domain.port.out.PedidoRepositorio;
import pe.cevicherialourdes.shared.domain.model.Dinero;

@ExtendWith(MockitoExtension.class)
class LiquidarCuentaServiceTest {

    private static final Instant ABIERTA_EN = Instant.parse("2026-12-06T15:00:00Z");
    private static final Instant AHORA = Instant.parse("2026-12-06T15:40:00Z");

    @Mock CuentaRepositorio cuentas;
    @Mock PedidoRepositorio pedidos;
    @Mock NotificadorCocina cocina;
    @Mock NotificadorMesas mesas;

    private LiquidarCuentaService servicio() {
        return new LiquidarCuentaService(cuentas, pedidos, cocina, mesas);
    }

    private static Cuenta mesa5() {
        return Cuenta.reconstituir(20L, TipoCuenta.MESA, new NumeroMesa(5), null, EstadoCuenta.ABIERTA,
                Dinero.de("45.00"), ABIERTA_EN, null, 3L);
    }

    private static Cuenta llevar() {
        return Cuenta.reconstituir(30L, TipoCuenta.PARA_LLEVAR, null, "Rosa", EstadoCuenta.ABIERTA,
                Dinero.de("15.00"), ABIERTA_EN, null, 1L);
    }

    @Test
    void porCobrar_devuelveTotalYVersion() {
        when(cuentas.buscarPorId(20L)).thenReturn(Optional.of(mesa5()));

        var c = servicio().porCobrar(20L);

        assertThat(c.total()).isEqualTo(Dinero.de("45.00"));
        assertThat(c.version()).isEqualTo(3L);
        assertThat(c.mesa()).isEqualTo(5);
        assertThat(c.cliente()).isNull();
    }

    @Test
    void porCobrar_inexistente404_pagada409() {
        when(cuentas.buscarPorId(99L)).thenReturn(Optional.empty());
        when(cuentas.buscarPorId(20L)).thenReturn(Optional.of(Cuenta.reconstituir(20L, TipoCuenta.MESA,
                new NumeroMesa(5), null, EstadoCuenta.PAGADA, Dinero.de("45"), ABIERTA_EN, AHORA, 4L)));

        assertThatThrownBy(() -> servicio().porCobrar(99L))
                .hasFieldOrPropertyWithValue("codigo", "CUENTA_NO_ENCONTRADA");
        assertThatThrownBy(() -> servicio().porCobrar(20L)).hasFieldOrPropertyWithValue("codigo", "CUENTA_PAGADA");
    }

    @Test
    void pagarMesa_guardaPagada_yLiberaLaMesa_sinComanda() {
        when(cuentas.buscarPorId(20L)).thenReturn(Optional.of(mesa5()));
        when(cuentas.guardar(any())).thenAnswer(i -> i.getArgument(0));

        servicio().marcarPagada(20L, 3L, AHORA);

        ArgumentCaptor<Cuenta> guardada = ArgumentCaptor.forClass(Cuenta.class);
        verify(cuentas).guardar(guardada.capture());
        assertThat(guardada.getValue().getEstado()).isEqualTo(EstadoCuenta.PAGADA);
        assertThat(guardada.getValue().getPagadaEn()).isEqualTo(AHORA);
        assertThat(guardada.getValue().getVersion()).as("regla 11: con la version leida").isEqualTo(3L);
        verify(mesas).estadoCambiado(new MesaEstadoCambiado(5, EstadoMesa.LIBRE));
        verifyNoInteractions(cocina, pedidos);
    }

    @Test
    void pagarParaLlevar_mandaSusPedidosPendientesACocina_rn03() {
        when(cuentas.buscarPorId(30L)).thenReturn(Optional.of(llevar()));
        when(cuentas.guardar(any())).thenAnswer(i -> i.getArgument(0));
        when(pedidos.pendientesDeCuenta(30L)).thenReturn(List.of(Pedido.reconstituir(50L, 30L, 2L,
                EstadoPedido.PENDIENTE, ABIERTA_EN, null, null, List.of(DetallePedido.reconstituir(101L, 1L, null,
                        "Ceviche de pescado", 1, Dinero.de("15.00"), true, false)))));

        servicio().marcarPagada(30L, 1L, AHORA);

        ArgumentCaptor<ComandaRegistrada> comanda = ArgumentCaptor.forClass(ComandaRegistrada.class);
        verify(cocina).comandaRegistrada(comanda.capture());
        assertThat(comanda.getValue().pedidoId()).isEqualTo(50L);
        assertThat(comanda.getValue().creadoEn()).isEqualTo(AHORA);
        verifyNoInteractions(mesas);
    }

    @Test
    void versionDistintaALaLeida_409_sinGuardar() {
        when(cuentas.buscarPorId(20L)).thenReturn(Optional.of(mesa5()));

        assertThatThrownBy(() -> servicio().marcarPagada(20L, 2L, AHORA))
                .hasFieldOrPropertyWithValue("codigo", "CONFLICTO_CONCURRENTE");
        verify(cuentas, never()).guardar(any());
        verifyNoInteractions(mesas, cocina);
    }

    @Test
    void abiertas_mapeaMesaYClienteConElTotalYCuandoSeAbrio_hu21() {
        java.time.Instant abierta = java.time.Instant.parse("2026-12-04T15:00:00Z");
        var paginacion = new pe.cevicherialourdes.shared.domain.model.Paginacion(0, 50);
        org.mockito.Mockito.when(cuentas.abiertas(paginacion)).thenReturn(new pe.cevicherialourdes.shared.domain
                .model.Pagina<>(java.util.List.of(
                        Cuenta.reconstituir(30L, TipoCuenta.PARA_LLEVAR, null, "Rosa", EstadoCuenta.ABIERTA,
                                Dinero.de("15.00"), abierta, 1L),
                        Cuenta.reconstituir(31L, TipoCuenta.MESA, new NumeroMesa(5), null, EstadoCuenta.ABIERTA,
                                Dinero.de("42.00"), abierta, 1L)), 0, 50, 2));

        var r = servicio().abiertas(paginacion);

        org.assertj.core.api.Assertions.assertThat(r.totalElementos()).isEqualTo(2);
        org.assertj.core.api.Assertions.assertThat(r.contenido()).containsExactly(
                new pe.cevicherialourdes.pedidos.domain.port.in.LiquidarCuentaUseCase.CuentaAbierta(30L,
                        TipoCuenta.PARA_LLEVAR, null, "Rosa", Dinero.de("15.00"), abierta),
                new pe.cevicherialourdes.pedidos.domain.port.in.LiquidarCuentaUseCase.CuentaAbierta(31L,
                        TipoCuenta.MESA, 5, null, Dinero.de("42.00"), abierta));
    }
}
