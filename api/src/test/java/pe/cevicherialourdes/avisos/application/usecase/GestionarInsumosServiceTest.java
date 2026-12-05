package pe.cevicherialourdes.avisos.application.usecase;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.util.List;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import pe.cevicherialourdes.avisos.domain.model.Insumo;
import pe.cevicherialourdes.avisos.domain.model.InsumoSolicitado;
import pe.cevicherialourdes.avisos.domain.port.out.InsumoRepositorio;
import pe.cevicherialourdes.shared.domain.model.Pagina;
import pe.cevicherialourdes.shared.domain.model.Paginacion;

@ExtendWith(MockitoExtension.class)
class GestionarInsumosServiceTest {

    @Mock InsumoRepositorio insumos;

    @Test
    void listar_delegaElFiltro() {
        Paginacion p = new Paginacion(0, 100);
        when(insumos.listar(false, p)).thenReturn(new Pagina<>(List.of(), 0, 100, 0));

        assertThat(new GestionarInsumosService(insumos).listar(false, p).totalElementos()).isZero();
    }

    @SuppressWarnings("unchecked")
    @Test
    void reemplazar_validaContraLosActuales_yGuardaEnOrden() {
        when(insumos.todos()).thenReturn(List.of(Insumo.reconstituir(1L, "Ceviche", 1, true),
                Insumo.reconstituir(2L, "Camote", 2, true)));
        when(insumos.guardarTodos(any())).thenAnswer(i -> i.getArgument(0));

        new GestionarInsumosService(insumos).reemplazar(List.of(new InsumoSolicitado(2L, "Camote", false),
                new InsumoSolicitado(1L, "Ceviche", true)));

        ArgumentCaptor<List<Insumo>> guardados = ArgumentCaptor.forClass(List.class);
        verify(insumos).guardarTodos(guardados.capture());
        assertThat(guardados.getValue()).extracting(Insumo::getId).containsExactly(2L, 1L);
        assertThat(guardados.getValue().get(0).isActivo()).isFalse();
    }

    @Test
    void reemplazar_incompleta_422_sinGuardar() {
        when(insumos.todos()).thenReturn(List.of(Insumo.reconstituir(1L, "Ceviche", 1, true),
                Insumo.reconstituir(2L, "Camote", 2, true)));

        assertThatThrownBy(() -> new GestionarInsumosService(insumos)
                .reemplazar(List.of(new InsumoSolicitado(1L, "Ceviche", true))))
                .hasFieldOrPropertyWithValue("codigo", "INSUMOS_INCOMPLETOS");
        verify(insumos, never()).guardarTodos(any());
    }
}
