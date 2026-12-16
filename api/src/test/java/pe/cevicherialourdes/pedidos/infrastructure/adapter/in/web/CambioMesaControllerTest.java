package pe.cevicherialourdes.pedidos.infrastructure.adapter.in.web;

import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;
import static pe.cevicherialourdes.support.ComoUsuario.admin;
import static pe.cevicherialourdes.support.ComoUsuario.cocina;
import static pe.cevicherialourdes.support.ComoUsuario.mozo;

import java.time.Instant;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import pe.cevicherialourdes.pedidos.domain.model.Cuenta;
import pe.cevicherialourdes.pedidos.domain.model.EstadoCuenta;
import pe.cevicherialourdes.pedidos.domain.model.NumeroMesa;
import pe.cevicherialourdes.pedidos.domain.model.TipoCuenta;
import pe.cevicherialourdes.pedidos.domain.port.in.CambiarMesaUseCase;
import pe.cevicherialourdes.shared.domain.exception.ConflictoNegocioException;
import pe.cevicherialourdes.shared.domain.exception.RecursoNoEncontradoException;
import pe.cevicherialourdes.shared.domain.exception.ReglaNegocioException;
import pe.cevicherialourdes.shared.domain.model.Dinero;
import pe.cevicherialourdes.support.ConfigWebPrueba;

@WebMvcTest(controllers = CambioMesaController.class)
@Import(ConfigWebPrueba.class)
class CambioMesaControllerTest {

    private static final String URL = "/api/v1/cuentas/20/mesa";

    @Autowired MockMvc mvc;
    @MockitoBean CambiarMesaUseCase cambiarMesa;

    @Test
    void mozoYAdmin_200_cocina403_sinToken401() throws Exception {
        Cuenta c = Cuenta.reconstituir(20L, TipoCuenta.MESA, new NumeroMesa(9), null,
                EstadoCuenta.ABIERTA, Dinero.de("55.00"), Instant.parse("2026-12-15T16:00:00Z"), 2L);
        when(cambiarMesa.cambiar(20L, new NumeroMesa(9)))
                .thenReturn(new CambiarMesaUseCase.CuentaCambiadaDeMesa(c, 3, 9));

        mvc.perform(patch(URL).with(mozo()).contentType(MediaType.APPLICATION_JSON).content("{\"mesaDestino\":9}"))
           .andExpect(status().isOk())
           .andExpect(jsonPath("$.cuentaId").value(20))
           .andExpect(jsonPath("$.mesaOrigen").value(3))
           .andExpect(jsonPath("$.mesaDestino").value(9))
           .andExpect(jsonPath("$.estado").value("ABIERTA"));

        mvc.perform(patch(URL).with(admin()).contentType(MediaType.APPLICATION_JSON).content("{\"mesaDestino\":9}"))
           .andExpect(status().isOk());

        mvc.perform(patch(URL).contentType(MediaType.APPLICATION_JSON).content("{\"mesaDestino\":9}"))
           .andExpect(status().isUnauthorized());

        mvc.perform(patch(URL).with(cocina()).contentType(MediaType.APPLICATION_JSON).content("{\"mesaDestino\":9}"))
           .andExpect(status().isForbidden())
           .andExpect(jsonPath("$.code").value("ACCESO_DENEGADO"));
    }

    @Test
    void mesaFueraDeRango_400() throws Exception {
        mvc.perform(patch(URL).with(mozo()).contentType(MediaType.APPLICATION_JSON).content("{\"mesaDestino\":15}"))
           .andExpect(status().isBadRequest())
           .andExpect(jsonPath("$.code").value("VALIDACION_FALLIDA"));
        verifyNoInteractions(cambiarMesa);
    }

    @Test
    void erroresNegocio_404_409_422() throws Exception {
        when(cambiarMesa.cambiar(20L, new NumeroMesa(2)))
                .thenThrow(new RecursoNoEncontradoException("CUENTA_NO_ENCONTRADA", "No existe"));
        mvc.perform(patch(URL).with(mozo()).contentType(MediaType.APPLICATION_JSON).content("{\"mesaDestino\":2}"))
           .andExpect(status().isNotFound())
           .andExpect(jsonPath("$.code").value("CUENTA_NO_ENCONTRADA"));

        when(cambiarMesa.cambiar(20L, new NumeroMesa(3)))
                .thenThrow(new ConflictoNegocioException("MESA_OCUPADA", "Ocupada"));
        mvc.perform(patch(URL).with(mozo()).contentType(MediaType.APPLICATION_JSON).content("{\"mesaDestino\":3}"))
           .andExpect(status().isConflict())
           .andExpect(jsonPath("$.code").value("MESA_OCUPADA"));

        when(cambiarMesa.cambiar(20L, new NumeroMesa(4)))
                .thenThrow(new ReglaNegocioException("MESA_DESTINO_IGUAL", "Igual"));
        mvc.perform(patch(URL).with(mozo()).contentType(MediaType.APPLICATION_JSON).content("{\"mesaDestino\":4}"))
           .andExpect(status().isUnprocessableEntity())
           .andExpect(jsonPath("$.code").value("MESA_DESTINO_IGUAL"));
    }
}
