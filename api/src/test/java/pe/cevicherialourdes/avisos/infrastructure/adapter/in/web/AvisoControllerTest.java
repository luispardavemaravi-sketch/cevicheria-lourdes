package pe.cevicherialourdes.avisos.infrastructure.adapter.in.web;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;
import static pe.cevicherialourdes.support.ComoUsuario.admin;
import static pe.cevicherialourdes.support.ComoUsuario.cocina;
import static pe.cevicherialourdes.support.ComoUsuario.mozo;

import java.time.Instant;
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

import pe.cevicherialourdes.avisos.domain.model.AvisoInsumo;
import pe.cevicherialourdes.avisos.domain.model.EstadoAviso;
import pe.cevicherialourdes.avisos.domain.model.Prioridad;
import pe.cevicherialourdes.avisos.domain.port.in.AtenderAvisoUseCase;
import pe.cevicherialourdes.avisos.domain.port.in.EnviarAvisoUseCase;
import pe.cevicherialourdes.avisos.domain.port.in.EnviarAvisoUseCase.AvisoEnviado;
import pe.cevicherialourdes.avisos.domain.port.in.ListarAvisosUseCase;
import pe.cevicherialourdes.shared.domain.exception.RecursoNoEncontradoException;
import pe.cevicherialourdes.shared.domain.exception.ConflictoNegocioException;
import pe.cevicherialourdes.shared.domain.exception.ReglaNegocioException;
import pe.cevicherialourdes.shared.domain.model.Pagina;
import pe.cevicherialourdes.shared.domain.model.Paginacion;
import pe.cevicherialourdes.support.ConfigWebPrueba;

@WebMvcTest(controllers = AvisoController.class)
@Import(ConfigWebPrueba.class)
class AvisoControllerTest {

    private static final String URL = "/api/v1/avisos";
    private static final String CUERPO = "{\"insumoId\":4,\"prioridad\":\"URGENTE\"}";

    @Autowired MockMvc mvc;
    @MockitoBean EnviarAvisoUseCase enviar;
    @MockitoBean AtenderAvisoUseCase atender;
    @MockitoBean ListarAvisosUseCase listar;

    private ResultActions enviar(RequestPostProcessor usuario, String cuerpo) throws Exception {
        var peticion = post(URL).contentType(MediaType.APPLICATION_JSON).content(cuerpo);
        return mvc.perform(usuario == null ? peticion : peticion.with(usuario));
    }

    private static AvisoEnviado creado() {
        return new AvisoEnviado(AvisoInsumo.reconstituir(70L, 4L, "Cebolla", 2L, Prioridad.URGENTE,
                EstadoAviso.PENDIENTE, Instant.parse("2026-12-06T15:30:00Z"), null, null), false);
    }

    @Test
    void escalado_200_rn19() throws Exception {
        when(enviar.enviar(4L, 2L, Prioridad.URGENTE)).thenReturn(new AvisoEnviado(creado().aviso(), true));

        enviar(mozo(), CUERPO)
           .andExpect(status().isOk())
           .andExpect(jsonPath("$.id").value(70))
           .andExpect(jsonPath("$.prioridad").value("URGENTE"));
    }

    @Test
    void comoMozo_201() throws Exception {
        when(enviar.enviar(4L, 2L, Prioridad.URGENTE)).thenReturn(creado());

        enviar(mozo(), CUERPO)
           .andExpect(status().isCreated())
           .andExpect(jsonPath("$.id").value(70))
           .andExpect(jsonPath("$.insumo").value("Cebolla"))
           .andExpect(jsonPath("$.prioridad").value("URGENTE"))
           .andExpect(jsonPath("$.estado").value("PENDIENTE"))
           .andExpect(jsonPath("$.listoEn").doesNotExist());
        verify(enviar).enviar(4L, 2L, Prioridad.URGENTE);
    }

    @Test
    void comoAdmin_201_rn16() throws Exception {
        when(enviar.enviar(any(), any(), any())).thenReturn(creado());

        enviar(admin(), CUERPO).andExpect(status().isCreated());
    }

    @Test
    void sinPrioridad_400() throws Exception {
        enviar(mozo(), "{\"insumoId\":4}")
           .andExpect(status().isBadRequest())
           .andExpect(jsonPath("$.fields[?(@.campo == 'prioridad')]").exists());
        verifyNoInteractions(enviar);
    }

    @Test
    void prioridadDesconocida_400() throws Exception {
        enviar(mozo(), "{\"insumoId\":4,\"prioridad\":\"YA\"}")
           .andExpect(status().isBadRequest())
           .andExpect(jsonPath("$.code").value("CUERPO_INVALIDO"));
        verifyNoInteractions(enviar);
    }

    @Test
    void sinToken_401() throws Exception {
        enviar(null, CUERPO).andExpect(status().isUnauthorized());
        verifyNoInteractions(enviar);
    }

    @Test
    void comoCocina_403() throws Exception {
        enviar(cocina(), CUERPO)
           .andExpect(status().isForbidden())
           .andExpect(jsonPath("$.code").value("ACCESO_DENEGADO"));
        verifyNoInteractions(enviar);
    }

    @Test
    void yaPendiente_409() throws Exception {
        when(enviar.enviar(any(), any(), any()))
                .thenThrow(new ConflictoNegocioException("AVISO_YA_PENDIENTE", "Ya hay uno"));

        enviar(mozo(), CUERPO)
           .andExpect(status().isConflict())
           .andExpect(jsonPath("$.code").value("AVISO_YA_PENDIENTE"));
    }

    @Test
    void insumoInexistente_422_no404() throws Exception {
        when(enviar.enviar(any(), any(), any()))
                .thenThrow(new ReglaNegocioException("INSUMO_NO_ENCONTRADO", "No existe"));

        enviar(mozo(), CUERPO)
           .andExpect(status().isUnprocessableEntity())
           .andExpect(jsonPath("$.code").value("INSUMO_NO_ENCONTRADO"));
    }

    // ---- HU-29: PATCH /avisos/{id}/estado --------------------------------------------------

    private static final String URL_ESTADO = "/api/v1/avisos/70/estado";

    private ResultActions cambiar(String url, RequestPostProcessor usuario, String cuerpo) throws Exception {
        var peticion = patch(url).contentType(MediaType.APPLICATION_JSON).content(cuerpo);
        return mvc.perform(usuario == null ? peticion : peticion.with(usuario));
    }

    @Test
    void atender_comoCocina_200() throws Exception {
        when(atender.avanzar(70L, EstadoAviso.PREPARANDO)).thenReturn(AvisoInsumo.reconstituir(70L, 4L, "Cebolla",
                2L, Prioridad.URGENTE, EstadoAviso.PREPARANDO, Instant.parse("2026-12-06T15:30:00Z"),
                Instant.parse("2026-12-06T15:31:00Z"), null));

        cambiar(URL_ESTADO, cocina(), "{\"estado\":\"PREPARANDO\"}")
           .andExpect(status().isOk())
           .andExpect(jsonPath("$.estado").value("PREPARANDO"))
           .andExpect(jsonPath("$.preparandoEn").value("2026-12-06T15:31:00Z"));
    }

    @Test
    void atender_sinEstado_400() throws Exception {
        cambiar(URL_ESTADO, cocina(), "{}")
           .andExpect(status().isBadRequest())
           .andExpect(jsonPath("$.fields[?(@.campo == 'estado')]").exists());
        verifyNoInteractions(atender);
    }

    @Test
    void atender_estadoDesconocido_400() throws Exception {
        cambiar(URL_ESTADO, cocina(), "{\"estado\":\"HECHO\"}")
           .andExpect(status().isBadRequest())
           .andExpect(jsonPath("$.code").value("CUERPO_INVALIDO"));
        verifyNoInteractions(atender);
    }

    @Test
    void atender_idNoNumerico_400() throws Exception {
        cambiar("/api/v1/avisos/abc/estado", cocina(), "{\"estado\":\"LISTO\"}")
           .andExpect(status().isBadRequest())
           .andExpect(jsonPath("$.code").value("PARAMETRO_INVALIDO"));
    }

    @Test
    void atender_sinToken_401() throws Exception {
        cambiar(URL_ESTADO, null, "{\"estado\":\"LISTO\"}").andExpect(status().isUnauthorized());
        verifyNoInteractions(atender);
    }

    @Test
    void atender_comoMozo_403() throws Exception {
        cambiar(URL_ESTADO, mozo(), "{\"estado\":\"LISTO\"}").andExpect(status().isForbidden());
        verifyNoInteractions(atender);
    }

    @Test
    void atender_comoAdmin_200_heredaCocina_rn16() throws Exception {
        when(atender.avanzar(70L, EstadoAviso.PREPARANDO)).thenReturn(AvisoInsumo.reconstituir(70L, 4L, "Cebolla",
                2L, Prioridad.URGENTE, EstadoAviso.PREPARANDO, Instant.parse("2026-12-06T15:30:00Z"),
                Instant.parse("2026-12-06T15:31:00Z"), null));

        cambiar(URL_ESTADO, admin(), "{\"estado\":\"PREPARANDO\"}").andExpect(status().isOk());
    }

    @Test
    void atender_inexistente_404() throws Exception {
        when(atender.avanzar(70L, EstadoAviso.LISTO))
                .thenThrow(new RecursoNoEncontradoException("AVISO_NO_ENCONTRADO", "No existe"));

        cambiar(URL_ESTADO, cocina(), "{\"estado\":\"LISTO\"}")
           .andExpect(status().isNotFound())
           .andExpect(jsonPath("$.code").value("AVISO_NO_ENCONTRADO"));
    }

    @Test
    void atender_transicionInvalida_409() throws Exception {
        when(atender.avanzar(70L, EstadoAviso.LISTO))
                .thenThrow(new ConflictoNegocioException("AVISO_TRANSICION_INVALIDA", "Salto"));

        cambiar(URL_ESTADO, cocina(), "{\"estado\":\"LISTO\"}")
           .andExpect(status().isConflict())
           .andExpect(jsonPath("$.code").value("AVISO_TRANSICION_INVALIDA"));
    }

    // ---- B-04: GET /avisos ------------------------------------------------------------------

    @Test
    void listar_comoMozo_200_activosPorDefecto() throws Exception {
        when(listar.listar(true, new Paginacion(0, 50)))
                .thenReturn(new Pagina<>(List.of(creado().aviso()), 0, 50, 1));

        mvc.perform(get(URL).with(mozo()))
           .andExpect(status().isOk())
           .andExpect(jsonPath("$.pagina").value(0))
           .andExpect(jsonPath("$.tamano").value(50))
           .andExpect(jsonPath("$.totalElementos").value(1))
           .andExpect(jsonPath("$.contenido[0].id").value(70))
           .andExpect(jsonPath("$.contenido[0].insumoId").value(4))
           .andExpect(jsonPath("$.contenido[0].insumo").value("Cebolla"))
           .andExpect(jsonPath("$.contenido[0].prioridad").value("URGENTE"))
           .andExpect(jsonPath("$.contenido[0].estado").value("PENDIENTE"));
    }

    @Test
    void listar_comoCocinaYAdmin_200_conActivosFalseYPaginacion() throws Exception {
        when(listar.listar(false, new Paginacion(1, 20))).thenReturn(new Pagina<>(List.of(), 1, 20, 0));

        mvc.perform(get(URL).param("activos", "false").param("page", "1").param("size", "20").with(cocina()))
           .andExpect(status().isOk())
           .andExpect(jsonPath("$.pagina").value(1))
           .andExpect(jsonPath("$.tamano").value(20));
        mvc.perform(get(URL).param("activos", "false").param("page", "1").param("size", "20").with(admin()))
           .andExpect(status().isOk());
    }

    @Test
    void listar_activosInvalido_400() throws Exception {
        mvc.perform(get(URL).param("activos", "si").with(mozo()))
           .andExpect(status().isBadRequest())
           .andExpect(jsonPath("$.code").value("PARAMETRO_INVALIDO"));
        verifyNoInteractions(listar);
    }

    @Test
    void listar_sinToken_401() throws Exception {
        mvc.perform(get(URL)).andExpect(status().isUnauthorized());
        verifyNoInteractions(listar);
    }
}
