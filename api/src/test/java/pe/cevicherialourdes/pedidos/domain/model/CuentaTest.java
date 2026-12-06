package pe.cevicherialourdes.pedidos.domain.model;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static pe.cevicherialourdes.pedidos.domain.model.PedidoTest.AHORA;
import static pe.cevicherialourdes.pedidos.domain.model.PedidoTest.ceviche;
import static pe.cevicherialourdes.pedidos.domain.model.PedidoTest.incaKola;

import java.util.List;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.NullAndEmptySource;
import org.junit.jupiter.params.provider.ValueSource;

import pe.cevicherialourdes.shared.domain.exception.ConflictoNegocioException;
import pe.cevicherialourdes.shared.domain.exception.ReglaNegocioException;
import pe.cevicherialourdes.shared.domain.model.Dinero;

class CuentaTest {

    private static Cuenta abiertaEnMesa5(Dinero total) {
        return Cuenta.reconstituir(20L, TipoCuenta.MESA, new NumeroMesa(5), null, EstadoCuenta.ABIERTA, total, AHORA,
                0L);
    }

    @Test
    void abrirEnMesa_quedaAbiertaEnCero() {
        Cuenta cuenta = Cuenta.abrirEnMesa(new NumeroMesa(5), AHORA);

        assertThat(cuenta.getTipo()).isEqualTo(TipoCuenta.MESA);
        assertThat(cuenta.getEstado()).isEqualTo(EstadoCuenta.ABIERTA);
        assertThat(cuenta.getTotal()).isEqualTo(Dinero.CERO);
        assertThat(cuenta.getMesa().valor()).isEqualTo(5);
        assertThat(cuenta.getAbiertaEn()).isEqualTo(AHORA);
    }

    @Test
    void registrarPedido_sumaElSubtotalAlTotal_yLoAsociaALaCuenta() {
        Cuenta cuenta = abiertaEnMesa5(Dinero.de("10.00"));

        Pedido pedido = cuenta.registrarPedido(2L, List.of(ceviche(1), incaKola(1)), AHORA);

        assertThat(cuenta.getTotal()).isEqualTo(Dinero.de("31.00"));
        assertThat(pedido.getCuentaId()).isEqualTo(20L);
        assertThat(pedido.getCreadoPor()).isEqualTo(2L);
    }

    // ---- HU-08: para llevar ---------------------------------------------------------------

    private static DetallePedido taper() {
        return DetallePedido.nuevo(new ProductoVendible(9L, null, "Taper", Dinero.de("1.00"), false, true, true), 1);
    }

    private static Cuenta paraLlevarGuardada() {
        return Cuenta.reconstituir(30L, TipoCuenta.PARA_LLEVAR, null, "Rosa", EstadoCuenta.ABIERTA, Dinero.CERO,
                AHORA, 0L);
    }

    @Test
    void abrirParaLlevar_aNombreDelCliente_pendienteDePago() {
        Cuenta cuenta = Cuenta.abrirParaLlevar("  Rosa   Diaz ", AHORA);

        assertThat(cuenta.getTipo()).isEqualTo(TipoCuenta.PARA_LLEVAR);
        assertThat(cuenta.getClienteNombre()).isEqualTo("Rosa Diaz");
        assertThat(cuenta.getMesa()).isNull();
        assertThat(cuenta.getEstado()).isEqualTo(EstadoCuenta.ABIERTA);
        assertThat(cuenta.admiteCocinaSinPago()).as("RN-03").isFalse();
    }

    @Test
    void abrirParaLlevar_nombreDe30_seAcepta() {
        assertThat(Cuenta.abrirParaLlevar("x".repeat(30), AHORA).getClienteNombre()).hasSize(30);
    }

    @ParameterizedTest
    @NullAndEmptySource
    @ValueSource(strings = {"   ", "1234567890123456789012345678901"})
    void abrirParaLlevar_nombreVacioOMayorA30_422(String cliente) {
        assertThatThrownBy(() -> Cuenta.abrirParaLlevar(cliente, AHORA))
                .isInstanceOf(ReglaNegocioException.class)
                .hasFieldOrPropertyWithValue("codigo", "CLIENTE_INVALIDO");
    }

    @Test
    void taperEnParaLlevar_422_ySinTocarElTotal_rn05() {
        Cuenta cuenta = paraLlevarGuardada();

        assertThatThrownBy(() -> cuenta.registrarPedido(2L, List.of(ceviche(1), taper()), AHORA))
                .isInstanceOf(ReglaNegocioException.class)
                .hasFieldOrPropertyWithValue("codigo", "TAPER_SOLO_EN_MESA");
        assertThat(cuenta.getTotal()).isEqualTo(Dinero.CERO);
    }

    @Test
    void taperEnMesa_seCobra_rn05() {
        Cuenta cuenta = abiertaEnMesa5(Dinero.CERO);

        cuenta.registrarPedido(2L, List.of(ceviche(1), taper()), AHORA);

        assertThat(cuenta.getTotal()).isEqualTo(Dinero.de("16.00"));
        assertThat(cuenta.admiteCocinaSinPago()).isTrue();
    }

    @Test
    void paraLlevar_registraElPedidoPendiente_aunqueNoVayaACocinaTodavia() {
        Pedido pedido = paraLlevarGuardada().registrarPedido(2L, List.of(ceviche(2)), AHORA);

        assertThat(pedido.getEstado()).isEqualTo(EstadoPedido.PENDIENTE);
        assertThat(pedido.getCuentaId()).isEqualTo(30L);
    }

    // ---- HU-10: agregar pedidos a una cuenta de mesa abierta -----------------------------

    @Test
    void agregarPedido_enMesaAbierta_acumulaElTotal_hu10() {
        Cuenta cuenta = abiertaEnMesa5(Dinero.de("30.00"));

        Pedido segundo = cuenta.agregarPedido(2L, List.of(incaKola(2)), AHORA);

        assertThat(cuenta.getTotal()).isEqualTo(Dinero.de("42.00"));
        assertThat(segundo.getCuentaId()).isEqualTo(20L);
    }

    @Test
    void agregarPedido_aParaLlevar_422_rn18() {
        Cuenta cuenta = paraLlevarGuardada();

        assertThatThrownBy(() -> cuenta.agregarPedido(2L, List.of(ceviche(1)), AHORA))
                .isInstanceOf(ReglaNegocioException.class)
                .hasFieldOrPropertyWithValue("codigo", "CUENTA_NO_ES_DE_MESA");
        assertThat(cuenta.getTotal()).isEqualTo(Dinero.CERO);
    }

    @Test
    void agregarPedido_aParaLlevarPagada_tambienEs422_rn18AntesQueRn09() {
        Cuenta pagada = Cuenta.reconstituir(30L, TipoCuenta.PARA_LLEVAR, null, "Rosa", EstadoCuenta.PAGADA,
                Dinero.de("15"), AHORA, 2L);

        assertThatThrownBy(pagada::exigirQueAdmitaNuevosPedidos)
                .hasFieldOrPropertyWithValue("codigo", "CUENTA_NO_ES_DE_MESA");
    }

    @Test
    void agregarPedido_aMesaPagada_409_rn09() {
        Cuenta pagada = Cuenta.reconstituir(20L, TipoCuenta.MESA, new NumeroMesa(5), null, EstadoCuenta.PAGADA,
                Dinero.de("15"), AHORA, 3L);

        assertThatThrownBy(() -> pagada.agregarPedido(2L, List.of(ceviche(1)), AHORA))
                .isInstanceOf(ConflictoNegocioException.class)
                .hasFieldOrPropertyWithValue("codigo", "CUENTA_PAGADA");
    }

    @Test
    void registrarPedido_enCuentaSinGuardar_esUnErrorDeProgramacion() {
        Cuenta nueva = Cuenta.abrirEnMesa(new NumeroMesa(5), AHORA);

        assertThatThrownBy(() -> nueva.registrarPedido(2L, List.of(ceviche(1)), AHORA))
                .isInstanceOf(IllegalStateException.class);
    }

    @Test
    void registrarPedido_enCuentaPagada_409_rn09() {
        Cuenta pagada = Cuenta.reconstituir(20L, TipoCuenta.MESA, new NumeroMesa(5), null, EstadoCuenta.PAGADA,
                Dinero.de("15"), AHORA, 3L);

        assertThatThrownBy(() -> pagada.registrarPedido(2L, List.of(ceviche(1)), AHORA))
                .isInstanceOf(ConflictoNegocioException.class)
                .hasFieldOrPropertyWithValue("codigo", "CUENTA_PAGADA");
        assertThat(pagada.getTotal()).isEqualTo(Dinero.de("15"));
    }

    @Test
    void registrarPedido_invalido_noTocaElTotal() {
        Cuenta cuenta = abiertaEnMesa5(Dinero.de("10.00"));

        assertThatThrownBy(() -> cuenta.registrarPedido(2L, List.of(), AHORA))
                .isInstanceOf(ReglaNegocioException.class);
        assertThat(cuenta.getTotal()).isEqualTo(Dinero.de("10.00"));
    }

    // ---- HU-13: taper (RN-05) -----------------------------------------------------------------

    @Test
    void agregarTaper_enMesa_pedidoEntregadoQueSumaAlTotal_hu13() {
        Cuenta cuenta = abiertaEnMesa5(Dinero.de("30.00"));

        Pedido pedido = cuenta.agregarTaper(2L, DetallePedido.nuevo(new ProductoVendible(9L, null, "Taper",
                Dinero.de("1.00"), false, true, true), 3), AHORA);

        assertThat(cuenta.getTotal()).isEqualTo(Dinero.de("33.00"));
        assertThat(pedido.getEstado()).isEqualTo(EstadoPedido.ENTREGADO);
        assertThat(pedido.vaACocina()).isFalse();
    }

    @Test
    void agregarTaper_paraLlevar_422_aunquePagada_rn05() {
        assertThatThrownBy(paraLlevarGuardada()::exigirQueAdmitaTaper)
                .isInstanceOf(ReglaNegocioException.class)
                .hasFieldOrPropertyWithValue("codigo", "TAPER_SOLO_EN_MESA");
        Cuenta pagada = Cuenta.reconstituir(30L, TipoCuenta.PARA_LLEVAR, null, "Rosa", EstadoCuenta.PAGADA,
                Dinero.de("15"), AHORA, AHORA, 2L);
        assertThatThrownBy(() -> pagada.agregarTaper(2L, taper(), AHORA))
                .hasFieldOrPropertyWithValue("codigo", "TAPER_SOLO_EN_MESA");
    }

    @Test
    void agregarTaper_mesaPagada_409() {
        Cuenta pagada = Cuenta.reconstituir(20L, TipoCuenta.MESA, new NumeroMesa(5), null, EstadoCuenta.PAGADA,
                Dinero.de("15"), AHORA, AHORA, 3L);

        assertThatThrownBy(() -> pagada.agregarTaper(2L, taper(), AHORA))
                .isInstanceOf(ConflictoNegocioException.class)
                .hasFieldOrPropertyWithValue("codigo", "CUENTA_PAGADA");
    }

    @Test
    void agregarTaper_conAlgoQueNoEsTaper_esErrorDeProgramacion() {
        assertThatThrownBy(() -> abiertaEnMesa5(Dinero.CERO).agregarTaper(2L, ceviche(1), AHORA))
                .isInstanceOf(IllegalArgumentException.class);
    }
}
