package pe.cevicherialourdes.identidad.infrastructure.adapter.in.web;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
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
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.request.RequestPostProcessor;

import pe.cevicherialourdes.identidad.domain.model.Rol;
import pe.cevicherialourdes.identidad.domain.model.Usuario;
import pe.cevicherialourdes.identidad.domain.port.in.GestionarUsuariosUseCase;
import pe.cevicherialourdes.identidad.domain.port.in.GestionarUsuariosUseCase.CambiosUsuario;
import pe.cevicherialourdes.identidad.domain.port.in.GestionarUsuariosUseCase.NuevoUsuario;
import pe.cevicherialourdes.shared.domain.exception.ConflictoNegocioException;
import pe.cevicherialourdes.shared.domain.exception.RecursoNoEncontradoException;
import pe.cevicherialourdes.shared.domain.exception.ReglaNegocioException;
import pe.cevicherialourdes.shared.domain.model.Pagina;
import pe.cevicherialourdes.shared.domain.model.Paginacion;
import pe.cevicherialourdes.support.ConfigWebPrueba;

@WebMvcTest(controllers = UsuarioController.class)
@Import(ConfigWebPrueba.class)
class UsuarioControllerTest {

    private static final String URL = "/api/v1/usuarios";
    private static final String NUEVO = "{\"nombre\":\"Diego\",\"username\":\"diego\",\"pin\":\"4826\",\"rol\":\"MOZO\"}";

    @Autowired MockMvc mvc;
    @MockitoBean GestionarUsuariosUseCase usuarios;

    private ResultActions enviar(MockHttpServletRequestBuilder peticion, RequestPostProcessor usuario, String cuerpo)
            throws Exception {
        peticion.contentType(MediaType.APPLICATION_JSON).content(cuerpo);
        return mvc.perform(usuario == null ? peticion : peticion.with(usuario));
    }

    private static Usuario diego(boolean activo) {
        return Usuario.reconstituir(5L, "Diego", "diego", "$2a$hash", Rol.MOZO, activo, 0, null, 3);
    }

    @Test
    void crear_201_conLocation_ySinHashNiVersion_hu02() throws Exception {
        when(usuarios.crear(new NuevoUsuario("Diego", "diego", "4826", Rol.MOZO))).thenReturn(diego(true));

        enviar(post(URL), admin(), NUEVO)
           .andExpect(status().isCreated())
           .andExpect(header().string("Location", org.hamcrest.Matchers.endsWith("/api/v1/usuarios/5")))
           .andExpect(jsonPath("$.id").value(5))
           .andExpect(jsonPath("$.username").value("diego"))
           .andExpect(jsonPath("$.rol").value("MOZO"))
           .andExpect(jsonPath("$.activo").value(true))
           .andExpect(jsonPath("$.pinHash").doesNotExist())
           .andExpect(jsonPath("$.pin").doesNotExist())
           .andExpect(jsonPath("$.versionCredenciales").doesNotExist());
    }

    @Test
    void crear_validacion_400() throws Exception {
        for (String cuerpo : new String[] {
            "{\"nombre\":\"Diego\",\"username\":\"diego\",\"pin\":\"482\",\"rol\":\"MOZO\"}",
            "{\"nombre\":\"\",\"username\":\"diego\",\"pin\":\"4826\",\"rol\":\"MOZO\"}",
            "{\"nombre\":\"Diego\",\"username\":\"diego\",\"pin\":\"4826\"}"}) {
            enviar(post(URL), admin(), cuerpo).andExpect(status().isBadRequest())
               .andExpect(jsonPath("$.code").value("VALIDACION_FALLIDA"));
        }
        enviar(post(URL), admin(), NUEVO.replace("MOZO", "JEFE")).andExpect(status().isBadRequest());
        verifyNoInteractions(usuarios);
    }

    @Test
    void crear_pinInvalidoNoSeDevuelveEnElError() throws Exception {
        enviar(post(URL), admin(), NUEVO.replace("4826", "48a6"))
           .andExpect(status().isBadRequest())
           .andExpect(jsonPath("$.fields[?(@.campo == 'pin')]").exists())
           .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.content()
                   .string(org.hamcrest.Matchers.not(org.hamcrest.Matchers.containsString("48a6"))));
    }

    @Test
    void crear_duplicado409_usernameInvalido422() throws Exception {
        when(usuarios.crear(any()))
                .thenThrow(new ConflictoNegocioException("USUARIO_DUPLICADO", "Ya existe"))
                .thenThrow(new ReglaNegocioException("USERNAME_INVALIDO", "No"));

        enviar(post(URL), admin(), NUEVO).andExpect(status().isConflict())
           .andExpect(jsonPath("$.code").value("USUARIO_DUPLICADO"));
        enviar(post(URL), admin(), NUEVO).andExpect(status().isUnprocessableEntity())
           .andExpect(jsonPath("$.code").value("USERNAME_INVALIDO"));
    }

    @Test
    void soloAdmin_401_403() throws Exception {
        enviar(post(URL), null, NUEVO).andExpect(status().isUnauthorized());
        enviar(post(URL), mozo(), NUEVO).andExpect(status().isForbidden())
           .andExpect(jsonPath("$.code").value("ACCESO_DENEGADO"));
        enviar(patch(URL + "/5"), cocina(), "{\"activo\":false}").andExpect(status().isForbidden());
        mvc.perform(get(URL).with(cocina())).andExpect(status().isForbidden());
        mvc.perform(get(URL)).andExpect(status().isUnauthorized());
        verifyNoInteractions(usuarios);
    }

    @Test
    void listar_200_paginado() throws Exception {
        when(usuarios.listar(new Paginacion(0, 50))).thenReturn(new Pagina<>(List.of(diego(false)), 0, 50, 1));

        mvc.perform(get(URL).with(admin()))
           .andExpect(status().isOk())
           .andExpect(jsonPath("$.contenido[0].username").value("diego"))
           .andExpect(jsonPath("$.contenido[0].activo").value(false))
           .andExpect(jsonPath("$.contenido[0].pinHash").doesNotExist())
           .andExpect(jsonPath("$.totalElementos").value(1));
    }

    @Test
    void actualizar_desactivar_200() throws Exception {
        when(usuarios.actualizar(5L, new CambiosUsuario(false, null, null))).thenReturn(diego(false));

        enviar(patch(URL + "/5"), admin(), "{\"activo\":false}")
           .andExpect(status().isOk())
           .andExpect(jsonPath("$.activo").value(false));
    }

    @Test
    void actualizar_pinYRol_seEntreganAlCasoDeUso() throws Exception {
        when(usuarios.actualizar(anyLong(), any())).thenReturn(diego(true));

        enviar(patch(URL + "/5"), admin(), "{\"pin\":\"9173\",\"rol\":\"COCINA\"}").andExpect(status().isOk());

        verify(usuarios).actualizar(5L, new CambiosUsuario(null, "9173", Rol.COCINA));
    }

    @Test
    void actualizar_sinCambios_oPinInvalido_400() throws Exception {
        enviar(patch(URL + "/5"), admin(), "{}").andExpect(status().isBadRequest());
        enviar(patch(URL + "/5"), admin(), "{\"pin\":\"12345\"}")
           .andExpect(status().isBadRequest())
           .andExpect(jsonPath("$.fields[?(@.campo == 'pin')]").exists());
        enviar(patch(URL + "/abc"), admin(), "{\"activo\":false}")
           .andExpect(status().isBadRequest())
           .andExpect(jsonPath("$.code").value("PARAMETRO_INVALIDO"));
        verifyNoInteractions(usuarios);
    }

    @Test
    void actualizar_404_y_ultimoAdmin409() throws Exception {
        when(usuarios.actualizar(anyLong(), any()))
                .thenThrow(new RecursoNoEncontradoException("USUARIO_NO_ENCONTRADO", "No"))
                .thenThrow(new ConflictoNegocioException("ULTIMO_ADMIN", "Unico"));

        enviar(patch(URL + "/9"), admin(), "{\"activo\":false}").andExpect(status().isNotFound())
           .andExpect(jsonPath("$.code").value("USUARIO_NO_ENCONTRADO"));
        enviar(patch(URL + "/1"), admin(), "{\"activo\":false}").andExpect(status().isConflict())
           .andExpect(jsonPath("$.code").value("ULTIMO_ADMIN"));
    }
}
