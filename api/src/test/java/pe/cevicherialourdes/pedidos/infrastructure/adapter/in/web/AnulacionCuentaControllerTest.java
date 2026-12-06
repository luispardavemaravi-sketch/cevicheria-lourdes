package pe.cevicherialourdes.pedidos.infrastructure.adapter.in.web;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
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

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.RequestPostProcessor;

import pe.cevicherialourdes.pedidos.domain.model.Cuenta;
import pe.cevicherialourdes.pedidos.domain.model.EstadoCuenta;
import pe.cevicherialourdes.pedidos.domain.model.NumeroMesa;
import pe.cevicherialourdes.pedidos.domain.model.TipoCuenta;
import pe.cevicherialourdes.pedidos.domain.port.in.AnularCuentaUseCase;
import pe.cevicherialourdes.pedidos.domain.port.in.AnularCuentaUseCase.CuentaAnulada;
import pe.cevicherialourdes.shared.domain.exception.ConflictoNegocioException;
import pe.cevicherialourdes.shared.domain.exception.RecursoNoEncontradoException;
import pe.cevicherialourdes.shared.domain.exception.ReglaNegocioException;
import pe.cevicherialourdes.shared.domain.model.Dinero;
import pe.cevicherialourdes.support.ConfigWebPrueba;

/** HU-31: POST /api/v1/cuentas/{id}/anulacion. */
@WebMvcTest(controllers = AnulacionCuentaController.class)
@Import(ConfigWebPrueba.class)
class AnulacionCuentaControllerTest {

    private static final String URL = "/api/v1/cuentas/20/anulacion";
    private static final Instant AHORA = Instant.parse("2026-12-06T16:00:00Z");
    private static final String CUERPO = "{\"motivo\":\"Se fueron sin pagar\"}";

    @Autowired MockMvc mvc;
    @MockitoBean AnularCuentaUseCase anular;

    private ResultActions enviar(String url, RequestPostProcessor usuario, String cuerpo) throws Exception {
        var peticion = post(url).contentType(MediaType.APPLICATION_JSON).content(cuerpo);
        return mvc.perform(usuario == null ? peticion : peticion.with(usuario));
    }

    private static CuentaAnulada anulada() {
        return new CuentaAnulada(Cuenta.reconstituir(20L, TipoCuenta.MESA, new NumeroMesa(5), null,
                EstadoCuenta.ANULADA, Dinero.de("45.00"), AHORA.minusSeconds(3600), null,
                new Cuenta.Anulacion(1L, AHORA, "Se fueron sin pagar"), 4L), 1);
    }

    @Test
    void comoAdmin_200() throws Exception {
        when(anular.anular(20L, "Se fueron sin pagar", 1L)).thenReturn(anulada());

        enviar(URL, admin(), CUERPO)
           .andExpect(status().isOk())
           .andExpect(jsonPath("$.cuentaId").value(20))
           .andExpect(jsonPath("$.estado").value("ANULADA"))
           .andExpect(jsonPath("$.mesa").value(5))
           .andExpect(jsonPath("$.cliente").doesNotExist())
           .andExpect(jsonPath("$.total").value(45.00))
           .andExpect(jsonPath("$.motivo").value("Se fueron sin pagar"))
           .andExpect(jsonPath("$.anuladaPor").value(1))
           .andExpect(jsonPath("$.anuladaEn").value("2026-12-06T16:00:00Z"))
           .andExpect(jsonPath("$.pedidosRetiradosDeCocina").value(1));
    }

    @Test
    void anuladaPor_saleDelJwt_nuncaDelCuerpo() throws Exception {
        when(anular.anular(anyLong(), any(), any())).thenReturn(anulada());

        enviar(URL, admin(), "{\"motivo\":\"x\",\"anuladaPor\":999}").andExpect(status().isOk());

        verify(anular).anular(20L, "x", 1L);
    }

    @Test
    void motivoVacioOLargo_400() throws Exception {
        for (String cuerpo : new String[] {"{}", "{\"motivo\":\"  \"}",
                "{\"motivo\":\"" + "x".repeat(201) + "\"}"}) {
            enviar(URL, admin(), cuerpo)
               .andExpect(status().isBadRequest())
               .andExpect(jsonPath("$.fields[?(@.campo == 'motivo')]").exists());
        }
        verifyNoInteractions(anular);
    }

    @Test
    void idNoNumerico_400() throws Exception {
        enviar("/api/v1/cuentas/abc/anulacion", admin(), CUERPO)
           .andExpect(status().isBadRequest())
           .andExpect(jsonPath("$.code").value("PARAMETRO_INVALIDO"));
    }

    @Test
    void sinToken_401() throws Exception {
        enviar(URL, null, CUERPO).andExpect(status().isUnauthorized());
        verifyNoInteractions(anular);
    }

    @Test
    void mozoYCocina_403_soloAdmin() throws Exception {
        enviar(URL, mozo(), CUERPO)
           .andExpect(status().isForbidden())
           .andExpect(jsonPath("$.code").value("ACCESO_DENEGADO"));
        enviar(URL, cocina(), CUERPO).andExpect(status().isForbidden());
        verifyNoInteractions(anular);
    }

    @Test
    void inexistente_404() throws Exception {
        when(anular.anular(anyLong(), any(), any()))
                .thenThrow(new RecursoNoEncontradoException("CUENTA_NO_ENCONTRADA", "No existe"));

        enviar(URL, admin(), CUERPO)
           .andExpect(status().isNotFound())
           .andExpect(jsonPath("$.code").value("CUENTA_NO_ENCONTRADA"));
    }

    @Test
    void pagadaOAnulada_409() throws Exception {
        when(anular.anular(anyLong(), any(), any()))
                .thenThrow(new ConflictoNegocioException("CUENTA_PAGADA", "Pagada"))
                .thenThrow(new ConflictoNegocioException("CUENTA_ANULADA", "Anulada"));

        enviar(URL, admin(), CUERPO)
           .andExpect(status().isConflict())
           .andExpect(jsonPath("$.code").value("CUENTA_PAGADA"));
        enviar(URL, admin(), CUERPO)
           .andExpect(status().isConflict())
           .andExpect(jsonPath("$.code").value("CUENTA_ANULADA"));
    }

    @Test
    void motivoInvalidoEnDominio_422() throws Exception {
        when(anular.anular(anyLong(), any(), any()))
                .thenThrow(new ReglaNegocioException("MOTIVO_REQUERIDO", "Falta"));

        enviar(URL, admin(), CUERPO)
           .andExpect(status().isUnprocessableEntity())
           .andExpect(jsonPath("$.code").value("MOTIVO_REQUERIDO"));
    }
}
