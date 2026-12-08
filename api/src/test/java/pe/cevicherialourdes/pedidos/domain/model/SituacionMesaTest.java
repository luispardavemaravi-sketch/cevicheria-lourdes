package pe.cevicherialourdes.pedidos.domain.model;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.Instant;

import org.junit.jupiter.api.Test;

import pe.cevicherialourdes.shared.domain.model.Dinero;

class SituacionMesaTest {

    private static final NumeroMesa MESA = new NumeroMesa(3);
    private static final Instant ABIERTA = Instant.parse("2026-12-06T15:00:00Z");

    @Test
    void sinCuenta_libre() {
        assertThat(SituacionMesa.libre(MESA).estado()).isEqualTo(EstadoMesa.LIBRE);
    }

    @Test
    void conCuentaSinListos_ocupada() {
        var s = SituacionMesa.ocupada(MESA, 10L, Dinero.de("35.00"), ABIERTA, 0);

        assertThat(s.estado()).isEqualTo(EstadoMesa.OCUPADA);
    }

    @Test
    void conCuentaYUnPedidoListo_pedidoListo() {
        var s = SituacionMesa.ocupada(MESA, 10L, Dinero.de("35.00"), ABIERTA, 1);

        assertThat(s.estado()).isEqualTo(EstadoMesa.PEDIDO_LISTO);
    }

    @Test
    void mesaLibreConDatosDeCuenta_esInconsistente() {
        assertThatThrownBy(() -> new SituacionMesa(MESA, null, Dinero.de("1.00"), null, 0))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> new SituacionMesa(MESA, null, null, null, 2))
                .isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void cuentaSinTotalOListosNegativos_esInconsistente() {
        assertThatThrownBy(() -> SituacionMesa.ocupada(MESA, 10L, null, ABIERTA, 0))
                .isInstanceOf(NullPointerException.class);
        assertThatThrownBy(() -> SituacionMesa.ocupada(MESA, 10L, Dinero.CERO, ABIERTA, -1))
                .isInstanceOf(IllegalArgumentException.class);
    }
}
