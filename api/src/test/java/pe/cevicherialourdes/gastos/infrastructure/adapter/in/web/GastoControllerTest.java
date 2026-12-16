package pe.cevicherialourdes.gastos.infrastructure.adapter.in.web;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;
import static pe.cevicherialourdes.support.ComoUsuario.admin;
import static pe.cevicherialourdes.support.ComoUsuario.cocina;
import static pe.cevicherialourdes.support.ComoUsuario.mozo;

import java.time.Instant;
import java.time.LocalDate;
import java.time.YearMonth;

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

import java.util.List;

import pe.cevicherialourdes.gastos.domain.model.CategoriaGasto;
import pe.cevicherialourdes.gastos.domain.model.Gasto;
import pe.cevicherialourdes.gastos.domain.model.TipoGasto;
import pe.cevicherialourdes.gastos.domain.port.in.AnularGastoUseCase;
import pe.cevicherialourdes.gastos.domain.port.in.ListarGastosUseCase;
import pe.cevicherialourdes.gastos.domain.port.in.RegistrarGastoUseCase;
import pe.cevicherialourdes.shared.domain.exception.ConflictoNegocioException;
import pe.cevicherialourdes.shared.domain.exception.RecursoNoEncontradoException;
import pe.cevicherialourdes.shared.domain.exception.ReglaNegocioException;
import pe.cevicherialourdes.shared.domain.model.Dinero;
import pe.cevicherialourdes.shared.domain.model.Pagina;
import pe.cevicherialourdes.shared.domain.model.Paginacion;
import pe.cevicherialourdes.support.ConfigWebPrueba;

@WebMvcTest(controllers = GastoController.class)
@Import(ConfigWebPrueba.class)
class GastoControllerTest {

    private static final String URL = "/api/v1/gastos";

    @Autowired MockMvc mvc;
    @MockitoBean RegistrarGastoUseCase registrar;
    @MockitoBean ListarGastosUseCase listar;
    @MockitoBean AnularGastoUseCase anular;

    private ResultActions enviar(RequestPostProcessor usuario, String cuerpo) throws Exception {
        var peticion = post(URL).contentType(MediaType.APPLICATION_JSON).content(cuerpo);
        return mvc.perform(usuario == null ? peticion : peticion.with(usuario));
    }

    private static Gasto pescado() {
        return Gasto.reconstituir(9L, CategoriaGasto.PESCADO_MARISCOS, Dinero.de("180.50"), LocalDate.of(2026, 12, 6),
                YearMonth.of(2026, 12), "Lenguado", 1L, Instant.parse("2026-12-06T12:30:00Z"));
    }

    @Test
    void comoAdmin_201_hu22() throws Exception {
        when(registrar.registrar(CategoriaGasto.PESCADO_MARISCOS, Dinero.de("180.50"), "Lenguado", 1L))
                .thenReturn(pescado());

        enviar(admin(), "{\"categoria\":\"PESCADO_MARISCOS\",\"monto\":180.5,\"nota\":\"Lenguado\"}")
           .andExpect(status().isCreated())
           .andExpect(jsonPath("$.id").value(9))
           .andExpect(jsonPath("$.tipo").value("DIARIO"))
           .andExpect(jsonPath("$.categoria").value("PESCADO_MARISCOS"))
           .andExpect(jsonPath("$.monto").value(180.50))
           .andExpect(jsonPath("$.fecha").value("2026-12-06"))
           .andExpect(jsonPath("$.mes").value("2026-12"))
           .andExpect(jsonPath("$.registradoPor").value(1));
    }

    @Test
    void fijo_201_conMesSinFecha_hu23() throws Exception {
        when(registrar.registrar(CategoriaGasto.LUZ, Dinero.de("230"), null, 1L)).thenReturn(Gasto.reconstituir(10L,
                CategoriaGasto.LUZ, Dinero.de("230.00"), null, YearMonth.of(2026, 12), null, 1L,
                Instant.parse("2026-12-06T12:30:00Z")));

        enviar(admin(), "{\"categoria\":\"LUZ\",\"monto\":230}")
           .andExpect(status().isCreated())
           .andExpect(jsonPath("$.tipo").value("FIJO"))
           .andExpect(jsonPath("$.mes").value("2026-12"))
           .andExpect(jsonPath("$.fecha").doesNotExist());
    }

    @Test
    void registradoPorYFecha_salenDelBackend_nuncaDelCuerpo() throws Exception {
        when(registrar.registrar(any(), any(), any(), anyLong())).thenReturn(pescado());

        enviar(admin(), "{\"categoria\":\"POTA\",\"monto\":10,\"registradoPor\":999,\"fecha\":\"2020-01-01\"}")
           .andExpect(status().isCreated());

        verify(registrar).registrar(CategoriaGasto.POTA, Dinero.de("10"), null, 1L);
    }

    @ParameterizedTest
    @ValueSource(strings = {"{\"monto\":10}", "{\"categoria\":\"POTA\"}", "{\"categoria\":\"POTA\",\"monto\":0}",
            "{\"categoria\":\"POTA\",\"monto\":-5}", "{\"categoria\":\"POTA\",\"monto\":1.234}"})
    void validacion_400(String cuerpo) throws Exception {
        enviar(admin(), cuerpo)
           .andExpect(status().isBadRequest())
           .andExpect(jsonPath("$.code").value("VALIDACION_FALLIDA"));
        verifyNoInteractions(registrar);
    }

    @Test
    void notaLarga_400() throws Exception {
        enviar(admin(), "{\"categoria\":\"POTA\",\"monto\":10,\"nota\":\"" + "x".repeat(121) + "\"}")
           .andExpect(status().isBadRequest())
           .andExpect(jsonPath("$.fields[?(@.campo == 'nota')]").exists());
        verifyNoInteractions(registrar);
    }

    @Test
    void categoriaDesconocida_400() throws Exception {
        enviar(admin(), "{\"categoria\":\"CERVEZA\",\"monto\":10}").andExpect(status().isBadRequest());
        verifyNoInteractions(registrar);
    }

    @Test
    void sinToken401_mozoYCocina403() throws Exception {
        String cuerpo = "{\"categoria\":\"POTA\",\"monto\":10}";
        enviar(null, cuerpo).andExpect(status().isUnauthorized());
        enviar(mozo(), cuerpo).andExpect(status().isForbidden());
        enviar(cocina(), cuerpo)
           .andExpect(status().isForbidden())
           .andExpect(jsonPath("$.code").value("ACCESO_DENEGADO"));
        verifyNoInteractions(registrar);
    }

    @Test
    void reglaDeNegocio_422() throws Exception {
        when(registrar.registrar(any(), any(), isNull(), anyLong()))
                .thenThrow(new ReglaNegocioException("MONTO_INVALIDO", "No"));

        enviar(admin(), "{\"categoria\":\"POTA\",\"monto\":10}")
           .andExpect(status().isUnprocessableEntity())
           .andExpect(jsonPath("$.code").value("MONTO_INVALIDO"));
    }

    @Test
    void listarComoAdmin_200_yRolesNoAdmin403_hu33() throws Exception {
        when(listar.listar(YearMonth.of(2026, 12), TipoGasto.DIARIO, true, new Paginacion(0, 20)))
                .thenReturn(new Pagina<>(List.of(pescado()), 0, 20, 1));

        mvc.perform(get(URL + "?mes=2026-12&tipo=DIARIO&incluirAnulados=true").with(admin()))
           .andExpect(status().isOk())
           .andExpect(jsonPath("$.contenido[0].id").value(9))
           .andExpect(jsonPath("$.contenido[0].anulado").value(false))
           .andExpect(jsonPath("$.totalElementos").value(1));

        mvc.perform(get(URL)).andExpect(status().isUnauthorized());
        mvc.perform(get(URL).with(mozo())).andExpect(status().isForbidden());
        mvc.perform(get(URL).with(cocina())).andExpect(status().isForbidden());
    }

    @Test
    void anularComoAdmin_200_400_401_403_404_409_hu33() throws Exception {
        Gasto anulado = Gasto.reconstituir(9L, CategoriaGasto.PESCADO_MARISCOS, Dinero.de("180.50"),
                LocalDate.of(2026, 12, 6), YearMonth.of(2026, 12), "Lenguado", 1L,
                Instant.parse("2026-12-06T12:30:00Z"),
                new Gasto.Anulacion(1L, Instant.parse("2026-12-06T14:00:00Z"), "Monto duplicado"));
        when(anular.anular(9L, "Monto duplicado", 1L)).thenReturn(anulado);

        mvc.perform(delete(URL + "/9").with(admin()).contentType(MediaType.APPLICATION_JSON)
                .content("{\"motivo\":\"Monto duplicado\"}"))
           .andExpect(status().isOk())
           .andExpect(jsonPath("$.anulado").value(true))
           .andExpect(jsonPath("$.motivoAnulacion").value("Monto duplicado"))
           .andExpect(jsonPath("$.anuladoPor").value(1));

        mvc.perform(delete(URL + "/9").with(admin()).contentType(MediaType.APPLICATION_JSON)
                .content("{\"motivo\":\"   \"}"))
           .andExpect(status().isBadRequest())
           .andExpect(jsonPath("$.code").value("VALIDACION_FALLIDA"));

        mvc.perform(delete(URL + "/9").contentType(MediaType.APPLICATION_JSON).content("{\"motivo\":\"x\"}"))
           .andExpect(status().isUnauthorized());
        mvc.perform(delete(URL + "/9").with(mozo()).contentType(MediaType.APPLICATION_JSON)
                .content("{\"motivo\":\"x\"}"))
           .andExpect(status().isForbidden());

        when(anular.anular(99L, "No existe", 1L))
                .thenThrow(new RecursoNoEncontradoException("GASTO_NO_ENCONTRADO", "No existe"));
        mvc.perform(delete(URL + "/99").with(admin()).contentType(MediaType.APPLICATION_JSON)
                .content("{\"motivo\":\"No existe\"}"))
           .andExpect(status().isNotFound())
           .andExpect(jsonPath("$.code").value("GASTO_NO_ENCONTRADO"));

        when(anular.anular(10L, "Mes cerrado", 1L))
                .thenThrow(new ConflictoNegocioException("GASTO_MES_CERRADO", "Mes cerrado"));
        mvc.perform(delete(URL + "/10").with(admin()).contentType(MediaType.APPLICATION_JSON)
                .content("{\"motivo\":\"Mes cerrado\"}"))
           .andExpect(status().isConflict())
           .andExpect(jsonPath("$.code").value("GASTO_MES_CERRADO"));
    }
}
