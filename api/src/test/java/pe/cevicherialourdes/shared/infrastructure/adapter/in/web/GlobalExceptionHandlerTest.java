package pe.cevicherialourdes.shared.infrastructure.adapter.in.web;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.web.servlet.MockMvc;

import pe.cevicherialourdes.shared.infrastructure.config.ClockConfig;
import pe.cevicherialourdes.shared.infrastructure.config.ProblemDetailSecurityHandler;
import pe.cevicherialourdes.shared.infrastructure.config.SecurityConfig;

@WebMvcTest(controllers = ErrorProbeController.class)
@Import({ClockConfig.class, SecurityConfig.class, ProblemDetailSecurityHandler.class,
        pe.cevicherialourdes.support.CredencialesVigentesPrueba.class})
class GlobalExceptionHandlerTest {

    private static final String BASE = "/test/errores";

    @Autowired
    MockMvc mvc;

    @Test
    @WithMockUser
    void recursoNoEncontrado_devuelve404ConCodigoEstable() throws Exception {
        mvc.perform(get(BASE + "/no-encontrado"))
           .andExpect(status().isNotFound())
           .andExpect(content().contentType(MediaType.APPLICATION_PROBLEM_JSON))
           .andExpect(jsonPath("$.code").value("CUENTA_NO_ENCONTRADA"))
           .andExpect(jsonPath("$.detail").value("La cuenta 152 no existe"))
           .andExpect(jsonPath("$.status").value(404))
           .andExpect(jsonPath("$.timestamp").exists())
           .andExpect(jsonPath("$.trace").doesNotExist());
    }

    @Test
    @WithMockUser
    void conflictoDeNegocio_devuelve409() throws Exception {
        mvc.perform(get(BASE + "/conflicto"))
           .andExpect(status().isConflict())
           .andExpect(jsonPath("$.code").value("MESA_OCUPADA"));
    }

    @Test
    @WithMockUser
    void reglaDeNegocio_devuelve422() throws Exception {
        mvc.perform(get(BASE + "/regla"))
           .andExpect(status().isUnprocessableEntity())
           .andExpect(jsonPath("$.code").value("TAPER_SOLO_EN_MESA"));
    }

    @Test
    @WithMockUser
    void noAutenticadoDeNegocio_devuelve401() throws Exception {
        mvc.perform(get(BASE + "/no-autenticado"))
           .andExpect(status().isUnauthorized())
           .andExpect(content().contentType(MediaType.APPLICATION_PROBLEM_JSON))
           .andExpect(jsonPath("$.code").value("CREDENCIALES_INVALIDAS"));
    }

    @Test
    @WithMockUser
    void accesoBloqueado_devuelve423() throws Exception {
        mvc.perform(get(BASE + "/bloqueado"))
           .andExpect(status().isLocked())
           .andExpect(jsonPath("$.code").value("USUARIO_BLOQUEADO"));
    }

    @Test
    @WithMockUser
    void dtoInvalido_devuelve400ConLosCamposQueFallaron() throws Exception {
        mvc.perform(post(BASE + "/validacion")
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                        {"nombre": "", "cantidad": -2}
                        """))
           .andExpect(status().isBadRequest())
           .andExpect(jsonPath("$.code").value("VALIDACION_FALLIDA"))
           .andExpect(jsonPath("$.fields.length()").value(2))
           .andExpect(jsonPath("$.fields[?(@.campo == 'nombre')]").exists())
           .andExpect(jsonPath("$.fields[?(@.campo == 'cantidad')]").exists());
    }

    @Test
    @WithMockUser
    void jsonMalformado_devuelve400() throws Exception {
        mvc.perform(post(BASE + "/validacion")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{ esto no es json"))
           .andExpect(status().isBadRequest())
           .andExpect(jsonPath("$.code").value("CUERPO_INVALIDO"));
    }

    // ---- fix/errores-entrada: ningun input del usuario produce 500 ----------------------------

    @Test
    @WithMockUser
    void cuerpoAusente_devuelve400() throws Exception {
        mvc.perform(post(BASE + "/validacion").contentType(MediaType.APPLICATION_JSON))
           .andExpect(status().isBadRequest())
           .andExpect(content().contentType(MediaType.APPLICATION_PROBLEM_JSON))
           .andExpect(jsonPath("$.code").value("CUERPO_INVALIDO"));
    }

    @Test
    @WithMockUser
    void tipoIncorrectoEnElJson_devuelve400() throws Exception {
        mvc.perform(post(BASE + "/validacion").contentType(MediaType.APPLICATION_JSON)
                .content("{\"nombre\": \"x\", \"cantidad\": \"dos\"}"))
           .andExpect(status().isBadRequest())
           .andExpect(jsonPath("$.code").value("CUERPO_INVALIDO"));
    }

    @Test
    @WithMockUser
    void parametroObligatorioAusente_devuelve400() throws Exception {
        mvc.perform(get(BASE + "/parametro"))
           .andExpect(status().isBadRequest())
           .andExpect(content().contentType(MediaType.APPLICATION_PROBLEM_JSON))
           .andExpect(jsonPath("$.code").value("PARAMETRO_REQUERIDO"))
           .andExpect(jsonPath("$.detail").value("Falta el parametro 'n'"));
    }

    @Test
    @WithMockUser
    void parametroConTipoIncorrecto_devuelve400() throws Exception {
        mvc.perform(get(BASE + "/parametro").param("n", "abc"))
           .andExpect(status().isBadRequest())
           .andExpect(content().contentType(MediaType.APPLICATION_PROBLEM_JSON))
           .andExpect(jsonPath("$.code").value("PARAMETRO_INVALIDO"));
    }

    @Test
    @WithMockUser
    void numeroQueNoCabeEnInt_devuelve400() throws Exception {
        mvc.perform(get(BASE + "/parametro").param("n", "99999999999"))
           .andExpect(status().isBadRequest())
           .andExpect(jsonPath("$.code").value("PARAMETRO_INVALIDO"));
    }

    @Test
    @WithMockUser
    void metodoNoSoportado_devuelve405ConAllow() throws Exception {
        mvc.perform(put(BASE + "/validacion").contentType(MediaType.APPLICATION_JSON).content("{}"))
           .andExpect(status().isMethodNotAllowed())
           .andExpect(content().contentType(MediaType.APPLICATION_PROBLEM_JSON))
           .andExpect(header().string("Allow", "POST"))
           .andExpect(jsonPath("$.code").value("METODO_NO_PERMITIDO"));
    }

    @Test
    @WithMockUser
    void tipoDeContenidoNoSoportado_devuelve415() throws Exception {
        mvc.perform(post(BASE + "/validacion").contentType(MediaType.TEXT_PLAIN).content("nombre=x"))
           .andExpect(status().isUnsupportedMediaType())
           .andExpect(content().contentType(MediaType.APPLICATION_PROBLEM_JSON))
           .andExpect(jsonPath("$.code").value("TIPO_CONTENIDO_NO_SOPORTADO"));
    }

    @Test
    @WithMockUser
    void formatoDeRespuestaNoAceptable_devuelve406EnProblemJson() throws Exception {
        mvc.perform(get(BASE + "/parametro").param("n", "1").accept(MediaType.APPLICATION_XML))
           .andExpect(status().isNotAcceptable())
           .andExpect(content().contentType(MediaType.APPLICATION_PROBLEM_JSON))
           .andExpect(jsonPath("$.code").value("FORMATO_NO_ACEPTABLE"));
    }

    @Test
    @WithMockUser
    void rutaInexistente_devuelve404() throws Exception {
        mvc.perform(get(BASE + "/no-existe"))
           .andExpect(status().isNotFound())
           .andExpect(jsonPath("$.code").value("RUTA_NO_ENCONTRADA"));
    }

    /** Red de seguridad: un 4xx de Spring MVC sin handler propio conserva su estado; nunca sale como 500. */
    @Test
    @WithMockUser
    void otroErrorDeSolicitudDeSpring_conservaSu4xx() throws Exception {
        mvc.perform(get(BASE + "/header"))
           .andExpect(status().isBadRequest())
           .andExpect(content().contentType(MediaType.APPLICATION_PROBLEM_JSON))
           .andExpect(jsonPath("$.code").value("SOLICITUD_INVALIDA"));
    }

    @Test
    @WithMockUser
    void errorInesperado_devuelve500SinFiltrarDetallesInternos() throws Exception {
        mvc.perform(get(BASE + "/inesperado"))
           .andExpect(status().isInternalServerError())
           .andExpect(jsonPath("$.code").value("ERROR_INTERNO"))
           .andExpect(content().string(not(containsString("detalle interno"))))
           .andExpect(content().string(not(containsString("IllegalStateException"))));
    }

    @Test
    void sinSesion_devuelve401EnFormatoProblemDetail() throws Exception {
        mvc.perform(get(BASE + "/no-encontrado"))
           .andExpect(status().isUnauthorized())
           .andExpect(content().contentType(MediaType.APPLICATION_PROBLEM_JSON))
           .andExpect(jsonPath("$.code").value("NO_AUTENTICADO"));
    }
}
