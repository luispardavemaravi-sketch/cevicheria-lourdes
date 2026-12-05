package pe.cevicherialourdes.caja.domain.model;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.Instant;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

import pe.cevicherialourdes.shared.domain.exception.ReglaNegocioException;
import pe.cevicherialourdes.shared.domain.model.Dinero;

/** HU-19: RN-07 y RN-08. */
class PagoTest {

    private static final Instant AHORA = Instant.parse("2026-12-06T15:40:00Z");
    private static final CuentaPorCobrar CUENTA = new CuentaPorCobrar(20L, 5, null, Dinero.de("47.50"), 3L);

    private static Pago efectivo(String recibido) {
        return Pago.registrar(CUENTA, 7L, MetodoPago.EFECTIVO, recibido == null ? null : Dinero.de(recibido), null,
                1L, AHORA);
    }

    @Test
    void efectivo_vueltoCalculadoConDinero() {
        Pago p = efectivo("50.00");

        assertThat(p.getMonto()).isEqualTo(Dinero.de("47.50"));
        assertThat(p.getRecibido()).isEqualTo(Dinero.de("50.00"));
        assertThat(p.getVuelto()).isEqualTo(Dinero.de("2.50"));
        assertThat(p.getCajaId()).isEqualTo(7L);
        assertThat(p.getCuentaId()).isEqualTo(20L);
        assertThat(p.getNroOperacion()).isNull();
        assertThat(p.getRegistradoEn()).isEqualTo(AHORA);
        assertThat(p.getCobradoPor()).isEqualTo(1L);
    }

    @Test
    void sinUsuarioQueCobra_noSeRegistra() {
        assertThatThrownBy(() -> Pago.registrar(CUENTA, 7L, MetodoPago.YAPE, null, null, null, AHORA))
                .isInstanceOf(NullPointerException.class).hasMessageContaining("cobradoPor");
    }

    @Test
    void efectivo_exacto_vueltoCero() {
        assertThat(efectivo("47.50").getVuelto()).isEqualTo(Dinero.CERO);
    }

    @Test
    void efectivo_vueltoSinErroresDeComaFlotante() {
        CuentaPorCobrar cuenta = new CuentaPorCobrar(21L, 6, null, Dinero.de("0.30"), 1L);
        Pago p = Pago.registrar(cuenta, 7L, MetodoPago.EFECTIVO, Dinero.de("0.50"), null, 1L, AHORA);

        assertThat(p.getVuelto().monto()).isEqualByComparingTo("0.20").hasScaleOf(2);
    }

    @Test
    void efectivo_insuficiente_422_rn08() {
        assertThatThrownBy(() -> efectivo("47.49"))
                .isInstanceOf(ReglaNegocioException.class)
                .hasFieldOrPropertyWithValue("codigo", "EFECTIVO_INSUFICIENTE");
    }

    @Test
    void efectivo_sinRecibido_422() {
        assertThatThrownBy(() -> efectivo(null)).hasFieldOrPropertyWithValue("codigo", "RECIBIDO_REQUERIDO");
    }

    @Test
    void efectivo_conNroOperacion_422() {
        assertThatThrownBy(() -> Pago.registrar(CUENTA, 7L, MetodoPago.EFECTIVO, Dinero.de("50"), "123", 1L, AHORA))
                .hasFieldOrPropertyWithValue("codigo", "NRO_OPERACION_SOLO_YAPE");
    }

    @Test
    void yape_conNro_porElTotal() {
        Pago p = Pago.registrar(CUENTA, 7L, MetodoPago.YAPE, null, " 12345678 ", 1L, AHORA);

        assertThat(p.getMetodo()).isEqualTo(MetodoPago.YAPE);
        assertThat(p.getMonto()).isEqualTo(Dinero.de("47.50"));
        assertThat(p.getNroOperacion()).isEqualTo("12345678");
        assertThat(p.getRecibido()).isNull();
        assertThat(p.getVuelto()).isNull();
    }

    @ParameterizedTest
    @ValueSource(strings = {"", "   "})
    void yape_nroOpcional(String nro) {
        assertThat(Pago.registrar(CUENTA, 7L, MetodoPago.YAPE, null, nro, 1L, AHORA).getNroOperacion()).isNull();
        assertThat(Pago.registrar(CUENTA, 7L, MetodoPago.YAPE, null, null, 1L, AHORA).getNroOperacion()).isNull();
    }

    @ParameterizedTest
    @ValueSource(strings = {"12ab", "123456789012345678901"})
    void yape_nroInvalido_422(String nro) {
        assertThatThrownBy(() -> Pago.registrar(CUENTA, 7L, MetodoPago.YAPE, null, nro, 1L, AHORA))
                .hasFieldOrPropertyWithValue("codigo", "NRO_OPERACION_INVALIDO");
    }

    @Test
    void yape_conRecibido_422() {
        assertThatThrownBy(() -> Pago.registrar(CUENTA, 7L, MetodoPago.YAPE, Dinero.de("50"), null, 1L, AHORA))
                .hasFieldOrPropertyWithValue("codigo", "RECIBIDO_SOLO_EFECTIVO");
    }

    @Test
    void cuentaSinConsumo_422() {
        CuentaPorCobrar vacia = new CuentaPorCobrar(22L, 7, null, Dinero.CERO, 1L);
        assertThatThrownBy(() -> Pago.registrar(vacia, 7L, MetodoPago.YAPE, null, null, 1L, AHORA))
                .hasFieldOrPropertyWithValue("codigo", "CUENTA_SIN_CONSUMO");
    }
}
