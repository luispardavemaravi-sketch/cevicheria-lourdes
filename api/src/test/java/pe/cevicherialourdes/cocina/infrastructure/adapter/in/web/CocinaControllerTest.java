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

import java.time.Instant;
import java.util.List;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import pe.cevicherialourdes.cocina.domain.model.ComandaEnCola;
import pe.cevicherialourdes.cocina.domain.model.ComandaPendiente;
import pe.cevicherialourdes.cocina.domain.port.in.ConsultarColaCocinaUseCase;
import pe.cevicherialourdes.shared.domain.model.Pagina;
import pe.cevicherialourdes.shared.domain.model.Paginacion;
import pe.cevicherialourdes.support.ConfigWebPrueba;

@WebMvcTest(controllers = CocinaController.class)
@Import(ConfigWebPrueba.class)
class CocinaControllerTest {

    private static final String URL = "/api/v1/cocina/cola";

    @Autowired MockMvc mvc;
    @MockitoBean ConsultarColaCocinaUseCase cola;

    @Test
    void comoCocina_200_conMinutosNotaYSin() throws Exception {
        var comanda = new ComandaPendiente(50L, 20L, 5, null, Instant.parse("2026-12-06T15:00:00Z"), List.of(
                new ComandaPendiente.Item(101L, "Ceviche de pescado", 2, "bien picante", List.of("Cebolla"))));
        when(cola.cola(any())).thenReturn(new Pagina<>(List.of(new ComandaEnCola(comanda, 12)), 0, 50, 1));

        mvc.perform(get(URL).with(cocina()))
           .andExpect(status().isOk())
           .andExpect(jsonPath("$.contenido[0].pedidoId").value(50))
           .andExpect(jsonPath("$.contenido[0].mesa").value(5))
           .andExpect(jsonPath("$.contenido[0].cliente").doesNotExist())
           .andExpect(jsonPath("$.contenido[0].minutosEspera").value(12))
           .andExpect(jsonPath("$.contenido[0].items[0].descripcion").value("Ceviche de pescado"))
           .andExpect(jsonPath("$.contenido[0].items[0].nota").value("bien picante"))
           .andExpect(jsonPath("$.contenido[0].items[0].sin[0]").value("Cebolla"))
           .andExpect(jsonPath("$.totalElementos").value(1));

        verify(cola).cola(new Paginacion(0, 50));
    }

    @Test
    void paginacionPersonalizada_yTamanoAcotado() throws Exception {
        when(cola.cola(any())).thenReturn(new Pagina<>(List.of(), 2, 100, 0));

        mvc.perform(get(URL).param("page", "2").param("size", "500").with(cocina())).andExpect(status().isOk());

        verify(cola).cola(new Paginacion(2, 100));
    }

    @Test
    void paginaNoNumerica_400() throws Exception {
        mvc.perform(get(URL).param("page", "abc").with(cocina()))
           .andExpect(status().isBadRequest())
           .andExpect(jsonPath("$.code").value("PARAMETRO_INVALIDO"));
        verifyNoInteractions(cola);
    }

    @Test
    void sinToken_401() throws Exception {
        mvc.perform(get(URL)).andExpect(status().isUnauthorized());
        verifyNoInteractions(cola);
    }

    @Test
    void comoMozo_403() throws Exception {
        mvc.perform(get(URL).with(mozo()))
           .andExpect(status().isForbidden())
           .andExpect(jsonPath("$.code").value("ACCESO_DENEGADO"));
        verifyNoInteractions(cola);
    }

    @Test
    void comoAdmin_200_heredaCocina_rn16() throws Exception {
        when(cola.cola(any())).thenReturn(new Pagina<>(List.of(), 0, 50, 0));

        mvc.perform(get(URL).with(admin())).andExpect(status().isOk());
    }
}
