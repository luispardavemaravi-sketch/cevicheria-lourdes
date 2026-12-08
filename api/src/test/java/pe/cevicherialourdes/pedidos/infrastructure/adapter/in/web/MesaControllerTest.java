package pe.cevicherialourdes.pedidos.infrastructure.adapter.in.web;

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

import pe.cevicherialourdes.pedidos.domain.model.NumeroMesa;
import pe.cevicherialourdes.pedidos.domain.model.SituacionMesa;
import pe.cevicherialourdes.pedidos.domain.port.in.ConsultarMesasUseCase;
import pe.cevicherialourdes.shared.domain.model.Dinero;
import pe.cevicherialourdes.support.ConfigWebPrueba;

/** HU-11. Un GET sin parametros: no hay 400 de validacion ni errores de negocio que probar. */
@WebMvcTest(controllers = MesaController.class)
@Import(ConfigWebPrueba.class)
class MesaControllerTest {

    private static final String URL = "/api/v1/mesas";

    @Autowired MockMvc mvc;
    @MockitoBean ConsultarMesasUseCase consultar;

    @Test
    void comoMozo_200_conLosTresEstados() throws Exception {
        when(consultar.mesas()).thenReturn(List.of(
                SituacionMesa.libre(new NumeroMesa(1)),
                SituacionMesa.ocupada(new NumeroMesa(2), 20L, Dinero.de("35.00"),
                        Instant.parse("2026-12-06T15:00:00Z"), 0),
                SituacionMesa.ocupada(new NumeroMesa(3), 21L, Dinero.de("12.50"),
                        Instant.parse("2026-12-06T15:10:00Z"), 2)));

        mvc.perform(get(URL).with(mozo()))
           .andExpect(status().isOk())
           .andExpect(jsonPath("$.length()").value(3))
           .andExpect(jsonPath("$[0].numero").value(1))
           .andExpect(jsonPath("$[0].estado").value("LIBRE"))
           .andExpect(jsonPath("$[0].cuentaId").doesNotExist())
           .andExpect(jsonPath("$[0].total").doesNotExist())
           .andExpect(jsonPath("$[0].pedidosListos").value(0))
           .andExpect(jsonPath("$[1].estado").value("OCUPADA"))
           .andExpect(jsonPath("$[1].cuentaId").value(20))
           .andExpect(jsonPath("$[1].total").value(35.00))
           .andExpect(jsonPath("$[1].abiertaEn").value("2026-12-06T15:00:00Z"))
           .andExpect(jsonPath("$[2].estado").value("PEDIDO_LISTO"))
           .andExpect(jsonPath("$[2].pedidosListos").value(2));
    }

    @Test
    void comoAdmin_200_heredaMozo_rn16() throws Exception {
        when(consultar.mesas()).thenReturn(List.of());

        mvc.perform(get(URL).with(admin())).andExpect(status().isOk());
    }

    @Test
    void sinToken_401() throws Exception {
        mvc.perform(get(URL)).andExpect(status().isUnauthorized());
        verifyNoInteractions(consultar);
    }

    @Test
    void comoCocina_403() throws Exception {
        mvc.perform(get(URL).with(cocina()))
           .andExpect(status().isForbidden())
           .andExpect(jsonPath("$.code").value("ACCESO_DENEGADO"));
        verifyNoInteractions(consultar);
    }
}
