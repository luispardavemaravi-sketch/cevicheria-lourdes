package pe.cevicherialourdes.shared.domain.model;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

class PaginacionTest {

    @Test
    void acotaPaginaYTamano() {
        assertThat(new Paginacion(-3, 0)).isEqualTo(new Paginacion(0, 1));
        assertThat(new Paginacion(2, 500).tamano()).isEqualTo(Paginacion.TAMANO_MAXIMO);
    }

    @Test
    void paginaEnorme_elDesplazamientoCabeEnUnInt() {
        Paginacion p = new Paginacion(Integer.MAX_VALUE, Integer.MAX_VALUE);

        assertThat(p.pagina()).isEqualTo(Paginacion.PAGINA_MAXIMA);
        assertThat((long) p.pagina() * p.tamano()).isLessThanOrEqualTo(Integer.MAX_VALUE);
    }
}
