package pe.cevicherialourdes.caja.infrastructure.adapter.in.web;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;
import static pe.cevicherialourdes.support.ComoUsuario.admin;
import static pe.cevicherialourdes.support.ComoUsuario.cocina;
import static pe.cevicherialourdes.support.ComoUsuario.mozo;

import java.time.Instant;
import java.time.LocalDate;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.RequestPostProcessor;

import pe.cevicherialourdes.caja.domain.model.Caja;
import pe.cevicherialourdes.caja.domain.model.EstadoCaja;
import pe.cevicherialourdes.caja.domain.port.in.AbrirCajaUseCase;
import pe.cevicherialourdes.shared.domain.exception.ConflictoNegocioException;
import pe.cevicherialourdes.shared.domain.exception.ReglaNegocioException;
import pe.cevicherialourdes.shared.domain.model.Dinero;
import pe.cevicherialourdes.support.ConfigWebPrueba;

@WebMvcTest(controllers = CajaController.class)
@Import(ConfigWebPrueba.class)
class CajaControllerTest {

    private static final String URL = "/api/v1/cajas/apertura";

    @Autowired MockMvc mvc;
    @MockitoBean AbrirCajaUseCase abrir;
    @MockitoBean pe.cevicherialourdes.caja.domain.port.in.CerrarCajaUseCase cerrar;

    private ResultActions enviar(RequestPostProcessor usuario, String cuerpo) throws Exception {
        var peticion = post(URL).contentType(MediaType.APPLICATION_JSON).content(cuerpo);
        return mvc.perform(usuario == null ? peticion : peticion.with(usuario));
    }

    @Test
    void comoAdmin_201() throws Exception {
        when(abrir.abrir(Dinero.de("50.00"), 1L)).thenReturn(Caja.reconstituir(3L, LocalDate.of(2026, 12, 6),
                Dinero.de("50.00"), EstadoCaja.ABIERTA, 1L, Instant.parse("2026-12-06T12:30:00Z"), null, null));

        enviar(admin(), "{\"montoInicial\":50}")
           .andExpect(status().isCreated())
           .andExpect(jsonPath("$.id").value(3))
           .andExpect(jsonPath("$.fecha").value("2026-12-06"))
           .andExpect(jsonPath("$.montoInicial").value(50.00))
           .andExpect(jsonPath("$.estado").value("ABIERTA"))
           .andExpect(jsonPath("$.abiertaPor").value(1));
        verify(abrir).abrir(Dinero.de("50.00"), 1L);
    }

    @Test
    void abiertaPor_saleDelJwt_nuncaDelCuerpo() throws Exception {
        when(abrir.abrir(any(), any())).thenReturn(Caja.reconstituir(3L, LocalDate.of(2026, 12, 6),
                Dinero.de("50.00"), EstadoCaja.ABIERTA, 1L, Instant.parse("2026-12-06T12:30:00Z"), null, null));

        enviar(admin(), "{\"montoInicial\":50,\"abiertaPor\":999}").andExpect(status().isCreated());

        verify(abrir).abrir(Dinero.de("50.00"), 1L);
    }

    @Test
    void comoMozo_403_soloAdmin() throws Exception {
        enviar(mozo(), "{\"montoInicial\":50}")
           .andExpect(status().isForbidden())
           .andExpect(jsonPath("$.code").value("ACCESO_DENEGADO"));
        verifyNoInteractions(abrir);
    }

    @Test
    void comoCocina_403() throws Exception {
        enviar(cocina(), "{\"montoInicial\":50}").andExpect(status().isForbidden());
        verifyNoInteractions(abrir);
    }

    @Test
    void sinToken_401() throws Exception {
        enviar(null, "{\"montoInicial\":50}").andExpect(status().isUnauthorized());
    }

    @ParameterizedTest
    @ValueSource(strings = {"{}", "{\"montoInicial\":-1}", "{\"montoInicial\":10.555}",
            "{\"montoInicial\":123456789}"})
    void montoInvalido_400(String cuerpo) throws Exception {
        enviar(admin(), cuerpo)
           .andExpect(status().isBadRequest())
           .andExpect(jsonPath("$.code").value("VALIDACION_FALLIDA"))
           .andExpect(jsonPath("$.fields[?(@.campo == 'montoInicial')]").exists());
        verifyNoInteractions(abrir);
    }

    @Test
    void yaAbierta_409() throws Exception {
        when(abrir.abrir(any(), any())).thenThrow(new ConflictoNegocioException("CAJA_YA_ABIERTA", "Ya"));

        enviar(admin(), "{\"montoInicial\":0}")
           .andExpect(status().isConflict())
           .andExpect(jsonPath("$.code").value("CAJA_YA_ABIERTA"));
    }

    @Test
    void negativoDesdeElDominio_422() throws Exception {
        when(abrir.abrir(any(), any())).thenThrow(new ReglaNegocioException("MONTO_INICIAL_INVALIDO", "Negativo"));

        enviar(admin(), "{\"montoInicial\":0}")
           .andExpect(status().isUnprocessableEntity())
           .andExpect(jsonPath("$.code").value("MONTO_INICIAL_INVALIDO"));
    }
}
