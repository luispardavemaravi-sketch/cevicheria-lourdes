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
import java.util.Map;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import pe.cevicherialourdes.reportes.domain.model.MetodoCobro;
import pe.cevicherialourdes.reportes.domain.model.VentaProducto;
import pe.cevicherialourdes.reportes.domain.model.Ventas;
import pe.cevicherialourdes.reportes.domain.model.VentasDelDia;
import pe.cevicherialourdes.reportes.domain.port.in.ConsultarVentasDiaUseCase;
import pe.cevicherialourdes.shared.domain.exception.ReglaNegocioException;
import pe.cevicherialourdes.shared.domain.model.Dinero;
import pe.cevicherialourdes.support.ConfigWebPrueba;

@WebMvcTest(controllers = ReportesController.class)
@Import(ConfigWebPrueba.class)
class ReportesControllerTest {

    private static final String URL = "/api/v1/reportes/ventas-dia";

    @Autowired MockMvc mvc;
    @MockitoBean ConsultarVentasDiaUseCase ventasDia;

    @Test
    void comoAdmin_200_hu24() throws Exception {
        when(ventasDia.ventasDelDia(LocalDate.of(2026, 12, 6))).thenReturn(new VentasDelDia(LocalDate.of(2026, 12, 6),
                new Ventas(Dinero.de("51.00"), Map.of(MetodoCobro.EFECTIVO, Dinero.de("36.00"),
                        MetodoCobro.YAPE, Dinero.de("15.00")), List.of(
                        new VentaProducto(1L, null, "Ceviche de pescado", "PLATO", 3, Dinero.de("45.00")),
                        new VentaProducto(7L, 3L, "Inca Kola Personal", "BEBIDA", 1, Dinero.de("6.00"))),
                        1, 1, 2, 1)));

        mvc.perform(get(URL).param("fecha", "2026-12-06").with(admin()))
           .andExpect(status().isOk())
           .andExpect(jsonPath("$.fecha").value("2026-12-06"))
           .andExpect(jsonPath("$.total").value(51.00))
           .andExpect(jsonPath("$.porMetodo.EFECTIVO").value(36.00))
           .andExpect(jsonPath("$.porMetodo.YAPE").value(15.00))
           .andExpect(jsonPath("$.cuentas.mesa").value(1))
           .andExpect(jsonPath("$.pedidos.mesa").value(2))
           .andExpect(jsonPath("$.pedidos.paraLlevar").value(1))
           .andExpect(jsonPath("$.porProducto[0].descripcion").value("Ceviche de pescado"))
           .andExpect(jsonPath("$.porProducto[0].cantidad").value(3))
           .andExpect(jsonPath("$.porProducto[1].presentacionId").value(3));
    }

    @Test
    void sinFecha_pasaNull() throws Exception {
        when(ventasDia.ventasDelDia(null)).thenReturn(new VentasDelDia(LocalDate.of(2026, 12, 6), Ventas.NINGUNA));

        mvc.perform(get(URL).with(admin()))
           .andExpect(status().isOk())
           .andExpect(jsonPath("$.total").value(0))
           .andExpect(jsonPath("$.porMetodo.EFECTIVO").value(0));
        verify(ventasDia).ventasDelDia(null);
    }

    @Test
    void fechaMalFormada_400() throws Exception {
        mvc.perform(get(URL).param("fecha", "06/12/2026").with(admin()))
           .andExpect(status().isBadRequest())
           .andExpect(jsonPath("$.code").value("PARAMETRO_INVALIDO"));
        verifyNoInteractions(ventasDia);
    }

    @Test
    void sinToken401_mozoYCocina403() throws Exception {
        mvc.perform(get(URL)).andExpect(status().isUnauthorized());
        mvc.perform(get(URL).with(mozo())).andExpect(status().isForbidden());
        mvc.perform(get(URL).with(cocina()))
           .andExpect(status().isForbidden())
           .andExpect(jsonPath("$.code").value("ACCESO_DENEGADO"));
        verifyNoInteractions(ventasDia);
    }

    @Test
    void fechaFutura_422() throws Exception {
        when(ventasDia.ventasDelDia(any())).thenThrow(new ReglaNegocioException("FECHA_FUTURA", "No"));

        mvc.perform(get(URL).param("fecha", "2030-01-01").with(admin()))
           .andExpect(status().isUnprocessableEntity())
           .andExpect(jsonPath("$.code").value("FECHA_FUTURA"));
    }
}
