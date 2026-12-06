package pe.cevicherialourdes.carta.infrastructure.adapter.in.web;

import static org.mockito.ArgumentMatchers.anyBoolean;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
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

import pe.cevicherialourdes.carta.domain.model.Categoria;
import pe.cevicherialourdes.carta.domain.model.Producto;
import pe.cevicherialourdes.carta.domain.port.in.CambiarDisponibilidadUseCase;
import pe.cevicherialourdes.shared.domain.exception.ConflictoNegocioException;
import pe.cevicherialourdes.shared.domain.exception.RecursoNoEncontradoException;
import pe.cevicherialourdes.shared.domain.model.Dinero;
import pe.cevicherialourdes.support.ConfigWebPrueba;

@WebMvcTest(controllers = DisponibilidadController.class)
@Import({ConfigWebPrueba.class, ProductoWebMapperImpl.class})
class DisponibilidadControllerTest {

    private static final String URL = "/api/v1/productos/1/disponibilidad";

    @Autowired MockMvc mvc;
    @MockitoBean CambiarDisponibilidadUseCase disponibilidad;

    private ResultActions enviar(RequestPostProcessor usuario, String cuerpo) throws Exception {
        var peticion = patch(URL).contentType(MediaType.APPLICATION_JSON).content(cuerpo);
        return mvc.perform(usuario == null ? peticion : peticion.with(usuario));
    }

    private static Producto agotado() {
        return Producto.reconstituir(1L, "Ceviche de pescado", Categoria.PLATO, Dinero.de("15"), true, false, true,
                List.of(), List.of());
    }

    @Test
    void comoCocinaYAdmin_200_hu06() throws Exception {
        when(disponibilidad.cambiar(1L, false)).thenReturn(agotado());

        enviar(cocina(), "{\"disponible\":false}")
           .andExpect(status().isOk())
           .andExpect(jsonPath("$.id").value(1))
           .andExpect(jsonPath("$.disponible").value(false));
        enviar(admin(), "{\"disponible\":false}").andExpect(status().isOk());
    }

    @Test
    void sinDisponible_400() throws Exception {
        enviar(cocina(), "{}")
           .andExpect(status().isBadRequest())
           .andExpect(jsonPath("$.fields[?(@.campo == 'disponible')]").exists());
        verifyNoInteractions(disponibilidad);
    }

    @Test
    void sinToken401_mozo403() throws Exception {
        enviar(null, "{\"disponible\":false}").andExpect(status().isUnauthorized());
        enviar(mozo(), "{\"disponible\":false}")
           .andExpect(status().isForbidden())
           .andExpect(jsonPath("$.code").value("ACCESO_DENEGADO"));
        verifyNoInteractions(disponibilidad);
    }

    @Test
    void inexistente404_inactivo409() throws Exception {
        when(disponibilidad.cambiar(anyLong(), anyBoolean()))
                .thenThrow(new RecursoNoEncontradoException("PRODUCTO_NO_ENCONTRADO", "No"))
                .thenThrow(new ConflictoNegocioException("PRODUCTO_INACTIVO", "Baja"));

        enviar(cocina(), "{\"disponible\":false}")
           .andExpect(status().isNotFound())
           .andExpect(jsonPath("$.code").value("PRODUCTO_NO_ENCONTRADO"));
        enviar(cocina(), "{\"disponible\":false}")
           .andExpect(status().isConflict())
           .andExpect(jsonPath("$.code").value("PRODUCTO_INACTIVO"));
    }
}
