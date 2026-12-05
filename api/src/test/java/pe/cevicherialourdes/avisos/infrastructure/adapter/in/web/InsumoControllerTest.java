package pe.cevicherialourdes.avisos.infrastructure.adapter.in.web;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;
import static pe.cevicherialourdes.support.ComoUsuario.admin;
import static pe.cevicherialourdes.support.ComoUsuario.cocina;
import static pe.cevicherialourdes.support.ComoUsuario.mozo;

import java.util.List;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.RequestPostProcessor;

import pe.cevicherialourdes.avisos.domain.model.Insumo;
import pe.cevicherialourdes.avisos.domain.model.InsumoSolicitado;
import pe.cevicherialourdes.avisos.domain.port.in.GestionarInsumosUseCase;
import pe.cevicherialourdes.shared.domain.exception.ConflictoNegocioException;
import pe.cevicherialourdes.shared.domain.exception.ReglaNegocioException;
import pe.cevicherialourdes.shared.domain.model.Pagina;
import pe.cevicherialourdes.shared.domain.model.Paginacion;
import pe.cevicherialourdes.support.ConfigWebPrueba;

@WebMvcTest(controllers = InsumoController.class)
@Import(ConfigWebPrueba.class)
class InsumoControllerTest {

    private static final String URL = "/api/v1/insumos";
    private static final String LISTA = "[{\"id\":4,\"nombre\":\"Cebolla\",\"activo\":true},"
            + "{\"nombre\":\"Limón\",\"activo\":false}]";

    @Autowired MockMvc mvc;
    @MockitoBean GestionarInsumosUseCase insumos;

    private ResultActions guardar(RequestPostProcessor usuario, String cuerpo) throws Exception {
        var peticion = put(URL).contentType(MediaType.APPLICATION_JSON).content(cuerpo);
        return mvc.perform(usuario == null ? peticion : peticion.with(usuario));
    }

    // ---- GET ---------------------------------------------------------------------------------

    @Test
    void mozoSinParametro_soloActivos() throws Exception {
        when(insumos.listar(false, new Paginacion(0, 100))).thenReturn(new Pagina<>(
                List.of(Insumo.reconstituir(4L, "Cebolla", 1, true)), 0, 100, 1));

        mvc.perform(get(URL).with(mozo()))
           .andExpect(status().isOk())
           .andExpect(jsonPath("$.contenido[0].nombre").value("Cebolla"))
           .andExpect(jsonPath("$.contenido[0].orden").value(1));
        verify(insumos).listar(false, new Paginacion(0, 100));
    }

    @Test
    void mozoConIncluirInactivos_403() throws Exception {
        mvc.perform(get(URL).param("incluirInactivos", "true").with(mozo()))
           .andExpect(status().isForbidden())
           .andExpect(jsonPath("$.code").value("ACCESO_DENEGADO"));
        verifyNoInteractions(insumos);
    }

    @Test
    void cocinaConIncluirInactivos_403() throws Exception {
        mvc.perform(get(URL).param("incluirInactivos", "true").with(cocina())).andExpect(status().isForbidden());
        verifyNoInteractions(insumos);
    }

    @Test
    void adminConIncluirInactivos_todos() throws Exception {
        when(insumos.listar(true, new Paginacion(0, 100))).thenReturn(new Pagina<>(List.of(), 0, 100, 0));

        mvc.perform(get(URL).param("incluirInactivos", "true").with(admin())).andExpect(status().isOk());
        verify(insumos).listar(true, new Paginacion(0, 100));
    }

    @Test
    void listarSinToken_401() throws Exception {
        mvc.perform(get(URL)).andExpect(status().isUnauthorized());
    }

    @Test
    void incluirInactivosNoBooleano_400() throws Exception {
        mvc.perform(get(URL).param("incluirInactivos", "talvez").with(admin()))
           .andExpect(status().isBadRequest())
           .andExpect(jsonPath("$.code").value("PARAMETRO_INVALIDO"));
    }

    // ---- PUT ---------------------------------------------------------------------------------

    @Test
    void reemplazar_comoAdmin_200() throws Exception {
        when(insumos.reemplazar(any())).thenReturn(List.of(Insumo.reconstituir(4L, "Cebolla", 1, true),
                Insumo.reconstituir(11L, "Limón", 2, false)));

        guardar(admin(), LISTA)
           .andExpect(status().isOk())
           .andExpect(jsonPath("$[1].id").value(11))
           .andExpect(jsonPath("$[1].orden").value(2))
           .andExpect(jsonPath("$[1].activo").value(false));
        verify(insumos).reemplazar(List.of(new InsumoSolicitado(4L, "Cebolla", true),
                new InsumoSolicitado(null, "Limón", false)));
    }

    @Test
    void reemplazar_comoMozo_403() throws Exception {
        guardar(mozo(), LISTA).andExpect(status().isForbidden());
        verifyNoInteractions(insumos);
    }

    @Test
    void reemplazar_sinToken_401() throws Exception {
        guardar(null, LISTA).andExpect(status().isUnauthorized());
    }

    @Test
    void reemplazar_listaVacia_400() throws Exception {
        guardar(admin(), "[]")
           .andExpect(status().isBadRequest())
           .andExpect(jsonPath("$.code").value("VALIDACION_FALLIDA"));
        verifyNoInteractions(insumos);
    }

    @Test
    void reemplazar_nombreEnBlanco_400_conElIndice() throws Exception {
        guardar(admin(), "[{\"id\":4,\"nombre\":\"Cebolla\",\"activo\":true},{\"nombre\":\" \",\"activo\":true}]")
           .andExpect(status().isBadRequest())
           .andExpect(jsonPath("$.code").value("VALIDACION_FALLIDA"))
           .andExpect(jsonPath("$.fields[?(@.campo == '[1].nombre')]").exists());
        verifyNoInteractions(insumos);
    }

    @Test
    void reemplazar_noEsLista_400() throws Exception {
        guardar(admin(), "{\"id\":4}")
           .andExpect(status().isBadRequest())
           .andExpect(jsonPath("$.code").value("CUERPO_INVALIDO"));
    }

    @Test
    void reemplazar_nombreDuplicado_409() throws Exception {
        when(insumos.reemplazar(any())).thenThrow(new ConflictoNegocioException("INSUMO_DUPLICADO", "Repetido"));

        guardar(admin(), LISTA)
           .andExpect(status().isConflict())
           .andExpect(jsonPath("$.code").value("INSUMO_DUPLICADO"));
    }

    @Test
    void reemplazar_incompleta_422() throws Exception {
        when(insumos.reemplazar(any())).thenThrow(new ReglaNegocioException("INSUMOS_INCOMPLETOS", "Faltan"));

        guardar(admin(), LISTA)
           .andExpect(status().isUnprocessableEntity())
           .andExpect(jsonPath("$.code").value("INSUMOS_INCOMPLETOS"));
    }
}
