package pe.cevicherialourdes.pedidos.domain.model;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static pe.cevicherialourdes.pedidos.domain.model.PedidoTest.AHORA;
import static pe.cevicherialourdes.pedidos.domain.model.PedidoTest.ceviche;
import static pe.cevicherialourdes.pedidos.domain.model.PedidoTest.incaKola;

import java.util.List;

import org.junit.jupiter.api.Test;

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
}
