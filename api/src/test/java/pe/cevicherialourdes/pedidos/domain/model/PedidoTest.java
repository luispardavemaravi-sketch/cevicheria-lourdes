package pe.cevicherialourdes.pedidos.domain.model;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.Instant;
import java.util.Collections;
import java.util.List;

import org.junit.jupiter.api.Test;

import pe.cevicherialourdes.shared.domain.exception.ReglaNegocioException;
import pe.cevicherialourdes.shared.domain.model.Dinero;

class PedidoTest {

    static final Instant AHORA = Instant.parse("2026-12-06T15:30:00Z");

    static DetallePedido ceviche(int cantidad) {
        return DetallePedido.nuevo(new ProductoVendible(1L, null, "Ceviche de pescado", Dinero.de("15.00"), true,
                false, true), cantidad);
    }

    static DetallePedido incaKola(int cantidad) {
        return DetallePedido.nuevo(new ProductoVendible(7L, 3L, "Inca Kola 1 L", Dinero.de("6.00"), false,
                false, true), cantidad);
    }

    // ---- RN-17: el estado inicial lo decide la fabrica -----------------------------------------

    @Test
    void conAlgunPlato_nacePendiente_sinFechaDeEntrega() {
        Pedido pedido = Pedido.nuevo(10L, 2L, List.of(ceviche(1), incaKola(2)), AHORA);

        assertThat(pedido.getEstado()).isEqualTo(EstadoPedido.PENDIENTE);
        assertThat(pedido.vaACocina()).isTrue();
        assertThat(pedido.getCreadoEn()).isEqualTo(AHORA);
        assertThat(pedido.getListoEn()).isNull();
        assertThat(pedido.getEntregadoEn()).isNull();
    }

    @Test
    void soloBebidas_naceEntregado_conCreacionYEntregaIgualesYSinListo_rn17() {
        Pedido pedido = Pedido.nuevo(10L, 2L, List.of(incaKola(2)), AHORA);

        assertThat(pedido.getEstado()).isEqualTo(EstadoPedido.ENTREGADO);
        assertThat(pedido.vaACocina()).isFalse();
        assertThat(pedido.getCreadoEn()).isEqualTo(AHORA);
        assertThat(pedido.getEntregadoEn()).isEqualTo(AHORA);
        assertThat(pedido.getListoEn()).as("nunca paso por cocina").isNull();
    }

    // ---- Lineas y montos ---------------------------------------------------------------------

    @Test
    void subtotal_sumaPrecioCongeladoPorCantidad() {
        Pedido pedido = Pedido.nuevo(10L, 2L, List.of(ceviche(2), incaKola(1)), AHORA);

        assertThat(pedido.subtotal()).isEqualTo(Dinero.de("36.00"));
    }

    @Test
    void comanda_soloLlevaLasLineasDeCocina_rn06() {
        Pedido pedido = Pedido.nuevo(10L, 2L, List.of(ceviche(2), incaKola(1)), AHORA);

        assertThat(pedido.detallesDeCocina()).extracting(DetallePedido::getDescripcion)
                .containsExactly("Ceviche de pescado");
    }

    @Test
    void comanda_llevaLaNotaYLosAcompanamientosQuitados_hu09() {
        DetallePedido sinCebolla = DetallePedido.nuevo(new ProductoVendible(1L, null, "Ceviche de pescado",
                Dinero.de("15.00"), true, false, true, java.util.Map.of(2L, "Cebolla")), 1, "bien picante",
                List.of(2L));
        Cuenta cuenta = Cuenta.reconstituir(20L, TipoCuenta.MESA, new NumeroMesa(5), null, EstadoCuenta.ABIERTA,
                Dinero.CERO, AHORA, 0L);

        ComandaRegistrada comanda = ComandaRegistrada.de(cuenta, cuenta.registrarPedido(2L, List.of(sinCebolla), AHORA));

        assertThat(comanda.items()).singleElement().satisfies(item -> {
            assertThat(item.nota()).isEqualTo("bien picante");
            assertThat(item.sin()).containsExactly("Cebolla");
        });
    }

    @Test
    void sinLineas_422() {
        assertThatThrownBy(() -> Pedido.nuevo(10L, 2L, List.of(), AHORA))
                .isInstanceOf(ReglaNegocioException.class)
                .hasFieldOrPropertyWithValue("codigo", "PEDIDO_VACIO");
    }

    @Test
    void masDe30Lineas_422() {
        List<DetallePedido> lineas = Collections.nCopies(31, ceviche(1));

        assertThatThrownBy(() -> Pedido.nuevo(10L, 2L, lineas, AHORA))
                .hasFieldOrPropertyWithValue("codigo", "PEDIDO_DEMASIADO_GRANDE");
    }

    @Test
    void lasLineasNoSePuedenModificarDesdeAfuera() {
        Pedido pedido = Pedido.nuevo(10L, 2L, List.of(ceviche(1)), AHORA);

        assertThatThrownBy(() -> pedido.getDetalles().add(ceviche(1)))
                .isInstanceOf(UnsupportedOperationException.class);
    }
}
