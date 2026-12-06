package pe.cevicherialourdes.cocina.domain.model;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.LocalDate;
import java.util.List;

import org.junit.jupiter.api.Test;

import pe.cevicherialourdes.shared.domain.model.Pagina;

class PorcionesPlatoTest {

    @Test
    void preparadas_sonVendidasMenosPendientes() {
        assertThat(new PorcionesPlato(1L, "Ceviche de pescado", 12, 3).preparadas()).isEqualTo(9);
        assertThat(new PorcionesPlato(1L, "Ceviche de pescado", 0, 0).preparadas()).isZero();
    }

    @Test
    void incoherente_esErrorDeProgramacion() {
        assertThatThrownBy(() -> new PorcionesPlato(1L, "Ceviche", 2, 3)).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> new PorcionesPlato(1L, "Ceviche", -1, 0)).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> new PorcionesPlato(null, "Ceviche", 1, 0)).isInstanceOf(NullPointerException.class);
    }

    @Test
    void totalesDelDia() {
        var dia = new PorcionesDelDia(LocalDate.of(2026, 12, 6), new Pagina<>(List.of(), 0, 50, 0), 20, 5);
        assertThat(dia.totalPreparadas()).isEqualTo(15);
    }
}
