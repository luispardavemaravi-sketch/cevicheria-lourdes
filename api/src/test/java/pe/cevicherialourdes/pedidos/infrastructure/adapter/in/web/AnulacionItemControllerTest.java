package pe.cevicherialourdes.pedidos.infrastructure.adapter.in.web;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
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

import pe.cevicherialourdes.pedidos.domain.model.Cuenta;
import pe.cevicherialourdes.pedidos.domain.model.DetallePedido;
import pe.cevicherialourdes.pedidos.domain.model.EstadoCuenta;
import pe.cevicherialourdes.pedidos.domain.model.EstadoPedido;
import pe.cevicherialourdes.pedidos.domain.model.NumeroMesa;
import pe.cevicherialourdes.pedidos.domain.model.Pedido;
import pe.cevicherialourdes.pedidos.domain.model.TipoCuenta;
import pe.cevicherialourdes.pedidos.domain.port.in.AnularItemUseCase;
import pe.cevicherialourdes.shared.domain.exception.ConflictoNegocioException;
import pe.cevicherialourdes.shared.domain.exception.RecursoNoEncontradoException;
import pe.cevicherialourdes.shared.domain.exception.ReglaNegocioException;
import pe.cevicherialourdes.shared.domain.model.Dinero;
import pe.cevicherialourdes.support.ConfigWebPrueba;

@WebMvcTest(controllers = AnulacionItemController.class)
@Import(ConfigWebPrueba.class)
class AnulacionItemControllerTest {

    private static final String URL = "/api/v1/pedidos/50/items/101";
    private static final String CUERPO = "{\"motivo\":\"Cambio de plato\"}";
    private static final Instant AHORA = Instant.parse("2026-12-06T16:00:00Z");

    @Autowired MockMvc mvc;
    @MockitoBean AnularItemUseCase anular;

    private ResultActions enviar(String url, RequestPostProcessor usuario, String cuerpo) throws Exception {
        var peticion = delete(url).contentType(MediaType.APPLICATION_JSON).content(cuerpo);
        return mvc.perform(usuario == null ? peticion : peticion.with(usuario));
    }

    private static AnularItemUseCase.ItemAnulado anulado() {
        Pedido pedido = Pedido.reconstituir(50L, 20L, 2L, EstadoPedido.ENTREGADO, AHORA, null, AHORA,
                List.of(DetallePedido.reconstituir(102L, 2L, 5L, "Inca Kola Personal", 1, Dinero.de("3.50"), false,
                        false)), 4L);
        Cuenta cuenta = Cuenta.reconstituir(20L, TipoCuenta.MESA, new NumeroMesa(5), null, EstadoCuenta.ABIERTA,
                Dinero.de("3.50"), AHORA, 5L);
        return new AnularItemUseCase.ItemAnulado(pedido, cuenta, new Pedido.ItemAnulado(50L, 101L,
                Dinero.de("50.00"), "Cambio de plato", 1L, AHORA, true, false));
    }

    @Test
    void comoAdmin_200() throws Exception {
        when(anular.anular(50L, 101L, "Cambio de plato", 1L)).thenReturn(anulado());

        enviar(URL, admin(), CUERPO)
           .andExpect(status().isOk())
           .andExpect(jsonPath("$.pedidoId").value(50))
           .andExpect(jsonPath("$.itemId").value(101))
           .andExpect(jsonPath("$.estadoPedido").value("ENTREGADO"))
           .andExpect(jsonPath("$.importeAnulado").value(50.00))
           .andExpect(jsonPath("$.cuentaId").value(20))
           .andExpect(jsonPath("$.totalCuenta").value(3.50))
           .andExpect(jsonPath("$.motivo").value("Cambio de plato"))
           .andExpect(jsonPath("$.anuladoPor").value(1))
           .andExpect(jsonPath("$.anuladoEn").value("2026-12-06T16:00:00Z"))
           .andExpect(jsonPath("$.retiradoDeCocina").value(true));
    }

    @Test
    void anuladoPor_saleDelJwt_nuncaDelCuerpo() throws Exception {
        when(anular.anular(anyLong(), anyLong(), any(), any())).thenReturn(anulado());

        enviar(URL, admin(), "{\"motivo\":\"x\",\"anuladoPor\":999}").andExpect(status().isOk());

        verify(anular).anular(50L, 101L, "x", 1L);
    }

    @Test
    void motivoVacioOLargo_400() throws Exception {
        for (String cuerpo : new String[] {"{}", "{\"motivo\":\"  \"}",
                "{\"motivo\":\"" + "x".repeat(121) + "\"}"}) {
            enviar(URL, admin(), cuerpo)
               .andExpect(status().isBadRequest())
               .andExpect(jsonPath("$.fields[?(@.campo == 'motivo')]").exists());
        }
        verifyNoInteractions(anular);
    }

    @Test
    void sinCuerpoOIdNoNumerico_400() throws Exception {
        mvc.perform(delete(URL).with(admin())).andExpect(status().isBadRequest());
        enviar("/api/v1/pedidos/50/items/abc", admin(), CUERPO)
           .andExpect(status().isBadRequest())
           .andExpect(jsonPath("$.code").value("PARAMETRO_INVALIDO"));
        verifyNoInteractions(anular);
    }

    @Test
    void sinToken_401() throws Exception {
        enviar(URL, null, CUERPO).andExpect(status().isUnauthorized());
        verifyNoInteractions(anular);
    }

    @Test
    void mozoYCocina_403_soloAdmin_rn10() throws Exception {
        enviar(URL, mozo(), CUERPO)
           .andExpect(status().isForbidden())
           .andExpect(jsonPath("$.code").value("ACCESO_DENEGADO"));
        enviar(URL, cocina(), CUERPO).andExpect(status().isForbidden());
        verifyNoInteractions(anular);
    }

    @Test
    void pedidoOItemInexistente_404() throws Exception {
        when(anular.anular(anyLong(), anyLong(), any(), any()))
                .thenThrow(new RecursoNoEncontradoException("PEDIDO_NO_ENCONTRADO", "No existe"))
                .thenThrow(new RecursoNoEncontradoException("ITEM_NO_ENCONTRADO", "No existe"));

        enviar(URL, admin(), CUERPO)
           .andExpect(status().isNotFound())
           .andExpect(jsonPath("$.code").value("PEDIDO_NO_ENCONTRADO"));
        enviar(URL, admin(), CUERPO)
           .andExpect(status().isNotFound())
           .andExpect(jsonPath("$.code").value("ITEM_NO_ENCONTRADO"));
    }

    @Test
    void negocioYConcurrencia_409() throws Exception {
        when(anular.anular(anyLong(), anyLong(), any(), any()))
                .thenThrow(new ConflictoNegocioException("CUENTA_PAGADA", "Pagada"))
                .thenThrow(new ConflictoNegocioException("ITEM_YA_ANULADO", "Ya anulado"))
                .thenThrow(new ObjectOptimisticLockingFailureException("PedidoEntity", 50L));

        enviar(URL, admin(), CUERPO).andExpect(status().isConflict())
           .andExpect(jsonPath("$.code").value("CUENTA_PAGADA"));
        enviar(URL, admin(), CUERPO).andExpect(status().isConflict())
           .andExpect(jsonPath("$.code").value("ITEM_YA_ANULADO"));
        enviar(URL, admin(), CUERPO).andExpect(status().isConflict())
           .andExpect(jsonPath("$.code").value("CONFLICTO_CONCURRENTE"));
    }

    @Test
    void motivoInvalidoEnDominio_422() throws Exception {
        when(anular.anular(anyLong(), anyLong(), any(), any()))
                .thenThrow(new ReglaNegocioException("MOTIVO_REQUERIDO", "Indica el motivo"));

        enviar(URL, admin(), CUERPO)
           .andExpect(status().isUnprocessableEntity())
           .andExpect(jsonPath("$.code").value("MOTIVO_REQUERIDO"));
    }
}
