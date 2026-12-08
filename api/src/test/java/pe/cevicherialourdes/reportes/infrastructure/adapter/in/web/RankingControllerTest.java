package pe.cevicherialourdes.reportes.infrastructure.adapter.in.web;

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

import pe.cevicherialourdes.reportes.domain.model.PlatoVendido;
import pe.cevicherialourdes.reportes.domain.model.RangoFechas;
import pe.cevicherialourdes.reportes.domain.model.RankingPlatos;
import pe.cevicherialourdes.reportes.domain.port.in.ConsultarGananciaMesUseCase;
import pe.cevicherialourdes.reportes.domain.port.in.ConsultarRankingUseCase;
import pe.cevicherialourdes.reportes.domain.port.in.ConsultarVentasDiaUseCase;
import pe.cevicherialourdes.shared.domain.exception.ReglaNegocioException;
import pe.cevicherialourdes.shared.domain.model.Dinero;
import pe.cevicherialourdes.shared.domain.model.Pagina;
import pe.cevicherialourdes.shared.domain.model.Paginacion;
import pe.cevicherialourdes.support.ConfigWebPrueba;

/** HU-26. Sin recurso por id: no hay 404 ni 409 que probar. */
@WebMvcTest(controllers = ReportesController.class)
@Import(ConfigWebPrueba.class)
class RankingControllerTest {

    private static final String URL = "/api/v1/reportes/ranking";

    @Autowired MockMvc mvc;
    @MockitoBean ConsultarVentasDiaUseCase ventasDia;
    @MockitoBean ConsultarGananciaMesUseCase gananciaMes;
    @MockitoBean ConsultarRankingUseCase ranking;

    private static RankingPlatos resultado() {
        return new RankingPlatos(new RangoFechas(LocalDate.of(2026, 11, 1), LocalDate.of(2026, 11, 30)),
                new Pagina<>(List.of(new PlatoVendido(1, 1L, "Ceviche de pescado", 120, Dinero.de("3000.00")),
                        new PlatoVendido(2, 4L, "Chaufa de mariscos", 80, Dinero.de("2000.00"))), 0, 20, 2));
    }

    @Test
    void comoAdmin_200_conRangoYPosiciones() throws Exception {
        when(ranking.ranking(any(), any(), any())).thenReturn(resultado());

        mvc.perform(get(URL).param("desde", "2026-11-01").param("hasta", "2026-11-30").with(admin()))
           .andExpect(status().isOk())
           .andExpect(jsonPath("$.desde").value("2026-11-01"))
           .andExpect(jsonPath("$.hasta").value("2026-11-30"))
           .andExpect(jsonPath("$.platos.contenido[0].posicion").value(1))
           .andExpect(jsonPath("$.platos.contenido[0].nombre").value("Ceviche de pescado"))
           .andExpect(jsonPath("$.platos.contenido[0].cantidad").value(120))
           .andExpect(jsonPath("$.platos.contenido[0].importe").value(3000.00))
           .andExpect(jsonPath("$.platos.contenido[1].posicion").value(2))
           .andExpect(jsonPath("$.platos.totalElementos").value(2));

        verify(ranking).ranking(LocalDate.of(2026, 11, 1), LocalDate.of(2026, 11, 30), new Paginacion(0, 20));
    }

    @Test
    void sinFechas_delegaConNulos_yPaginacionAcotada() throws Exception {
        when(ranking.ranking(any(), any(), any())).thenReturn(resultado());

        mvc.perform(get(URL).param("page", "1").param("size", "500").with(admin())).andExpect(status().isOk());

        verify(ranking).ranking(null, null, new Paginacion(1, 100));
    }

    @Test
    void fechaMalFormada_400() throws Exception {
        mvc.perform(get(URL).param("desde", "01/11/2026").with(admin()))
           .andExpect(status().isBadRequest())
           .andExpect(jsonPath("$.code").value("PARAMETRO_INVALIDO"));
        verifyNoInteractions(ranking);
    }

    @Test
    void sinToken_401() throws Exception {
        mvc.perform(get(URL)).andExpect(status().isUnauthorized());
        verifyNoInteractions(ranking);
    }

    @Test
    void mozoYCocina_403_soloAdmin() throws Exception {
        mvc.perform(get(URL).with(mozo()))
           .andExpect(status().isForbidden())
           .andExpect(jsonPath("$.code").value("ACCESO_DENEGADO"));
        mvc.perform(get(URL).with(cocina())).andExpect(status().isForbidden());
        verifyNoInteractions(ranking);
    }

    @Test
    void rangoInvalido_422() throws Exception {
        when(ranking.ranking(any(), any(), any()))
                .thenThrow(new ReglaNegocioException("RANGO_DEMASIADO_GRANDE", "Maximo un ano"));

        mvc.perform(get(URL).param("desde", "2025-01-01").param("hasta", "2026-01-01").with(admin()))
           .andExpect(status().isUnprocessableEntity())
           .andExpect(jsonPath("$.code").value("RANGO_DEMASIADO_GRANDE"));
    }
}
