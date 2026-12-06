package pe.cevicherialourdes.pedidos.domain.model;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

import pe.cevicherialourdes.shared.domain.exception.ReglaNegocioException;
import pe.cevicherialourdes.shared.domain.model.Dinero;

class DetallePedidoTest {

    private static ProductoVendible ceviche(boolean enCarta) {
        return new ProductoVendible(1L, null, "Ceviche de pescado", Dinero.de("15.00"), true, false, enCarta);
    }

    @Test
    void congelaElPrecioDeLaCarta_rn02() {
        DetallePedido detalle = DetallePedido.nuevo(ceviche(true), 3);

        assertThat(detalle.getPrecioUnitario()).isEqualTo(Dinero.de("15.00"));
        assertThat(detalle.importe()).isEqualTo(Dinero.de("45.00"));
        assertThat(detalle.requiereCocina()).isTrue();
        assertThat(detalle.getId()).isNull();
    }

    @Test
    void productoDadoDeBaja_422_noDisponible() {
        assertThatThrownBy(() -> DetallePedido.nuevo(ceviche(false), 1))
                .isInstanceOf(ReglaNegocioException.class)
                .hasFieldOrPropertyWithValue("codigo", "PRODUCTO_NO_DISPONIBLE");
    }

    @Test
    void productoAgotado_422_agotado_hu06() {
        ProductoVendible agotado = new ProductoVendible(1L, null, "Ceviche de pescado", Dinero.de("15.00"), true,
                false, true, true, Map.of());

        assertThatThrownBy(() -> DetallePedido.nuevo(agotado, 1))
                .isInstanceOf(ReglaNegocioException.class)
                .hasFieldOrPropertyWithValue("codigo", "PRODUCTO_AGOTADO");
    }

    @ParameterizedTest
    @ValueSource(ints = {0, -1, 100})
    void cantidadFueraDe1a99_422(int cantidad) {
        assertThatThrownBy(() -> DetallePedido.nuevo(ceviche(true), cantidad))
                .hasFieldOrPropertyWithValue("codigo", "CANTIDAD_INVALIDA");
    }

    // ---- HU-09: nota y acompanamientos quitados -------------------------------------------

    /** Ceviche con sus acompanamientos de la carta: 2 = Cebolla, 3 = Camote, 4 = Lechuga. */
    private static ProductoVendible cevicheConGuarniciones() {
        return new ProductoVendible(1L, null, "Ceviche de pescado", Dinero.de("15.00"), true, false, true,
                Map.of(2L, "Cebolla", 3L, "Camote", 4L, "Lechuga"));
    }

    @Test
    void quitarAcompanamientos_noCambiaElPrecio_rn01_yQuedanOrdenadosPorNombre() {
        DetallePedido detalle = DetallePedido.nuevo(cevicheConGuarniciones(), 2, null, List.of(4L, 2L));

        assertThat(detalle.getPrecioUnitario()).isEqualTo(Dinero.de("15.00"));
        assertThat(detalle.importe()).isEqualTo(Dinero.de("30.00"));
        assertThat(detalle.getSinAcompanamientos()).extracting(AcompanamientoQuitado::nombre)
                .containsExactly("Cebolla", "Lechuga");
    }

    @Test
    void quitarTodosLosAcompanamientos_sePermite() {
        assertThat(DetallePedido.nuevo(cevicheConGuarniciones(), 1, null, List.of(2L, 3L, 4L))
                .getSinAcompanamientos()).hasSize(3);
    }

    @Test
    void acompanamientoQueNoEsDelPlato_422() {
        assertThatThrownBy(() -> DetallePedido.nuevo(cevicheConGuarniciones(), 1, null, List.of(99L)))
                .isInstanceOf(ReglaNegocioException.class)
                .hasFieldOrPropertyWithValue("codigo", "ACOMPANAMIENTO_NO_PERTENECE");
    }

    @Test
    void quitarAcompanamientoAUnProductoSinAcompanamientos_422() {
        assertThatThrownBy(() -> DetallePedido.nuevo(ceviche(true), 1, null, List.of(2L)))
                .hasFieldOrPropertyWithValue("codigo", "ACOMPANAMIENTO_NO_PERTENECE");
    }

    @Test
    void acompanamientoRepetido_422() {
        assertThatThrownBy(() -> DetallePedido.nuevo(cevicheConGuarniciones(), 1, null, List.of(2L, 2L)))
                .hasFieldOrPropertyWithValue("codigo", "ACOMPANAMIENTO_DUPLICADO");
    }

    @Test
    void nota_seLimpia_yEnBlancoEsSinNota() {
        assertThat(DetallePedido.nuevo(ceviche(true), 1, "  bien   picante ", null).getNota())
                .isEqualTo("bien picante");
        assertThat(DetallePedido.nuevo(ceviche(true), 1, "   ", null).getNota()).isNull();
        assertThat(DetallePedido.nuevo(ceviche(true), 1, null, null).getNota()).isNull();
    }

    @Test
    void nota_de80_seAcepta_de81_422() {
        assertThat(DetallePedido.nuevo(ceviche(true), 1, "x".repeat(80), null).getNota()).hasSize(80);
        assertThatThrownBy(() -> DetallePedido.nuevo(ceviche(true), 1, "x".repeat(81), null))
                .isInstanceOf(ReglaNegocioException.class)
                .hasFieldOrPropertyWithValue("codigo", "NOTA_INVALIDA");
    }

    @ParameterizedTest
    @ValueSource(ints = {0, 15, -3})
    void mesaFueraDe1a14_422(int numero) {
        assertThatThrownBy(() -> new NumeroMesa(numero))
                .isInstanceOf(ReglaNegocioException.class)
                .hasFieldOrPropertyWithValue("codigo", "MESA_INVALIDA");
    }

    @ParameterizedTest
    @ValueSource(ints = {1, 14})
    void mesasDelLocal(int numero) {
        assertThat(new NumeroMesa(numero).valor()).isEqualTo(numero);
    }
}
