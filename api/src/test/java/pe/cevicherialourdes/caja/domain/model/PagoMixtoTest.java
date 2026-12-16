package pe.cevicherialourdes.caja.domain.model;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.Instant;
import java.util.List;

import org.junit.jupiter.api.Test;

import pe.cevicherialourdes.shared.domain.exception.ReglaNegocioException;
import pe.cevicherialourdes.shared.domain.model.Dinero;

class PagoMixtoTest {

    private static final Instant AHORA = Instant.parse("2026-12-15T18:00:00Z");
    private static final CuentaPorCobrar CUENTA = new CuentaPorCobrar(20L, 5, null, Dinero.de("45.00"), 1L);

    @Test
    void mixtoValido_creaDosPagosConVueltoSoloEnEfectivo_rn07_rn08() {
        List<Pago> pagos = Pago.registrarCobro(CUENTA, 7L, ModalidadCobro.MIXTO, Dinero.de("50.00"), "123456",
                Dinero.de("20.00"), Dinero.de("25.00"), 1L, AHORA);

        assertThat(pagos).hasSize(2);
        Pago ef = pagos.get(0);
        Pago ya = pagos.get(1);
        assertThat(ef.getMetodo()).isEqualTo(MetodoPago.EFECTIVO);
        assertThat(ef.getMonto()).isEqualTo(Dinero.de("20.00"));
        assertThat(ef.getRecibido()).isEqualTo(Dinero.de("50.00"));
        assertThat(ef.getVuelto()).isEqualTo(Dinero.de("30.00"));
        assertThat(ya.getMetodo()).isEqualTo(MetodoPago.YAPE);
        assertThat(ya.getMonto()).isEqualTo(Dinero.de("25.00"));
        assertThat(ya.getNroOperacion()).isEqualTo("123456");
        assertThat(ya.getRecibido()).isNull();
        assertThat(ya.getVuelto()).isNull();
    }

    @Test
    void erroresDeReglaDeNegocioEnMixtoYSimple() {
        assertThatThrownBy(() -> Pago.registrarCobro(CUENTA, 7L, ModalidadCobro.MIXTO, Dinero.de("20.00"), null,
                Dinero.de("20.00"), Dinero.de("20.00"), 1L, AHORA))
                .isInstanceOf(ReglaNegocioException.class)
                .hasFieldOrPropertyWithValue("codigo", "SUMA_PAGOS_NO_COINCIDE");

        assertThatThrownBy(() -> Pago.registrarCobro(CUENTA, 7L, ModalidadCobro.MIXTO, Dinero.de("45.00"), null,
                Dinero.CERO, Dinero.de("45.00"), 1L, AHORA))
                .isInstanceOf(ReglaNegocioException.class)
                .hasFieldOrPropertyWithValue("codigo", "MONTO_MIXTO_INVALIDO");

        assertThatThrownBy(() -> Pago.registrarCobro(CUENTA, 7L, ModalidadCobro.MIXTO, null, null,
                Dinero.de("20.00"), Dinero.de("25.00"), 1L, AHORA))
                .isInstanceOf(ReglaNegocioException.class)
                .hasFieldOrPropertyWithValue("codigo", "RECIBIDO_REQUERIDO");

        assertThatThrownBy(() -> Pago.registrarCobro(CUENTA, 7L, ModalidadCobro.MIXTO, Dinero.de("19.99"), null,
                Dinero.de("20.00"), Dinero.de("25.00"), 1L, AHORA))
                .isInstanceOf(ReglaNegocioException.class)
                .hasFieldOrPropertyWithValue("codigo", "EFECTIVO_INSUFICIENTE");

        assertThatThrownBy(() -> Pago.registrarCobro(CUENTA, 7L, ModalidadCobro.EFECTIVO, Dinero.de("50.00"), null,
                Dinero.de("20.00"), null, 1L, AHORA))
                .isInstanceOf(ReglaNegocioException.class)
                .hasFieldOrPropertyWithValue("codigo", "MONTO_SOLO_EN_MIXTO");

        assertThatThrownBy(() -> Pago.registrarCobro(CUENTA, 7L, ModalidadCobro.YAPE, null, null,
                null, Dinero.de("45.00"), 1L, AHORA))
                .isInstanceOf(ReglaNegocioException.class)
                .hasFieldOrPropertyWithValue("codigo", "MONTO_SOLO_EN_MIXTO");
    }
}
