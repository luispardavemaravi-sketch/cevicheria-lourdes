package pe.cevicherialourdes.caja.infrastructure.adapter.in.web;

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
import java.time.LocalDate;
import java.util.Map;

import org.junit.jupiter.api.Test;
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
import pe.cevicherialourdes.caja.domain.model.MetodoPago;
import pe.cevicherialourdes.caja.domain.model.VentasPorMetodo;
import pe.cevicherialourdes.caja.domain.port.in.AbrirCajaUseCase;
import pe.cevicherialourdes.caja.domain.port.in.CerrarCajaUseCase;
import pe.cevicherialourdes.caja.domain.port.in.CerrarCajaUseCase.CajaCerrada;
import pe.cevicherialourdes.caja.domain.port.in.ConsultarCajaActualUseCase;
import pe.cevicherialourdes.shared.domain.exception.ConflictoNegocioException;
import pe.cevicherialourdes.shared.domain.exception.RecursoNoEncontradoException;
import pe.cevicherialourdes.shared.domain.exception.ReglaNegocioException;
import pe.cevicherialourdes.shared.domain.model.Dinero;
import pe.cevicherialourdes.support.ConfigWebPrueba;

/** HU-21: POST /api/v1/cajas/{id}/cierre. */
@WebMvcTest(controllers = CajaController.class)
@Import(ConfigWebPrueba.class)
class CierreCajaControllerTest {

    private static final String URL = "/api/v1/cajas/7/cierre";
    private static final Instant AHORA = Instant.parse("2026-12-06T20:10:00Z");

    @Autowired MockMvc mvc;
    @MockitoBean AbrirCajaUseCase abrir;
    @MockitoBean CerrarCajaUseCase cerrar;
    @MockitoBean ConsultarCajaActualUseCase consultarActual;

    private ResultActions enviar(String url, RequestPostProcessor usuario, String cuerpo) throws Exception {
        var peticion = post(url).contentType(MediaType.APPLICATION_JSON).content(cuerpo);
        return mvc.perform(usuario == null ? peticion : peticion.with(usuario));
    }

    private static CajaCerrada cerrada() {
        VentasPorMetodo ventas = VentasPorMetodo.de(Map.of(MetodoPago.EFECTIVO, Dinero.de("30.00"),
                MetodoPago.YAPE, Dinero.de("15.00")));
        Caja caja = Caja.reconstituir(7L, LocalDate.of(2026, 12, 6), Dinero.de("50.00"), EstadoCaja.CERRADA, 1L,
                AHORA.minusSeconds(3600), 1L, AHORA, Dinero.de("78.00"), Dinero.de("-2.00"), "Faltan 2 soles");
        return new CajaCerrada(caja, ventas, Dinero.de("80.00"));
    }

    @Test
    void comoAdmin_200_conElArqueo() throws Exception {
        when(cerrar.cerrar(7L, Dinero.de("78.00"), "Faltan 2 soles", 1L)).thenReturn(cerrada());

        enviar(URL, admin(), "{\"efectivoContado\":78,\"observacion\":\"Faltan 2 soles\"}")
           .andExpect(status().isOk())
           .andExpect(jsonPath("$.estado").value("CERRADA"))
           .andExpect(jsonPath("$.ventasPorMetodo.EFECTIVO").value(30.00))
           .andExpect(jsonPath("$.ventasPorMetodo.YAPE").value(15.00))
           .andExpect(jsonPath("$.totalVentas").value(45.00))
           .andExpect(jsonPath("$.efectivoEsperado").value(80.00))
           .andExpect(jsonPath("$.efectivoContado").value(78.00))
           .andExpect(jsonPath("$.diferencia").value(-2.00))
           .andExpect(jsonPath("$.observacion").value("Faltan 2 soles"))
           .andExpect(jsonPath("$.cerradaPor").value(1));
    }

    @Test
    void cerradaPor_saleDelJwt_nuncaDelCuerpo() throws Exception {
        when(cerrar.cerrar(anyLong(), any(), any(), any())).thenReturn(cerrada());

        enviar(URL, admin(), "{\"efectivoContado\":78,\"observacion\":\"x\",\"cerradaPor\":999}")
           .andExpect(status().isOk());

        verify(cerrar).cerrar(7L, Dinero.de("78.00"), "x", 1L);
    }

    @Test
    void sinContado_negativo_oConTresDecimales_400() throws Exception {
        for (String cuerpo : new String[] {"{}", "{\"efectivoContado\":-1}", "{\"efectivoContado\":1.005}"}) {
            enviar(URL, admin(), cuerpo)
               .andExpect(status().isBadRequest())
               .andExpect(jsonPath("$.fields[?(@.campo == 'efectivoContado')]").exists());
        }
        verifyNoInteractions(cerrar);
    }

    @Test
    void observacionDeMasDe200_400() throws Exception {
        enviar(URL, admin(), "{\"efectivoContado\":1,\"observacion\":\"" + "x".repeat(201) + "\"}")
           .andExpect(status().isBadRequest())
           .andExpect(jsonPath("$.fields[?(@.campo == 'observacion')]").exists());
        verifyNoInteractions(cerrar);
    }

    @Test
    void idNoNumerico_400() throws Exception {
        enviar("/api/v1/cajas/abc/cierre", admin(), "{\"efectivoContado\":1}")
           .andExpect(status().isBadRequest())
           .andExpect(jsonPath("$.code").value("PARAMETRO_INVALIDO"));
    }

    @Test
    void sinToken_401() throws Exception {
        enviar(URL, null, "{\"efectivoContado\":1}").andExpect(status().isUnauthorized());
        verifyNoInteractions(cerrar);
    }

    @Test
    void mozoYCocina_403_soloAdmin() throws Exception {
        enviar(URL, mozo(), "{\"efectivoContado\":1}")
           .andExpect(status().isForbidden())
           .andExpect(jsonPath("$.code").value("ACCESO_DENEGADO"));
        enviar(URL, cocina(), "{\"efectivoContado\":1}").andExpect(status().isForbidden());
        verifyNoInteractions(cerrar);
    }

    @Test
    void inexistente_404() throws Exception {
        when(cerrar.cerrar(anyLong(), any(), any(), any()))
                .thenThrow(new RecursoNoEncontradoException("CAJA_NO_ENCONTRADA", "No existe"));

        enviar(URL, admin(), "{\"efectivoContado\":1}")
           .andExpect(status().isNotFound())
           .andExpect(jsonPath("$.code").value("CAJA_NO_ENCONTRADA"));
    }

    @Test
    void cuentasAbiertasOYaCerrada_409() throws Exception {
        when(cerrar.cerrar(anyLong(), any(), any(), any()))
                .thenThrow(new ConflictoNegocioException("CUENTAS_ABIERTAS", "Hay 1"))
                .thenThrow(new ConflictoNegocioException("CAJA_YA_CERRADA", "Ya"));

        enviar(URL, admin(), "{\"efectivoContado\":1}")
           .andExpect(status().isConflict())
           .andExpect(jsonPath("$.code").value("CUENTAS_ABIERTAS"));
        enviar(URL, admin(), "{\"efectivoContado\":1}")
           .andExpect(status().isConflict())
           .andExpect(jsonPath("$.code").value("CAJA_YA_CERRADA"));
    }

    /** El 409 lista las cuentas que bloquean el cierre, para que ADMIN sepa cuales cobrar o anular. */
    @Test
    void cuentasAbiertas_409_conLaLista() throws Exception {
        var cuentas = java.util.List.of(new pe.cevicherialourdes.caja.domain.model.CuentasSinCobrar.CuentaSinCobrar(
                30L, "PARA_LLEVAR", null, "Rosa", new java.math.BigDecimal("15.00"),
                Instant.parse("2026-12-04T15:00:00Z")));
        when(cerrar.cerrar(anyLong(), any(), any(), any())).thenThrow(new ConflictoNegocioException(
                "CUENTAS_ABIERTAS", "Hay 1", Map.of("totalCuentas", 1L, "cuentas", cuentas)));

        enviar(URL, admin(), "{\"efectivoContado\":1}")
           .andExpect(status().isConflict())
           .andExpect(jsonPath("$.code").value("CUENTAS_ABIERTAS"))
           .andExpect(jsonPath("$.totalCuentas").value(1))
           .andExpect(jsonPath("$.cuentas[0].id").value(30))
           .andExpect(jsonPath("$.cuentas[0].tipo").value("PARA_LLEVAR"))
           .andExpect(jsonPath("$.cuentas[0].cliente").value("Rosa"))
           .andExpect(jsonPath("$.cuentas[0].total").value(15.00))
           .andExpect(jsonPath("$.cuentas[0].creadaEn").value("2026-12-04T15:00:00Z"));
    }

    @Test
    void diferenciaSinObservacion_422() throws Exception {
        when(cerrar.cerrar(anyLong(), any(), any(), any()))
                .thenThrow(new ReglaNegocioException("OBSERVACION_REQUERIDA", "Hay diferencia"));

        enviar(URL, admin(), "{\"efectivoContado\":1}")
           .andExpect(status().isUnprocessableEntity())
           .andExpect(jsonPath("$.code").value("OBSERVACION_REQUERIDA"));
    }
}
