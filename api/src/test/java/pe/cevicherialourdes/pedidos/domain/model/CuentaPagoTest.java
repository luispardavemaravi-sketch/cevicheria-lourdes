package pe.cevicherialourdes.pedidos.domain.model;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.Instant;
import java.util.List;

import org.junit.jupiter.api.Test;

import pe.cevicherialourdes.shared.domain.exception.ConflictoNegocioException;
import pe.cevicherialourdes.shared.domain.model.Dinero;

/** HU-19: pagar la cuenta. */
class CuentaPagoTest {

    private static final Instant ABIERTA_EN = Instant.parse("2026-12-06T15:00:00Z");
    private static final Instant AHORA = Instant.parse("2026-12-06T15:40:00Z");

    private static Cuenta mesa5(EstadoCuenta estado, String total) {
        return Cuenta.reconstituir(20L, TipoCuenta.MESA, new NumeroMesa(5), null, estado, Dinero.de(total),
                ABIERTA_EN, estado == EstadoCuenta.PAGADA ? AHORA : null, 3L);
    }

    @Test
    void pagar_quedaPagada_conLaHora() {
        Cuenta cuenta = mesa5(EstadoCuenta.ABIERTA, "45.00");

        cuenta.pagar(AHORA);

        assertThat(cuenta.getEstado()).isEqualTo(EstadoCuenta.PAGADA);
        assertThat(cuenta.getPagadaEn()).isEqualTo(AHORA);
        assertThat(cuenta.getTotal()).isEqualTo(Dinero.de("45.00"));
        assertThat(cuenta.getVersion()).as("la version la sube la base").isEqualTo(3L);
    }

    @Test
    void pagarDosVeces_409_rn09() {
        Cuenta pagada = mesa5(EstadoCuenta.PAGADA, "45.00");

        assertThatThrownBy(() -> pagada.pagar(AHORA.plusSeconds(5)))
                .isInstanceOf(ConflictoNegocioException.class)
                .hasFieldOrPropertyWithValue("codigo", "CUENTA_PAGADA");
        assertThat(pagada.getPagadaEn()).isEqualTo(AHORA);
        assertThatThrownBy(pagada::exigirPorCobrar).hasFieldOrPropertyWithValue("codigo", "CUENTA_PAGADA");
    }

    @Test
    void pagada_noAdmitePedidos_rn09() {
        Cuenta cuenta = mesa5(EstadoCuenta.ABIERTA, "15.00");
        cuenta.pagar(AHORA);

        assertThatThrownBy(cuenta::exigirQueAdmitaNuevosPedidos)
                .hasFieldOrPropertyWithValue("codigo", "CUENTA_PAGADA");
    }

    @Test
    void sinConsumo_422() {
        assertThatThrownBy(() -> mesa5(EstadoCuenta.ABIERTA, "0").pagar(AHORA))
                .hasFieldOrPropertyWithValue("codigo", "CUENTA_SIN_CONSUMO");
    }

    @Test
    void paraLlevarPagada_entraACocina_yLaComandaLlegaALaHoraDelPago_rn03() {
        Cuenta llevar = Cuenta.reconstituir(30L, TipoCuenta.PARA_LLEVAR, null, "Rosa", EstadoCuenta.ABIERTA,
                Dinero.de("15.00"), ABIERTA_EN, null, 1L);
        Pedido pedido = Pedido.reconstituir(50L, 30L, 2L, EstadoPedido.PENDIENTE, ABIERTA_EN, null, null, List.of(
                DetallePedido.reconstituir(101L, 1L, null, "Ceviche de pescado", 1, Dinero.de("15.00"), true, false)));
        assertThat(llevar.estaEnCocina()).isFalse();

        llevar.pagar(AHORA);

        assertThat(llevar.estaEnCocina()).isTrue();
        ComandaRegistrada comanda = ComandaRegistrada.alPagarse(llevar, pedido);
        assertThat(comanda.creadoEn()).isEqualTo(AHORA);
        assertThat(comanda.cliente()).isEqualTo("Rosa");
        assertThat(comanda.mesa()).isNull();
        assertThat(comanda.items()).singleElement().extracting(ComandaRegistrada.Item::descripcion)
                .isEqualTo("Ceviche de pescado");
    }
}
