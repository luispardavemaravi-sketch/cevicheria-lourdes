package pe.cevicherialourdes.pedidos.infrastructure.adapter.in.web;

import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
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
import org.springframework.orm.ObjectOptimisticLockingFailureException;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.RequestPostProcessor;

import pe.cevicherialourdes.pedidos.domain.model.EstadoPedido;
import pe.cevicherialourdes.pedidos.domain.model.Pedido;
import pe.cevicherialourdes.pedidos.domain.port.in.CambiarEstadoPedidoUseCase;
import pe.cevicherialourdes.shared.domain.exception.ConflictoNegocioException;
import pe.cevicherialourdes.shared.domain.exception.RecursoNoEncontradoException;
import pe.cevicherialourdes.support.ConfigWebPrueba;

@WebMvcTest(controllers = EstadoPedidoController.class)
@Import(ConfigWebPrueba.class)
class EstadoPedidoControllerTest {

    private static final String URL = "/api/v1/pedidos/50/estado";
    private static final String LISTO = "{\"accion\":\"MARCAR_LISTO\"}";
    private static final String DESHACER = "{\"accion\":\"DESHACER_LISTO\"}";
    private static final String ENTREGADO = "{\"accion\":\"MARCAR_ENTREGADO\"}";
    private static final Instant LISTO_EN = Instant.parse("2026-12-06T15:30:00Z");

    @Autowired MockMvc mvc;
    @MockitoBean CambiarEstadoPedidoUseCase cambiar;

    private ResultActions enviar(String url, RequestPostProcessor usuario, String cuerpo) throws Exception {
        var peticion = patch(url).contentType(MediaType.APPLICATION_JSON).content(cuerpo);
        return mvc.perform(usuario == null ? peticion : peticion.with(usuario));
    }

    private static Pedido en(EstadoPedido estado, Instant listoEn) {
        return Pedido.reconstituir(50L, 20L, 2L, estado, LISTO_EN.minusSeconds(600), listoEn, null, List.of(), 1L);
    }

    @Test
    void marcarListo_200_conDeshacerHasta() throws Exception {
        when(cambiar.marcarListo(50L)).thenReturn(en(EstadoPedido.LISTO, LISTO_EN));

        enviar(URL, cocina(), LISTO)
           .andExpect(status().isOk())
           .andExpect(jsonPath("$.id").value(50))
           .andExpect(jsonPath("$.estado").value("LISTO"))
           .andExpect(jsonPath("$.listoEn").value("2026-12-06T15:30:00Z"))
           .andExpect(jsonPath("$.deshacerHasta").value("2026-12-06T15:30:10Z"));
    }

    @Test
    void deshacer_200_vuelveAPendiente() throws Exception {
        when(cambiar.deshacerListo(50L)).thenReturn(en(EstadoPedido.PENDIENTE, null));

        enviar(URL, cocina(), DESHACER)
           .andExpect(status().isOk())
           .andExpect(jsonPath("$.estado").value("PENDIENTE"))
           .andExpect(jsonPath("$.deshacerHasta").doesNotExist());
    }

    @Test
    void sinAccion_400() throws Exception {
        enviar(URL, cocina(), "{}")
           .andExpect(status().isBadRequest())
           .andExpect(jsonPath("$.fields[?(@.campo == 'accion')]").exists());
        verifyNoInteractions(cambiar);
    }

    @Test
    void accionDesconocida_400() throws Exception {
        enviar(URL, cocina(), "{\"accion\":\"ENTREGAR_YA\"}")
           .andExpect(status().isBadRequest())
           .andExpect(jsonPath("$.code").value("CUERPO_INVALIDO"));
        verifyNoInteractions(cambiar);
    }

    @Test
    void idNoNumerico_400() throws Exception {
        enviar("/api/v1/pedidos/abc/estado", cocina(), LISTO)
           .andExpect(status().isBadRequest())
           .andExpect(jsonPath("$.code").value("PARAMETRO_INVALIDO"));
        verifyNoInteractions(cambiar);
    }

    @Test
    void sinToken_401() throws Exception {
        enviar(URL, null, LISTO).andExpect(status().isUnauthorized());
        verifyNoInteractions(cambiar);
    }

    @Test
    void comoMozo_listoODeshacer_403() throws Exception {
        enviar(URL, mozo(), LISTO)
           .andExpect(status().isForbidden())
           .andExpect(jsonPath("$.code").value("ACCESO_DENEGADO"));
        enviar(URL, mozo(), DESHACER).andExpect(status().isForbidden());
        verifyNoInteractions(cambiar);
    }

    @Test
    void entregado_comoMozo_200_hu16() throws Exception {
        Pedido entregado = Pedido.reconstituir(50L, 20L, 2L, EstadoPedido.ENTREGADO, LISTO_EN.minusSeconds(600),
                LISTO_EN, LISTO_EN.plusSeconds(60), List.of(), 2L);
        when(cambiar.marcarEntregado(50L)).thenReturn(entregado);

        enviar(URL, mozo(), ENTREGADO)
           .andExpect(status().isOk())
           .andExpect(jsonPath("$.estado").value("ENTREGADO"))
           .andExpect(jsonPath("$.entregadoEn").value("2026-12-06T15:31:00Z"))
           .andExpect(jsonPath("$.deshacerHasta").doesNotExist());
    }

    @Test
    void entregado_comoCocina_403_soloMozo() throws Exception {
        enviar(URL, cocina(), ENTREGADO)
           .andExpect(status().isForbidden())
           .andExpect(jsonPath("$.code").value("ACCESO_DENEGADO"));
        verifyNoInteractions(cambiar);
    }

    @Test
    void entregado_comoAdmin_200_heredaMozo_rn16() throws Exception {
        when(cambiar.marcarEntregado(50L)).thenReturn(en(EstadoPedido.ENTREGADO, LISTO_EN));

        enviar(URL, admin(), ENTREGADO).andExpect(status().isOk());
    }

    @Test
    void entregado_sinEstarListo_409() throws Exception {
        when(cambiar.marcarEntregado(50L)).thenThrow(new ConflictoNegocioException("PEDIDO_NO_LISTO", "Pendiente"));

        enviar(URL, mozo(), ENTREGADO)
           .andExpect(status().isConflict())
           .andExpect(jsonPath("$.code").value("PEDIDO_NO_LISTO"));
    }

    @Test
    void entregado_pedidoInexistente_404() throws Exception {
        when(cambiar.marcarEntregado(50L))
                .thenThrow(new RecursoNoEncontradoException("PEDIDO_NO_ENCONTRADO", "No existe"));

        enviar(URL, mozo(), ENTREGADO)
           .andExpect(status().isNotFound())
           .andExpect(jsonPath("$.code").value("PEDIDO_NO_ENCONTRADO"));
    }

    @Test
    void comoAdmin_200_heredaCocina_rn16() throws Exception {
        when(cambiar.marcarListo(50L)).thenReturn(en(EstadoPedido.LISTO, LISTO_EN));

        enviar(URL, admin(), LISTO).andExpect(status().isOk());
    }

    @Test
    void pedidoInexistente_404() throws Exception {
        when(cambiar.marcarListo(50L))
                .thenThrow(new RecursoNoEncontradoException("PEDIDO_NO_ENCONTRADO", "No existe"));

        enviar(URL, cocina(), LISTO)
           .andExpect(status().isNotFound())
           .andExpect(jsonPath("$.code").value("PEDIDO_NO_ENCONTRADO"));
    }

    @Test
    void yaListo_409() throws Exception {
        when(cambiar.marcarListo(50L)).thenThrow(new ConflictoNegocioException("PEDIDO_NO_PENDIENTE", "Ya listo"));

        enviar(URL, cocina(), LISTO)
           .andExpect(status().isConflict())
           .andExpect(jsonPath("$.code").value("PEDIDO_NO_PENDIENTE"));
    }

    @Test
    void deshacerExpirado_409() throws Exception {
        when(cambiar.deshacerListo(50L)).thenThrow(new ConflictoNegocioException("DESHACER_EXPIRADO", "Tarde"));

        enviar(URL, cocina(), DESHACER)
           .andExpect(status().isConflict())
           .andExpect(jsonPath("$.code").value("DESHACER_EXPIRADO"));
    }

    @Test
    void cambioSimultaneo_409ConflictoConcurrente() throws Exception {
        when(cambiar.marcarListo(50L)).thenThrow(new ObjectOptimisticLockingFailureException("PedidoEntity", 50L));

        enviar(URL, cocina(), LISTO)
           .andExpect(status().isConflict())
           .andExpect(jsonPath("$.code").value("CONFLICTO_CONCURRENTE"));
    }
}
