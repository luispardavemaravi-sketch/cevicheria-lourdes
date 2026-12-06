package pe.cevicherialourdes.pedidos.domain.model;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static pe.cevicherialourdes.pedidos.domain.model.PedidoTest.AHORA;
import static pe.cevicherialourdes.pedidos.domain.model.PedidoTest.ceviche;

import java.time.Instant;
import java.util.List;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.NullAndEmptySource;
import org.junit.jupiter.params.provider.ValueSource;

import pe.cevicherialourdes.shared.domain.exception.ConflictoNegocioException;
import pe.cevicherialourdes.shared.domain.exception.ReglaNegocioException;
import pe.cevicherialourdes.shared.domain.model.Dinero;

/** HU-31 / RN-20. */
class AnulacionCuentaTest {

    private static final Instant ANULADA_EN = AHORA.plusSeconds(600);

    private static Cuenta mesa5(EstadoCuenta estado) {
        return Cuenta.reconstituir(20L, TipoCuenta.MESA, new NumeroMesa(5), null, estado, Dinero.de("45.00"), AHORA,
                estado == EstadoCuenta.PAGADA ? AHORA : null, 3L);
    }

    private static Cuenta anulada() {
        Cuenta c = mesa5(EstadoCuenta.ABIERTA);
        c.anular("Cliente se retiro", 1L, ANULADA_EN);
        return c;
    }

    @Test
    void abierta_quedaAnulada_conQuienCuandoYMotivoLimpio() {
        Cuenta c = mesa5(EstadoCuenta.ABIERTA);

        c.anular("  Cliente   se retiro ", 1L, ANULADA_EN);

        assertThat(c.getEstado()).isEqualTo(EstadoCuenta.ANULADA);
        assertThat(c.getAnulacion()).isEqualTo(new Cuenta.Anulacion(1L, ANULADA_EN, "Cliente se retiro"));
        assertThat(c.getTotal()).as("el consumo queda registrado, no se cobra").isEqualTo(Dinero.de("45.00"));
        assertThat(c.getPagadaEn()).isNull();
    }

    @Test
    void pagada_409_rn09() {
        assertThatThrownBy(() -> mesa5(EstadoCuenta.PAGADA).anular("x", 1L, ANULADA_EN))
                .isInstanceOf(ConflictoNegocioException.class)
                .hasFieldOrPropertyWithValue("codigo", "CUENTA_PAGADA");
    }

    @Test
    void anulada_esInmutable_409() {
        Cuenta c = anulada();

        assertThatThrownBy(() -> c.anular("otra vez", 1L, ANULADA_EN))
                .hasFieldOrPropertyWithValue("codigo", "CUENTA_ANULADA");
        assertThatThrownBy(() -> c.pagar(ANULADA_EN)).hasFieldOrPropertyWithValue("codigo", "CUENTA_ANULADA");
        assertThatThrownBy(c::exigirPorCobrar).hasFieldOrPropertyWithValue("codigo", "CUENTA_ANULADA");
        assertThatThrownBy(() -> c.agregarPedido(2L, List.of(ceviche(1)), ANULADA_EN))
                .hasFieldOrPropertyWithValue("codigo", "CUENTA_ANULADA");
        assertThat(c.getAnulacion().motivo()).isEqualTo("Cliente se retiro");
    }

    @ParameterizedTest
    @NullAndEmptySource
    @ValueSource(strings = {"   "})
    void sinMotivo_422_yNoCambia(String motivo) {
        Cuenta c = mesa5(EstadoCuenta.ABIERTA);

        assertThatThrownBy(() -> c.anular(motivo, 1L, ANULADA_EN))
                .isInstanceOf(ReglaNegocioException.class)
                .hasFieldOrPropertyWithValue("codigo", "MOTIVO_REQUERIDO");
        assertThat(c.getEstado()).isEqualTo(EstadoCuenta.ABIERTA);
        assertThat(c.getAnulacion()).isNull();
    }

    @Test
    void motivoDe200_seAcepta_de201_422() {
        Cuenta c = mesa5(EstadoCuenta.ABIERTA);
        assertThatThrownBy(() -> c.anular("x".repeat(201), 1L, ANULADA_EN))
                .hasFieldOrPropertyWithValue("codigo", "MOTIVO_INVALIDO");

        c.anular("x".repeat(200), 1L, ANULADA_EN);
        assertThat(c.getAnulacion().motivo()).hasSize(200);
    }

    @Test
    void sinUsuario_noSeAnula() {
        assertThatThrownBy(() -> mesa5(EstadoCuenta.ABIERTA).anular("x", null, ANULADA_EN))
                .isInstanceOf(NullPointerException.class).hasMessageContaining("por");
    }

    @Test
    void mesaAnulada_yaNoEstaEnCocina() {
        assertThat(mesa5(EstadoCuenta.ABIERTA).estaEnCocina()).isTrue();
        assertThat(anulada().estaEnCocina()).isFalse();
    }

    @Test
    void pedido_soloElPendienteSeAnula_loPreparadoNoSeRevierte() {
        Pedido pendiente = Pedido.reconstituir(50L, 20L, 2L, EstadoPedido.PENDIENTE, AHORA, null, null, List.of(), 0L);
        Pedido listo = Pedido.reconstituir(51L, 20L, 2L, EstadoPedido.LISTO, AHORA, AHORA, null, List.of(), 0L);

        assertThat(pendiente.anularSiPendiente()).isTrue();
        assertThat(pendiente.getEstado()).isEqualTo(EstadoPedido.ANULADO);
        assertThat(listo.anularSiPendiente()).isFalse();
        assertThat(listo.getEstado()).isEqualTo(EstadoPedido.LISTO);
        assertThatThrownBy(() -> pendiente.marcarListo(ANULADA_EN))
                .hasFieldOrPropertyWithValue("codigo", "PEDIDO_NO_PENDIENTE");
    }
}
