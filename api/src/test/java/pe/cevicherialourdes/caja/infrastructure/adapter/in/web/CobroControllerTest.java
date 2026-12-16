package pe.cevicherialourdes.caja.infrastructure.adapter.in.web;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.isNull;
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
import java.util.List;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.orm.ObjectOptimisticLockingFailureException;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.RequestPostProcessor;

import pe.cevicherialourdes.caja.domain.model.CuentaPorCobrar;
import pe.cevicherialourdes.caja.domain.model.MetodoPago;
import pe.cevicherialourdes.caja.domain.model.ModalidadCobro;
import pe.cevicherialourdes.caja.domain.model.Pago;
import pe.cevicherialourdes.caja.domain.port.in.CobrarCuentaUseCase;
import pe.cevicherialourdes.caja.domain.port.in.CobrarCuentaUseCase.CobroRegistrado;
import pe.cevicherialourdes.shared.domain.exception.ConflictoNegocioException;
import pe.cevicherialourdes.shared.domain.exception.RecursoNoEncontradoException;
import pe.cevicherialourdes.shared.domain.exception.ReglaNegocioException;
import pe.cevicherialourdes.shared.domain.model.Dinero;
import pe.cevicherialourdes.support.ConfigWebPrueba;

@WebMvcTest(controllers = CobroController.class)
@Import(ConfigWebPrueba.class)
class CobroControllerTest {

    private static final String URL = "/api/v1/cuentas/20/pagos";
    private static final Instant AHORA = Instant.parse("2026-12-06T15:40:00Z");

    @Autowired MockMvc mvc;
    @MockitoBean CobrarCuentaUseCase cobrar;

    private ResultActions enviar(RequestPostProcessor usuario, String cuerpo) throws Exception {
        var peticion = post(URL).contentType(MediaType.APPLICATION_JSON).content(cuerpo);
        return mvc.perform(usuario == null ? peticion : peticion.with(usuario));
    }

    private static CobroRegistrado cobroEnEfectivo() {
        return new CobroRegistrado(Pago.reconstituir(90L, 20L, 7L, MetodoPago.EFECTIVO, Dinero.de("45.00"),
                Dinero.de("50.00"), Dinero.de("5.00"), null, 1L, AHORA),
                new CuentaPorCobrar(20L, 5, null, Dinero.de("45.00"), 3L));
    }

    @Test
    void efectivo_201_conVueltoDelBackend() throws Exception {
        when(cobrar.cobrar(20L, ModalidadCobro.EFECTIVO, Dinero.de("50.00"), null, null, null, 1L))
                .thenReturn(cobroEnEfectivo());

        enviar(admin(), "{\"metodo\":\"EFECTIVO\",\"recibido\":50}")
           .andExpect(status().isCreated())
           .andExpect(jsonPath("$.pagoId").value(90))
           .andExpect(jsonPath("$.estadoCuenta").value("PAGADA"))
           .andExpect(jsonPath("$.mesa").value(5))
           .andExpect(jsonPath("$.total").value(45.00))
           .andExpect(jsonPath("$.recibido").value(50.00))
           .andExpect(jsonPath("$.vuelto").value(5.00))
           .andExpect(jsonPath("$.pagos.length()").value(1))
           .andExpect(jsonPath("$.cliente").doesNotExist())
           .andExpect(jsonPath("$.nroOperacion").doesNotExist());
    }

    @Test
    void yape_201_conVueltoCeroYSinRecibido() throws Exception {
        when(cobrar.cobrar(20L, ModalidadCobro.YAPE, null, "12345678", null, null, 1L)).thenReturn(new CobroRegistrado(
                Pago.reconstituir(91L, 20L, 7L, MetodoPago.YAPE, Dinero.de("45.00"), null, null, "12345678", 1L, AHORA),
                new CuentaPorCobrar(20L, null, "Rosa", Dinero.de("45.00"), 3L)));

        enviar(admin(), "{\"metodo\":\"YAPE\",\"nroOperacion\":\"12345678\"}")
           .andExpect(status().isCreated())
           .andExpect(jsonPath("$.estadoCuenta").value("PAGADA"))
           .andExpect(jsonPath("$.metodo").value("YAPE"))
           .andExpect(jsonPath("$.nroOperacion").value("12345678"))
           .andExpect(jsonPath("$.cliente").value("Rosa"))
           .andExpect(jsonPath("$.vuelto").value(0.00))
           .andExpect(jsonPath("$.pagos[0].vuelto").doesNotExist());
        verify(cobrar).cobrar(20L, ModalidadCobro.YAPE, null, "12345678", null, null, 1L);
    }

    @Test
    void mixto_201_devuelveDosPagosYVueltoDelEfectivo_hu20() throws Exception {
        Pago ef = Pago.reconstituir(92L, 20L, 7L, MetodoPago.EFECTIVO, Dinero.de("20.00"), Dinero.de("50.00"),
                Dinero.de("30.00"), null, 1L, AHORA);
        Pago ya = Pago.reconstituir(93L, 20L, 7L, MetodoPago.YAPE, Dinero.de("25.00"), null, null, "888777", 1L, AHORA);
        when(cobrar.cobrar(20L, ModalidadCobro.MIXTO, Dinero.de("50.00"), "888777", Dinero.de("20.00"),
                Dinero.de("25.00"), 1L)).thenReturn(new CobroRegistrado(List.of(ef, ya), ModalidadCobro.MIXTO,
                new CuentaPorCobrar(20L, 5, null, Dinero.de("45.00"), 3L)));

        enviar(admin(),
                "{\"metodo\":\"MIXTO\",\"montoEfectivo\":20,\"recibido\":50,\"montoYape\":25,\"nroOperacion\":\"888777\"}")
           .andExpect(status().isCreated())
           .andExpect(jsonPath("$.estadoCuenta").value("PAGADA"))
           .andExpect(jsonPath("$.metodo").value("MIXTO"))
           .andExpect(jsonPath("$.total").value(45.00))
           .andExpect(jsonPath("$.vuelto").value(30.00))
           .andExpect(jsonPath("$.pagos.length()").value(2))
           .andExpect(jsonPath("$.pagos[0].metodo").value("EFECTIVO"))
           .andExpect(jsonPath("$.pagos[1].metodo").value("YAPE"));
    }

    @Test
    void cobradoPor_saleDelJwt_nuncaDelCuerpo() throws Exception {
        when(cobrar.cobrar(anyLong(), any(), any(), any(), any(), any(), any())).thenReturn(cobroEnEfectivo());

        enviar(admin(), "{\"metodo\":\"EFECTIVO\",\"recibido\":50,\"cobradoPor\":999}")
           .andExpect(status().isCreated())
           .andExpect(jsonPath("$.cobradoPor").value(1));

        verify(cobrar).cobrar(20L, ModalidadCobro.EFECTIVO, Dinero.de("50.00"), null, null, null, 1L);
    }

    @Test
    void comoMozo_403_soloAdmin() throws Exception {
        enviar(mozo(), "{\"metodo\":\"YAPE\"}")
           .andExpect(status().isForbidden())
           .andExpect(jsonPath("$.code").value("ACCESO_DENEGADO"));
        verifyNoInteractions(cobrar);
    }

    @Test
    void comoCocina_403() throws Exception {
        enviar(cocina(), "{\"metodo\":\"YAPE\"}").andExpect(status().isForbidden());
    }

    @Test
    void sinToken_401() throws Exception {
        enviar(null, "{\"metodo\":\"YAPE\"}").andExpect(status().isUnauthorized());
    }

    @ParameterizedTest
    @ValueSource(strings = {"{}", "{\"metodo\":\"EFECTIVO\",\"recibido\":0}",
            "{\"metodo\":\"EFECTIVO\",\"recibido\":10.123}", "{\"metodo\":\"YAPE\",\"nroOperacion\":\"ab12\"}"})
    void cuerpoInvalido_400(String cuerpo) throws Exception {
        enviar(admin(), cuerpo)
           .andExpect(status().isBadRequest())
           .andExpect(jsonPath("$.code").value("VALIDACION_FALLIDA"));
        verifyNoInteractions(cobrar);
    }

    @Test
    void metodoDesconocido_400() throws Exception {
        enviar(admin(), "{\"metodo\":\"TARJETA\"}")
           .andExpect(status().isBadRequest())
           .andExpect(jsonPath("$.code").value("CUERPO_INVALIDO"));
    }

    @Test
    void cuentaInexistente_404() throws Exception {
        when(cobrar.cobrar(anyLong(), any(), any(), isNull(), any(), any(), any()))
                .thenThrow(new RecursoNoEncontradoException("CUENTA_NO_ENCONTRADA", "No"));

        enviar(admin(), "{\"metodo\":\"YAPE\"}")
           .andExpect(status().isNotFound())
           .andExpect(jsonPath("$.code").value("CUENTA_NO_ENCONTRADA"));
    }

    @Test
    void sinCaja_409() throws Exception {
        when(cobrar.cobrar(anyLong(), any(), any(), any(), any(), any(), any()))
                .thenThrow(new ConflictoNegocioException("CAJA_NO_ABIERTA", "Sin caja"));

        enviar(admin(), "{\"metodo\":\"YAPE\"}")
           .andExpect(status().isConflict())
           .andExpect(jsonPath("$.code").value("CAJA_NO_ABIERTA"));
    }

    @Test
    void carreraDetectadaPorHibernate_409() throws Exception {
        when(cobrar.cobrar(anyLong(), any(), any(), any(), any(), any(), any()))
                .thenThrow(new ObjectOptimisticLockingFailureException("CuentaEntity", 20L));

        enviar(admin(), "{\"metodo\":\"YAPE\"}")
           .andExpect(status().isConflict())
           .andExpect(jsonPath("$.code").value("CONFLICTO_CONCURRENTE"));
    }

    @Test
    void efectivoInsuficiente_422() throws Exception {
        when(cobrar.cobrar(anyLong(), any(), any(), any(), any(), any(), any()))
                .thenThrow(new ReglaNegocioException("EFECTIVO_INSUFICIENTE", "Falta"));

        enviar(admin(), "{\"metodo\":\"EFECTIVO\",\"recibido\":10}")
           .andExpect(status().isUnprocessableEntity())
           .andExpect(jsonPath("$.code").value("EFECTIVO_INSUFICIENTE"));
    }

    @Test
    void sumaMixtoNoCoincide_422_hu20() throws Exception {
        when(cobrar.cobrar(anyLong(), any(), any(), any(), any(), any(), any()))
                .thenThrow(new ReglaNegocioException("SUMA_PAGOS_NO_COINCIDE", "No suma"));

        enviar(admin(), "{\"metodo\":\"MIXTO\",\"montoEfectivo\":10,\"recibido\":10,\"montoYape\":10}")
           .andExpect(status().isUnprocessableEntity())
           .andExpect(jsonPath("$.code").value("SUMA_PAGOS_NO_COINCIDE"));
    }
}
