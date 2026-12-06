package pe.cevicherialourdes.cocina.infrastructure.adapter.in.web;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;
import static pe.cevicherialourdes.support.ComoUsuario.admin;
import static pe.cevicherialourdes.support.ComoUsuario.cocina;
import static pe.cevicherialourdes.support.ComoUsuario.mozo;

import java.time.LocalDate;
import java.util.List;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import pe.cevicherialourdes.cocina.domain.model.PorcionesDelDia;
import pe.cevicherialourdes.cocina.domain.model.PorcionesPlato;
import pe.cevicherialourdes.cocina.domain.port.in.ConsultarPorcionesUseCase;
import pe.cevicherialourdes.shared.domain.model.Pagina;
import pe.cevicherialourdes.shared.domain.model.Paginacion;
import pe.cevicherialourdes.support.ConfigWebPrueba;

@WebMvcTest(controllers = PorcionesController.class)
@Import(ConfigWebPrueba.class)
class PorcionesControllerTest {

    private static final String URL = "/api/v1/cocina/porciones";

    @Autowired MockMvc mvc;
    @MockitoBean ConsultarPorcionesUseCase porciones;

    @Test
    void comoCocina_200_conTotalesYPlatos_hu17() throws Exception {
        when(porciones.delDia(any())).thenReturn(new PorcionesDelDia(LocalDate.of(2026, 12, 6), new Pagina<>(List.of(
                new PorcionesPlato(1L, "Ceviche de pescado", 12, 3),
                new PorcionesPlato(2L, "Chicharron de pota", 5, 0)), 0, 50, 2), 17, 3));

        mvc.perform(get(URL).with(cocina()))
           .andExpect(status().isOk())
           .andExpect(jsonPath("$.fecha").value("2026-12-06"))
           .andExpect(jsonPath("$.totalVendidas").value(17))
           .andExpect(jsonPath("$.totalPreparadas").value(14))
           .andExpect(jsonPath("$.totalPendientes").value(3))
           .andExpect(jsonPath("$.platos.contenido[0].plato").value("Ceviche de pescado"))
           .andExpect(jsonPath("$.platos.contenido[0].vendidas").value(12))
           .andExpect(jsonPath("$.platos.contenido[0].preparadas").value(9))
           .andExpect(jsonPath("$.platos.contenido[0].pendientes").value(3))
           .andExpect(jsonPath("$.platos.totalElementos").value(2));

        verify(porciones).delDia(new Paginacion(0, 50));
    }

    @Test
    void paginacionInvalida_400() throws Exception {
        mvc.perform(get(URL).param("page", "abc").with(cocina()))
           .andExpect(status().isBadRequest())
           .andExpect(jsonPath("$.code").value("PARAMETRO_INVALIDO"));
        verifyNoInteractions(porciones);
    }

    @Test
    void sinToken401_mozo403() throws Exception {
        mvc.perform(get(URL)).andExpect(status().isUnauthorized());
        mvc.perform(get(URL).with(mozo()))
           .andExpect(status().isForbidden())
           .andExpect(jsonPath("$.code").value("ACCESO_DENEGADO"));
        verifyNoInteractions(porciones);
    }

    @Test
    void comoAdmin_200_heredaCocina_rn16() throws Exception {
        when(porciones.delDia(any())).thenReturn(new PorcionesDelDia(LocalDate.of(2026, 12, 6),
                new Pagina<>(List.of(), 0, 50, 0), 0, 0));

        mvc.perform(get(URL).with(admin())).andExpect(status().isOk());
    }
}
