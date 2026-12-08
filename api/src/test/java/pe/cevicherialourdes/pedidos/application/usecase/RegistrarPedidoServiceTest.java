package pe.cevicherialourdes.pedidos.application.usecase;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Optional;
import java.util.concurrent.atomic.AtomicLong;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import pe.cevicherialourdes.pedidos.domain.model.ComandaRegistrada;
import pe.cevicherialourdes.pedidos.domain.model.Cuenta;
import pe.cevicherialourdes.pedidos.domain.model.DetallePedido;
import pe.cevicherialourdes.pedidos.domain.model.EstadoCuenta;
import pe.cevicherialourdes.pedidos.domain.model.EstadoMesa;
import pe.cevicherialourdes.pedidos.domain.model.EstadoPedido;
import pe.cevicherialourdes.pedidos.domain.model.MesaEstadoCambiado;
import pe.cevicherialourdes.pedidos.domain.model.NumeroMesa;
import pe.cevicherialourdes.pedidos.domain.model.Pedido;
import pe.cevicherialourdes.pedidos.domain.model.ProductoVendible;
import pe.cevicherialourdes.pedidos.domain.model.TipoCuenta;
import pe.cevicherialourdes.pedidos.domain.port.in.RegistrarPedidoUseCase.LineaSolicitada;
import pe.cevicherialourdes.pedidos.domain.port.in.RegistrarPedidoUseCase.PedidoRegistrado;
import pe.cevicherialourdes.pedidos.domain.port.out.CatalogoProductos;
import pe.cevicherialourdes.pedidos.domain.port.out.CuentaRepositorio;
import pe.cevicherialourdes.pedidos.domain.port.out.NotificadorCocina;
import pe.cevicherialourdes.pedidos.domain.port.out.NotificadorMesas;
import pe.cevicherialourdes.pedidos.domain.port.out.PedidoRepositorio;
import pe.cevicherialourdes.shared.domain.exception.ConflictoNegocioException;
import pe.cevicherialourdes.shared.domain.exception.RecursoNoEncontradoException;
import pe.cevicherialourdes.shared.domain.exception.ReglaNegocioException;
import pe.cevicherialourdes.shared.domain.model.Dinero;

@ExtendWith(MockitoExtension.class)
class RegistrarPedidoServiceTest {

    private static final Instant AHORA = Instant.parse("2026-12-06T15:30:00Z");
    private static final ProductoVendible CEVICHE =
            new ProductoVendible(1L, null, "Ceviche de pescado", Dinero.de("15.00"), true, false, true);
    private static final ProductoVendible INCA_KOLA =
            new ProductoVendible(7L, 3L, "Inca Kola 1 L", Dinero.de("6.00"), false, false, true);

    @Mock CuentaRepositorio cuentas;
    @Mock PedidoRepositorio pedidos;
    @Mock CatalogoProductos catalogo;
    @Mock NotificadorCocina cocina;
    @Mock NotificadorMesas mesas;
    RegistrarPedidoService servicio;

    private final AtomicLong secuencia = new AtomicLong(100);

    @BeforeEach
    void preparar() {
        servicio = new RegistrarPedidoService(cuentas, pedidos, catalogo, cocina, mesas,
                Clock.fixed(AHORA, ZoneId.of("America/Lima")));
    }

    /** Simula la base: asigna ids y conserva la version. */
    private void persistenciaSimulada() {
        cuentaSimulada();
        pedidoSimulado();
    }

    private void cuentaSimulada() {
        when(cuentas.guardar(any())).thenAnswer(inv -> {
            Cuenta c = inv.getArgument(0);
            return Cuenta.reconstituir(c.getId() == null ? 20L : c.getId(), c.getTipo(), c.getMesa(),
                    c.getClienteNombre(), c.getEstado(), c.getTotal(), c.getAbiertaEn(),
                    c.getVersion() == null ? 0L : c.getVersion() + 1);
        });
    }

    private void pedidoSimulado() {
        when(pedidos.guardar(any())).thenAnswer(inv -> {
            Pedido p = inv.getArgument(0);
            List<DetallePedido> detalles = new ArrayList<>();
            for (DetallePedido d : p.getDetalles()) {
                detalles.add(DetallePedido.reconstituir(secuencia.incrementAndGet(), d.getProductoId(),
                        d.getPresentacionId(), d.getDescripcion(), d.getCantidad(), d.getPrecioUnitario(),
                        d.requiereCocina(), d.esTaper(), d.getNota(), d.getSinAcompanamientos()));
            }
            return Pedido.reconstituir(50L, p.getCuentaId(), p.getCreadoPor(), p.getEstado(), p.getCreadoEn(),
                    p.getListoEn(), p.getEntregadoEn(), detalles);
        });
    }

    @Test
    void mesaLibre_abreCuenta_registraPedido_yEnviaComanda_hu07() {
        List<LineaSolicitada> lineas = List.of(new LineaSolicitada(1L, null, 2), new LineaSolicitada(7L, 3L, 1));
        when(cuentas.existeAbiertaEnMesa(new NumeroMesa(5))).thenReturn(false);
        when(catalogo.cotizar(lineas)).thenReturn(List.of(Optional.of(CEVICHE), Optional.of(INCA_KOLA)));
        persistenciaSimulada();

        PedidoRegistrado r = servicio.enMesa(5, 2L, lineas);

        assertThat(r.cuenta().getId()).isEqualTo(20L);
        assertThat(r.cuenta().getTotal()).isEqualTo(Dinero.de("36.00"));
        assertThat(r.pedido().getEstado()).isEqualTo(EstadoPedido.PENDIENTE);
        assertThat(r.pedido().getCreadoEn()).isEqualTo(AHORA);
        assertThat(r.pedido().getCreadoPor()).isEqualTo(2L);

        ArgumentCaptor<ComandaRegistrada> comanda = ArgumentCaptor.forClass(ComandaRegistrada.class);
        verify(cocina).comandaRegistrada(comanda.capture());
        assertThat(comanda.getValue().mesa()).isEqualTo(5);
        assertThat(comanda.getValue().pedidoId()).isEqualTo(50L);
        assertThat(comanda.getValue().items()).as("RN-06: la bebida no va a cocina")
                .extracting(ComandaRegistrada.Item::descripcion).containsExactly("Ceviche de pescado");
        assertThat(comanda.getValue().items().get(0).detalleId()).isNotNull();
        verify(mesas).estadoCambiado(new MesaEstadoCambiado(5, EstadoMesa.OCUPADA));
    }

    @Test
    void soloBebidas_noEnviaComanda_yElPedidoNaceEntregado_rn17() {
        List<LineaSolicitada> lineas = List.of(new LineaSolicitada(7L, 3L, 2));
        when(catalogo.cotizar(lineas)).thenReturn(List.of(Optional.of(INCA_KOLA)));
        persistenciaSimulada();

        PedidoRegistrado r = servicio.enMesa(3, 2L, lineas);

        assertThat(r.pedido().getEstado()).isEqualTo(EstadoPedido.ENTREGADO);
        assertThat(r.pedido().getEntregadoEn()).isEqualTo(AHORA);
        verifyNoInteractions(cocina);
        verify(mesas).estadoCambiado(new MesaEstadoCambiado(3, EstadoMesa.OCUPADA));
    }

    @Test
    void mesaOcupada_409_sinTocarNada_rn13() {
        when(cuentas.existeAbiertaEnMesa(new NumeroMesa(5))).thenReturn(true);

        assertThatThrownBy(() -> servicio.enMesa(5, 2L, List.of(new LineaSolicitada(1L, null, 1))))
                .isInstanceOf(ConflictoNegocioException.class)
                .hasFieldOrPropertyWithValue("codigo", "MESA_OCUPADA");
        verify(cuentas, never()).guardar(any());
        verifyNoInteractions(catalogo, pedidos, cocina, mesas);
    }

    @Test
    void mesaInexistente_422() {
        assertThatThrownBy(() -> servicio.enMesa(15, 2L, List.of(new LineaSolicitada(1L, null, 1))))
                .hasFieldOrPropertyWithValue("codigo", "MESA_INVALIDA");
        verifyNoInteractions(cuentas, catalogo);
    }

    @Test
    void productoAgotado_422_yNoAbreLaCuenta() {
        List<LineaSolicitada> lineas = List.of(new LineaSolicitada(1L, null, 1));
        when(catalogo.cotizar(lineas)).thenReturn(List.of(Optional.of(
                new ProductoVendible(1L, null, "Ceviche de pescado", Dinero.de("15"), true, false, true, true,
                        java.util.Map.of()))));

        assertThatThrownBy(() -> servicio.enMesa(5, 2L, lineas))
                .isInstanceOf(ReglaNegocioException.class)
                .hasFieldOrPropertyWithValue("codigo", "PRODUCTO_AGOTADO");
        verify(cuentas, never()).guardar(any());
        verifyNoInteractions(pedidos, cocina);
    }

    @Test
    void productoInexistenteEnElCuerpo_422_no404_yNoAbreLaCuenta() {
        List<LineaSolicitada> lineas = List.of(new LineaSolicitada(1L, null, 1), new LineaSolicitada(999L, null, 1));
        when(catalogo.cotizar(lineas)).thenReturn(List.of(Optional.of(CEVICHE), Optional.empty()));

        assertThatThrownBy(() -> servicio.enMesa(5, 2L, lineas))
                .isInstanceOf(ReglaNegocioException.class)
                .hasFieldOrPropertyWithValue("codigo", "PRODUCTO_NO_ENCONTRADO")
                .hasMessageContaining("999");
        verify(cuentas, never()).guardar(any());
        verifyNoInteractions(pedidos, cocina);
    }

    // ---- HU-08 ------------------------------------------------------------------------------

    @Test
    void paraLlevar_conPlatos_registraPendiente_peroNoEnviaComanda_rn03() {
        List<LineaSolicitada> lineas = List.of(new LineaSolicitada(1L, null, 2));
        when(catalogo.cotizar(lineas)).thenReturn(List.of(Optional.of(CEVICHE)));
        persistenciaSimulada();

        PedidoRegistrado r = servicio.paraLlevar(" Rosa ", 2L, lineas);

        assertThat(r.cuenta().getTipo()).isEqualTo(TipoCuenta.PARA_LLEVAR);
        assertThat(r.cuenta().getClienteNombre()).isEqualTo("Rosa");
        assertThat(r.cuenta().getTotal()).isEqualTo(Dinero.de("30.00"));
        assertThat(r.pedido().getEstado()).isEqualTo(EstadoPedido.PENDIENTE);
        verifyNoInteractions(cocina);
        verify(cuentas, never()).existeAbiertaEnMesa(any());
    }

    @Test
    void paraLlevar_soloBebidas_naceEntregado_rn17() {
        List<LineaSolicitada> lineas = List.of(new LineaSolicitada(7L, 3L, 1));
        when(catalogo.cotizar(lineas)).thenReturn(List.of(Optional.of(INCA_KOLA)));
        persistenciaSimulada();

        assertThat(servicio.paraLlevar("Rosa", 2L, lineas).pedido().getEstado()).isEqualTo(EstadoPedido.ENTREGADO);
        verifyNoInteractions(cocina);
    }

    @Test
    void paraLlevar_conTaper_422_rn05() {
        List<LineaSolicitada> lineas = List.of(new LineaSolicitada(1L, null, 1), new LineaSolicitada(9L, null, 1));
        when(catalogo.cotizar(lineas)).thenReturn(List.of(Optional.of(CEVICHE), Optional.of(
                new ProductoVendible(9L, null, "Taper", Dinero.de("1.00"), false, true, true))));
        cuentaSimulada();

        assertThatThrownBy(() -> servicio.paraLlevar("Rosa", 2L, lineas))
                .hasFieldOrPropertyWithValue("codigo", "TAPER_SOLO_EN_MESA");
        verifyNoInteractions(pedidos, cocina);
    }

    @Test
    void paraLlevar_sinNombre_422_sinConsultarLaCarta() {
        assertThatThrownBy(() -> servicio.paraLlevar("  ", 2L, List.of(new LineaSolicitada(1L, null, 1))))
                .hasFieldOrPropertyWithValue("codigo", "CLIENTE_INVALIDO");
        verifyNoInteractions(catalogo, cuentas, pedidos, cocina);
    }

    // ---- HU-09 ------------------------------------------------------------------------------

    @Test
    void notaYAcompanamientosQuitados_lleganAlDetalleYALaComanda_hu09() {
        ProductoVendible conGuarniciones = new ProductoVendible(1L, null, "Ceviche de pescado", Dinero.de("15.00"),
                true, false, true, java.util.Map.of(2L, "Cebolla", 3L, "Camote"));
        List<LineaSolicitada> lineas = List.of(new LineaSolicitada(1L, null, 1, "sin aji", List.of(2L)));
        when(catalogo.cotizar(lineas)).thenReturn(List.of(Optional.of(conGuarniciones)));
        persistenciaSimulada();

        PedidoRegistrado r = servicio.enMesa(5, 2L, lineas);

        DetallePedido detalle = r.pedido().getDetalles().get(0);
        assertThat(detalle.getNota()).isEqualTo("sin aji");
        assertThat(detalle.getSinAcompanamientos()).extracting(a -> a.nombre()).containsExactly("Cebolla");
        assertThat(r.cuenta().getTotal()).as("RN-01").isEqualTo(Dinero.de("15.00"));
        ArgumentCaptor<ComandaRegistrada> comanda = ArgumentCaptor.forClass(ComandaRegistrada.class);
        verify(cocina).comandaRegistrada(comanda.capture());
        assertThat(comanda.getValue().items().get(0).sin()).containsExactly("Cebolla");
        assertThat(comanda.getValue().items().get(0).nota()).isEqualTo("sin aji");
    }

    @Test
    void acompanamientoAjeno_422_yNoAbreLaCuenta_hu09() {
        List<LineaSolicitada> lineas = List.of(new LineaSolicitada(1L, null, 1, null, List.of(99L)));
        when(catalogo.cotizar(lineas)).thenReturn(List.of(Optional.of(CEVICHE)));

        assertThatThrownBy(() -> servicio.enMesa(5, 2L, lineas))
                .hasFieldOrPropertyWithValue("codigo", "ACOMPANAMIENTO_NO_PERTENECE");
        verify(cuentas, never()).guardar(any());
    }

    // ---- HU-10 ------------------------------------------------------------------------------

    private static Cuenta mesa5Abierta(String total) {
        return Cuenta.reconstituir(20L, TipoCuenta.MESA, new NumeroMesa(5), null, EstadoCuenta.ABIERTA,
                Dinero.de(total), AHORA, 4L);
    }

    @Test
    void agregarACuenta_mismaCuenta_totalAcumulado_yComanda_hu10() {
        List<LineaSolicitada> lineas = List.of(new LineaSolicitada(1L, null, 1));
        when(cuentas.buscarPorId(20L)).thenReturn(Optional.of(mesa5Abierta("30.00")));
        when(catalogo.cotizar(lineas)).thenReturn(List.of(Optional.of(CEVICHE)));
        persistenciaSimulada();

        PedidoRegistrado r = servicio.agregarACuenta(20L, 2L, lineas);

        assertThat(r.cuenta().getId()).isEqualTo(20L);
        assertThat(r.cuenta().getTotal()).isEqualTo(Dinero.de("45.00"));
        assertThat(r.pedido().getCuentaId()).isEqualTo(20L);
        ArgumentCaptor<Cuenta> guardada = ArgumentCaptor.forClass(Cuenta.class);
        verify(cuentas).guardar(guardada.capture());
        assertThat(guardada.getValue().getVersion()).as("regla 11: se guarda con la version leida").isEqualTo(4L);
        verify(cocina).comandaRegistrada(any());
        verify(cuentas, never()).existeAbiertaEnMesa(any());
    }

    @Test
    void agregarACuenta_soloBebidas_noNotifica_rn17() {
        List<LineaSolicitada> lineas = List.of(new LineaSolicitada(7L, 3L, 1));
        when(cuentas.buscarPorId(20L)).thenReturn(Optional.of(mesa5Abierta("30.00")));
        when(catalogo.cotizar(lineas)).thenReturn(List.of(Optional.of(INCA_KOLA)));
        persistenciaSimulada();

        assertThat(servicio.agregarACuenta(20L, 2L, lineas).pedido().getEstado()).isEqualTo(EstadoPedido.ENTREGADO);
        verifyNoInteractions(cocina);
    }

    @Test
    void agregarACuenta_inexistente_404() {
        when(cuentas.buscarPorId(99L)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> servicio.agregarACuenta(99L, 2L, List.of(new LineaSolicitada(1L, null, 1))))
                .isInstanceOf(RecursoNoEncontradoException.class)
                .hasFieldOrPropertyWithValue("codigo", "CUENTA_NO_ENCONTRADA");
        verifyNoInteractions(catalogo, pedidos, cocina, mesas);
    }

    @Test
    void agregarACuenta_paraLlevar_422_sinConsultarLaCarta_rn18() {
        when(cuentas.buscarPorId(30L)).thenReturn(Optional.of(Cuenta.reconstituir(30L, TipoCuenta.PARA_LLEVAR, null,
                "Rosa", EstadoCuenta.ABIERTA, Dinero.de("15"), AHORA, 1L)));

        assertThatThrownBy(() -> servicio.agregarACuenta(30L, 2L, List.of(new LineaSolicitada(1L, null, 1))))
                .isInstanceOf(ReglaNegocioException.class)
                .hasFieldOrPropertyWithValue("codigo", "CUENTA_NO_ES_DE_MESA");
        verifyNoInteractions(catalogo, pedidos, cocina, mesas);
        verify(cuentas, never()).guardar(any());
    }

    @Test
    void agregarACuenta_pagada_409_rn09() {
        when(cuentas.buscarPorId(20L)).thenReturn(Optional.of(Cuenta.reconstituir(20L, TipoCuenta.MESA,
                new NumeroMesa(5), null, EstadoCuenta.PAGADA, Dinero.de("30"), AHORA, 5L)));

        assertThatThrownBy(() -> servicio.agregarACuenta(20L, 2L, List.of(new LineaSolicitada(1L, null, 1))))
                .isInstanceOf(ConflictoNegocioException.class)
                .hasFieldOrPropertyWithValue("codigo", "CUENTA_PAGADA");
        verifyNoInteractions(catalogo, pedidos, cocina, mesas);
    }

    @Test
    void sinItems_422_sinConsultarLaCarta() {
        assertThatThrownBy(() -> servicio.enMesa(5, 2L, List.of()))
                .hasFieldOrPropertyWithValue("codigo", "PEDIDO_VACIO");
        verifyNoInteractions(catalogo);
    }

    @Test
    void demasiadosItems_422_sinConsultarLaCarta() {
        List<LineaSolicitada> lineas = Collections.nCopies(31, new LineaSolicitada(1L, null, 1));

        assertThatThrownBy(() -> servicio.enMesa(5, 2L, lineas))
                .hasFieldOrPropertyWithValue("codigo", "PEDIDO_DEMASIADO_GRANDE");
        verifyNoInteractions(catalogo);
    }

    // ---- HU-13: taper -----------------------------------------------------------------------

    private static final ProductoVendible TAPER =
            new ProductoVendible(9L, null, "Taper", Dinero.de("1.00"), false, true, true);

    @Test
    void agregarTaper_enMesa_sumaAlTotal_yNoVaACocina_hu13() {
        when(cuentas.buscarPorId(20L)).thenReturn(Optional.of(mesa5Abierta("30.00")));
        when(catalogo.taper()).thenReturn(Optional.of(TAPER));
        persistenciaSimulada();

        PedidoRegistrado r = servicio.agregarTaper(20L, 2L, 2);

        assertThat(r.cuenta().getTotal()).isEqualTo(Dinero.de("32.00"));
        assertThat(r.pedido().getEstado()).as("RN-06/RN-17").isEqualTo(EstadoPedido.ENTREGADO);
        assertThat(r.pedido().getDetalles()).singleElement().satisfies(d -> {
            assertThat(d.esTaper()).isTrue();
            assertThat(d.getPrecioUnitario()).isEqualTo(Dinero.de("1.00"));
            assertThat(d.getCantidad()).isEqualTo(2);
        });
        verifyNoInteractions(cocina);
    }

    @Test
    void agregarTaper_paraLlevar_422_sinConsultarLaCarta_rn05() {
        when(cuentas.buscarPorId(30L)).thenReturn(Optional.of(Cuenta.reconstituir(30L, TipoCuenta.PARA_LLEVAR, null,
                "Rosa", EstadoCuenta.ABIERTA, Dinero.de("15"), AHORA, 1L)));

        assertThatThrownBy(() -> servicio.agregarTaper(30L, 2L, 1))
                .isInstanceOf(ReglaNegocioException.class)
                .hasFieldOrPropertyWithValue("codigo", "TAPER_SOLO_EN_MESA");
        verifyNoInteractions(catalogo, pedidos, cocina, mesas);
        verify(cuentas, never()).guardar(any());
    }

    @Test
    void agregarTaper_sinTaperEnLaCarta_422() {
        when(cuentas.buscarPorId(20L)).thenReturn(Optional.of(mesa5Abierta("30.00")));
        when(catalogo.taper()).thenReturn(Optional.empty());

        assertThatThrownBy(() -> servicio.agregarTaper(20L, 2L, 1))
                .hasFieldOrPropertyWithValue("codigo", "TAPER_NO_DISPONIBLE");
        verify(cuentas, never()).guardar(any());
    }

    @Test
    void agregarTaper_cuentaPagada_409_rn09() {
        when(cuentas.buscarPorId(20L)).thenReturn(Optional.of(Cuenta.reconstituir(20L, TipoCuenta.MESA,
                new NumeroMesa(5), null, EstadoCuenta.PAGADA, Dinero.de("30"), AHORA, 5L)));

        assertThatThrownBy(() -> servicio.agregarTaper(20L, 2L, 1))
                .hasFieldOrPropertyWithValue("codigo", "CUENTA_PAGADA");
        verifyNoInteractions(catalogo);
    }

    @Test
    void agregarTaper_inexistente_404() {
        when(cuentas.buscarPorId(99L)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> servicio.agregarTaper(99L, 2L, 1))
                .hasFieldOrPropertyWithValue("codigo", "CUENTA_NO_ENCONTRADA");
    }
}
