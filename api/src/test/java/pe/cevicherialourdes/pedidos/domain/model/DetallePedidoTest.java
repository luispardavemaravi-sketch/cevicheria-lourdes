package pe.cevicherialourdes.pedidos.domain.model;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

import pe.cevicherialourdes.shared.domain.exception.ReglaNegocioException;
import pe.cevicherialourdes.shared.domain.model.Dinero;

class DetallePedidoTest {

    private static ProductoVendible ceviche(boolean vendible) {
        return new ProductoVendible(1L, null, "Ceviche de pescado", Dinero.de("15.00"), true, false, vendible);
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
    void productoAgotadoOInactivo_422() {
        assertThatThrownBy(() -> DetallePedido.nuevo(ceviche(false), 1))
                .isInstanceOf(ReglaNegocioException.class)
                .hasFieldOrPropertyWithValue("codigo", "PRODUCTO_NO_DISPONIBLE");
    }

    @ParameterizedTest
    @ValueSource(ints = {0, -1, 100})
    void cantidadFueraDe1a99_422(int cantidad) {
        assertThatThrownBy(() -> DetallePedido.nuevo(ceviche(true), cantidad))
                .hasFieldOrPropertyWithValue("codigo", "CANTIDAD_INVALIDA");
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
