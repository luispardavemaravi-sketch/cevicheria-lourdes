package pe.cevicherialourdes.caja.domain.model;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.Test;

import pe.cevicherialourdes.shared.domain.exception.ConflictoNegocioException;
import pe.cevicherialourdes.shared.domain.exception.ReglaNegocioException;
import pe.cevicherialourdes.shared.domain.model.Dinero;

/** HU-21: arqueo y cierre. */
class CierreCajaTest {

    private static final LocalDate HOY = LocalDate.of(2026, 12, 6);
    private static final Instant ABIERTA_EN = Instant.parse("2026-12-06T12:30:00Z");
    private static final Instant AHORA = Instant.parse("2026-12-06T20:10:00Z");
    /** Efectivo S/ 120.50, Yape S/ 80.00. */
    private static final VentasPorMetodo VENTAS = VentasPorMetodo.de(Map.of(
            MetodoPago.EFECTIVO, Dinero.de("120.50"), MetodoPago.YAPE, Dinero.de("80.00")));

    private static final CuentasSinCobrar DOS_ABIERTAS = new CuentasSinCobrar(2, List.of(
            new CuentasSinCobrar.CuentaSinCobrar(30L, "PARA_LLEVAR", null, "Rosa", new BigDecimal("15.00"),
                    Instant.parse("2026-12-04T15:00:00Z")),
            new CuentasSinCobrar.CuentaSinCobrar(31L, "MESA", 5, null, new BigDecimal("42.00"), ABIERTA_EN)));

    /** Sencillo inicial S/ 50.00: esperado en efectivo = 170.50. */
    private static Caja abierta() {
        return Caja.reconstituir(7L, HOY, Dinero.de("50.00"), EstadoCaja.ABIERTA, 1L, ABIERTA_EN, null, null);
    }

    @Test
    void esperado_esSencilloMasCobrosEnEfectivo_sinYape() {
        assertThat(abierta().efectivoEsperado(VENTAS)).isEqualTo(Dinero.de("170.50"));
    }

    @Test
    void cuadra_cierraSinObservacion_conDiferenciaCero() {
        Caja caja = abierta();

        caja.cerrar(VENTAS, CuentasSinCobrar.NINGUNA, Dinero.de("170.50"), null, 1L, AHORA);

        assertThat(caja.getEstado()).isEqualTo(EstadoCaja.CERRADA);
        assertThat(caja.getDiferencia()).isEqualTo(Dinero.de("0.00"));
        assertThat(caja.getEfectivoContado()).isEqualTo(Dinero.de("170.50"));
        assertThat(caja.getObservacion()).isNull();
        assertThat(caja.getCerradaPor()).isEqualTo(1L);
        assertThat(caja.getCerradaEn()).isEqualTo(AHORA);
    }

    @Test
    void falta_diferenciaNegativa_conObservacion() {
        Caja caja = abierta();

        caja.cerrar(VENTAS, CuentasSinCobrar.NINGUNA, Dinero.de("165.40"), "  Vuelto mal   dado ", 1L, AHORA);

        assertThat(caja.getDiferencia()).isEqualTo(Dinero.de("-5.10"));
        assertThat(caja.getObservacion()).isEqualTo("Vuelto mal dado");
    }

    @Test
    void sobra_diferenciaPositiva_conObservacion() {
        Caja caja = abierta();

        caja.cerrar(VENTAS, CuentasSinCobrar.NINGUNA, Dinero.de("171.00"), "Propina en caja", 1L, AHORA);

        assertThat(caja.getDiferencia()).isEqualTo(Dinero.de("0.50"));
    }

    @Test
    void conDiferencia_sinObservacion_422_yNoCierra() {
        Caja caja = abierta();

        assertThatThrownBy(() -> caja.cerrar(VENTAS, CuentasSinCobrar.NINGUNA, Dinero.de("170.49"), "   ", 1L, AHORA))
                .isInstanceOf(ReglaNegocioException.class)
                .hasFieldOrPropertyWithValue("codigo", "OBSERVACION_REQUERIDA");
        assertThat(caja.estaAbierta()).isTrue();
        assertThat(caja.getDiferencia()).isNull();
    }

    @Test
    void observacionDeMasDe200_422() {
        assertThatThrownBy(() -> abierta().cerrar(VENTAS, CuentasSinCobrar.NINGUNA, Dinero.de("170.50"), "x".repeat(201), 1L, AHORA))
                .hasFieldOrPropertyWithValue("codigo", "OBSERVACION_INVALIDA");
    }

    @Test
    void conCuentasAbiertas_409_rn11() {
        Caja caja = abierta();

        assertThatThrownBy(() -> caja.cerrar(VENTAS, DOS_ABIERTAS, Dinero.de("170.50"), null, 1L, AHORA))
                .isInstanceOf(ConflictoNegocioException.class)
                .hasFieldOrPropertyWithValue("codigo", "CUENTAS_ABIERTAS")
                .satisfies(e -> {
                    var detalles = ((ConflictoNegocioException) e).getDetalles();
                    assertThat(detalles).containsEntry("totalCuentas", 2L);
                    assertThat(detalles.get("cuentas")).isEqualTo(DOS_ABIERTAS.primeras());
                });
        assertThat(caja.estaAbierta()).isTrue();
    }

    @Test
    void yaCerrada_409_noSeCierraDosVeces() {
        Caja caja = abierta();
        caja.cerrar(VENTAS, CuentasSinCobrar.NINGUNA, Dinero.de("170.50"), null, 1L, AHORA);

        assertThatThrownBy(() -> caja.cerrar(VENTAS, CuentasSinCobrar.NINGUNA, Dinero.de("170.50"), null, 1L, AHORA))
                .isInstanceOf(ConflictoNegocioException.class)
                .hasFieldOrPropertyWithValue("codigo", "CAJA_YA_CERRADA");
    }

    @Test
    void contadoNegativoONulo_422() {
        assertThatThrownBy(() -> abierta().cerrar(VENTAS, CuentasSinCobrar.NINGUNA, Dinero.de("-0.01"), "x", 1L, AHORA))
                .hasFieldOrPropertyWithValue("codigo", "EFECTIVO_CONTADO_INVALIDO");
        assertThatThrownBy(() -> abierta().cerrar(VENTAS, CuentasSinCobrar.NINGUNA, null, "x", 1L, AHORA))
                .hasFieldOrPropertyWithValue("codigo", "EFECTIVO_CONTADO_INVALIDO");
    }

    @Test
    void sinUsuarioQueCierra_noSeCierra() {
        assertThatThrownBy(() -> abierta().cerrar(VENTAS, CuentasSinCobrar.NINGUNA, Dinero.de("170.50"), null, null, AHORA))
                .isInstanceOf(NullPointerException.class).hasMessageContaining("cerradaPor");
    }

    @Test
    void sinVentas_esperadoEsElSencillo_yLosMetodosSalenEnCero() {
        VentasPorMetodo nada = VentasPorMetodo.de(Map.of());

        assertThat(nada.comoMapa()).containsOnlyKeys(MetodoPago.EFECTIVO, MetodoPago.YAPE)
                .allSatisfy((m, monto) -> assertThat(monto).isEqualTo(Dinero.CERO));
        assertThat(nada.total()).isEqualTo(Dinero.CERO);
        assertThat(abierta().efectivoEsperado(nada)).isEqualTo(Dinero.de("50.00"));
        assertThat(VENTAS.total()).isEqualTo(Dinero.de("200.50"));
    }
}
