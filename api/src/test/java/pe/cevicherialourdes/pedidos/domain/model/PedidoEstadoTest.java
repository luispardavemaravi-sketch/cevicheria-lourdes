package pe.cevicherialourdes.pedidos.domain.model;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.Instant;
import java.util.List;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;

import pe.cevicherialourdes.shared.domain.exception.ConflictoNegocioException;
import pe.cevicherialourdes.shared.domain.model.Dinero;

/** HU-15: marcar LISTO y deshacer en 10 s. */
class PedidoEstadoTest {

    private static final Instant CREADO = Instant.parse("2026-12-06T15:00:00Z");
    private static final Instant LISTO_EN = Instant.parse("2026-12-06T15:12:00Z");

    private static Pedido en(EstadoPedido estado, Instant listoEn) {
        return Pedido.reconstituir(1L, 20L, 2L, estado, CREADO, listoEn, null, List.of(
                DetallePedido.reconstituir(10L, 1L, null, "Ceviche de pescado", 1, Dinero.de("15.00"), true, false)),
                3L);
    }

    @Test
    void marcarListo_desdePendiente_guardaLaHoraDelBackend() {
        Pedido pedido = en(EstadoPedido.PENDIENTE, null);

        pedido.marcarListo(LISTO_EN);

        assertThat(pedido.getEstado()).isEqualTo(EstadoPedido.LISTO);
        assertThat(pedido.getListoEn()).isEqualTo(LISTO_EN);
        assertThat(pedido.deshacerHasta()).isEqualTo(LISTO_EN.plusSeconds(10));
        assertThat(pedido.getVersion()).as("la version la sube la persistencia").isEqualTo(3L);
    }

    @ParameterizedTest
    @EnumSource(value = EstadoPedido.class, names = "PENDIENTE", mode = EnumSource.Mode.EXCLUDE)
    void marcarListo_desdeOtroEstado_409(EstadoPedido estado) {
        Pedido pedido = en(estado, estado == EstadoPedido.LISTO ? LISTO_EN : null);

        assertThatThrownBy(() -> pedido.marcarListo(LISTO_EN.plusSeconds(1)))
                .isInstanceOf(ConflictoNegocioException.class)
                .hasFieldOrPropertyWithValue("codigo", "PEDIDO_NO_PENDIENTE");
        assertThat(pedido.getEstado()).isEqualTo(estado);
    }

    @Test
    void deshacer_justoA10s_sePermite() {
        Pedido pedido = en(EstadoPedido.LISTO, LISTO_EN);

        pedido.deshacerListo(LISTO_EN.plusSeconds(10));

        assertThat(pedido.getEstado()).isEqualTo(EstadoPedido.PENDIENTE);
        assertThat(pedido.getListoEn()).isNull();
        assertThat(pedido.deshacerHasta()).isNull();
    }

    @Test
    void deshacer_unMilisegundoDespuesDe10s_409() {
        Pedido pedido = en(EstadoPedido.LISTO, LISTO_EN);

        assertThatThrownBy(() -> pedido.deshacerListo(LISTO_EN.plusMillis(10_001)))
                .isInstanceOf(ConflictoNegocioException.class)
                .hasFieldOrPropertyWithValue("codigo", "DESHACER_EXPIRADO");
        assertThat(pedido.getEstado()).isEqualTo(EstadoPedido.LISTO);
        assertThat(pedido.getListoEn()).isEqualTo(LISTO_EN);
    }

    @Test
    void deshacer_siNoEstaListo_409() {
        assertThatThrownBy(() -> en(EstadoPedido.PENDIENTE, null).deshacerListo(LISTO_EN))
                .isInstanceOf(ConflictoNegocioException.class)
                .hasFieldOrPropertyWithValue("codigo", "PEDIDO_NO_LISTO");
    }

    @Test
    void marcarDeshacerYVolverAMarcar_abreUnaVentanaNueva() {
        Pedido pedido = en(EstadoPedido.PENDIENTE, null);
        pedido.marcarListo(LISTO_EN);
        pedido.deshacerListo(LISTO_EN.plusSeconds(4));

        pedido.marcarListo(LISTO_EN.plusSeconds(60));

        assertThat(pedido.deshacerHasta()).isEqualTo(LISTO_EN.plusSeconds(70));
    }

    @Test
    void cuenta_estaEnCocina_rn03() {
        Instant t = CREADO;
        assertThat(Cuenta.reconstituir(1L, TipoCuenta.MESA, new NumeroMesa(3), null, EstadoCuenta.ABIERTA,
                Dinero.CERO, t, 0L).estaEnCocina()).isTrue();
        assertThat(Cuenta.reconstituir(2L, TipoCuenta.PARA_LLEVAR, null, "Rosa", EstadoCuenta.ABIERTA,
                Dinero.CERO, t, 0L).estaEnCocina()).isFalse();
        assertThat(Cuenta.reconstituir(3L, TipoCuenta.PARA_LLEVAR, null, "Rosa", EstadoCuenta.PAGADA,
                Dinero.CERO, t, 1L).estaEnCocina()).isTrue();
    }
}
