package pe.cevicherialourdes.avisos.domain.model;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.ArrayList;
import java.util.List;

import org.junit.jupiter.api.Test;

import pe.cevicherialourdes.shared.domain.exception.ConflictoNegocioException;
import pe.cevicherialourdes.shared.domain.exception.ReglaNegocioException;

/** HU-30: reemplazo de la lista completa. */
class ListaDeInsumosTest {

    private static final List<Insumo> ACTUALES = List.of(
            Insumo.reconstituir(1L, "Ceviche", 1, true),
            Insumo.reconstituir(2L, "Camote", 2, true),
            Insumo.reconstituir(3L, "Cebolla", 3, true));

    @Test
    void reordenar_elOrdenEsLaPosicion() {
        List<Insumo> r = ListaDeInsumos.reemplazar(ACTUALES, List.of(
                new InsumoSolicitado(3L, "Cebolla", true),
                new InsumoSolicitado(1L, "Ceviche", true),
                new InsumoSolicitado(2L, "Camote", true)));

        assertThat(r).extracting(Insumo::getId).containsExactly(3L, 1L, 2L);
        assertThat(r).extracting(Insumo::getOrden).containsExactly(1, 2, 3);
    }

    @Test
    void desactivar_renombrar_yCrear() {
        List<Insumo> r = ListaDeInsumos.reemplazar(ACTUALES, List.of(
                new InsumoSolicitado(1L, "Ceviche", true),
                new InsumoSolicitado(2L, "Camote", false),
                new InsumoSolicitado(3L, "  Cebolla   roja ", true),
                new InsumoSolicitado(null, "Limón", true)));

        assertThat(r.get(1).isActivo()).isFalse();
        assertThat(r.get(2).getNombre()).isEqualTo("Cebolla roja");
        assertThat(r.get(3).getId()).isNull();
        assertThat(r.get(3).getNombre()).isEqualTo("Limón");
        assertThat(r.get(3).getOrden()).isEqualTo(4);
    }

    @Test
    void intercambiarNombres_sePermite() {
        List<Insumo> r = ListaDeInsumos.reemplazar(ACTUALES, List.of(
                new InsumoSolicitado(1L, "Ceviche", true),
                new InsumoSolicitado(2L, "Cebolla", true),
                new InsumoSolicitado(3L, "Camote", true)));

        assertThat(r).extracting(Insumo::getNombre).containsExactly("Ceviche", "Cebolla", "Camote");
    }

    @Test
    void listaIncompleta_422_conLosQueFaltan() {
        assertThatThrownBy(() -> ListaDeInsumos.reemplazar(ACTUALES, List.of(
                new InsumoSolicitado(1L, "Ceviche", true),
                new InsumoSolicitado(null, "Camote nuevo", true))))
                .isInstanceOf(ReglaNegocioException.class)
                .hasFieldOrPropertyWithValue("codigo", "INSUMOS_INCOMPLETOS")
                .hasMessageContaining("[2, 3]");
    }

    @Test
    void listaVacia_422() {
        assertThatThrownBy(() -> ListaDeInsumos.reemplazar(ACTUALES, List.of()))
                .hasFieldOrPropertyWithValue("codigo", "INSUMOS_INCOMPLETOS");
    }

    @Test
    void idInexistente_422() {
        assertThatThrownBy(() -> ListaDeInsumos.reemplazar(ACTUALES, List.of(
                new InsumoSolicitado(1L, "Ceviche", true), new InsumoSolicitado(2L, "Camote", true),
                new InsumoSolicitado(3L, "Cebolla", true), new InsumoSolicitado(99L, "Ajo", true))))
                .isInstanceOf(ReglaNegocioException.class)
                .hasFieldOrPropertyWithValue("codigo", "INSUMO_NO_ENCONTRADO");
    }

    @Test
    void idRepetido_422() {
        assertThatThrownBy(() -> ListaDeInsumos.reemplazar(ACTUALES, List.of(
                new InsumoSolicitado(1L, "Ceviche", true), new InsumoSolicitado(2L, "Camote", true),
                new InsumoSolicitado(3L, "Cebolla", true), new InsumoSolicitado(3L, "Cebolla 2", true))))
                .hasFieldOrPropertyWithValue("codigo", "INSUMO_REPETIDO");
    }

    @Test
    void nombreDuplicadoSinDistinguirMayusculas_409() {
        assertThatThrownBy(() -> ListaDeInsumos.reemplazar(ACTUALES, List.of(
                new InsumoSolicitado(1L, "Ceviche", true), new InsumoSolicitado(2L, "Camote", true),
                new InsumoSolicitado(3L, "Cebolla", true), new InsumoSolicitado(null, "CEBOLLA", true))))
                .isInstanceOf(ConflictoNegocioException.class)
                .hasFieldOrPropertyWithValue("codigo", "INSUMO_DUPLICADO");
    }

    @Test
    void nombreEnBlanco_422() {
        assertThatThrownBy(() -> ListaDeInsumos.reemplazar(ACTUALES, List.of(
                new InsumoSolicitado(1L, "   ", true), new InsumoSolicitado(2L, "Camote", true),
                new InsumoSolicitado(3L, "Cebolla", true))))
                .hasFieldOrPropertyWithValue("codigo", "INSUMO_NOMBRE_INVALIDO");
    }

    @Test
    void masDe100_422() {
        List<InsumoSolicitado> muchos = new ArrayList<>();
        for (int i = 0; i <= ListaDeInsumos.MAXIMO; i++) {
            muchos.add(new InsumoSolicitado(null, "Insumo " + i, true));
        }
        assertThatThrownBy(() -> ListaDeInsumos.reemplazar(List.of(), muchos))
                .hasFieldOrPropertyWithValue("codigo", "DEMASIADOS_INSUMOS");
    }
}
