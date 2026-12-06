package pe.cevicherialourdes.pedidos.infrastructure.adapter.in.web;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.eq;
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
import pe.cevicherialourdes.pedidos.domain.port.in.RegistrarPedidoUseCase;
import pe.cevicherialourdes.pedidos.domain.port.in.RegistrarPedidoUseCase.LineaSolicitada;
import pe.cevicherialourdes.pedidos.domain.port.in.RegistrarPedidoUseCase.PedidoRegistrado;
import pe.cevicherialourdes.shared.domain.exception.ConflictoNegocioException;
import pe.cevicherialourdes.shared.domain.exception.RecursoNoEncontradoException;
import pe.cevicherialourdes.shared.domain.exception.ReglaNegocioException;
import pe.cevicherialourdes.shared.domain.model.Dinero;
import pe.cevicherialourdes.support.ConfigWebPrueba;

@WebMvcTest(controllers = CuentaController.class)
@Import({ConfigWebPrueba.class, PedidoWebMapperImpl.class})
class CuentaControllerTest {

    private static final String URL = "/api/v1/cuentas/20/pedidos";
    private static final String CUERPO = "{\"items\":[{\"productoId\":1,\"cantidad\":1}]}";
    private static final Instant AHORA = Instant.parse("2026-12-06T15:30:00Z");

    @Autowired MockMvc mvc;
    @MockitoBean RegistrarPedidoUseCase registrar;

    private ResultActions enviar(String url, RequestPostProcessor usuario, String cuerpo) throws Exception {
        var peticion = post(url).contentType(MediaType.APPLICATION_JSON).content(cuerpo);
        return mvc.perform(usuario == null ? peticion : peticion.with(usuario));
    }

    private static PedidoRegistrado segundoPedido() {
        Cuenta cuenta = Cuenta.reconstituir(20L, TipoCuenta.MESA, new NumeroMesa(5), null, EstadoCuenta.ABIERTA,
                Dinero.de("45.00"), AHORA, 2L);
        Pedido pedido = Pedido.reconstituir(51L, 20L, 2L, EstadoPedido.PENDIENTE, AHORA, null, null, List.of(
                DetallePedido.reconstituir(110L, 1L, null, "Ceviche de pescado", 1, Dinero.de("15.00"), true, false)));
        return new PedidoRegistrado(cuenta, pedido);
    }

    @Test
    void comoMozo_201_mismaCuentaConTotalAcumulado() throws Exception {
        when(registrar.agregarACuenta(eq(20L), eq(2L), any())).thenReturn(segundoPedido());

        enviar(URL, mozo(), CUERPO)
           .andExpect(status().isCreated())
           .andExpect(jsonPath("$.cuentaId").value(20))
           .andExpect(jsonPath("$.mesa").value(5))
           .andExpect(jsonPath("$.totalCuenta").value(45.00))
           .andExpect(jsonPath("$.pedido.id").value(51))
           .andExpect(jsonPath("$.pedido.subtotal").value(15.00));

        verify(registrar).agregarACuenta(20L, 2L, List.of(new LineaSolicitada(1L, null, 1)));
    }

    @Test
    void comoAdmin_tambienPuede_rn16() throws Exception {
        when(registrar.agregarACuenta(anyLong(), any(), any())).thenReturn(segundoPedido());

        enviar(URL, admin(), CUERPO).andExpect(status().isCreated());
    }

    @Test
    void sinToken_401() throws Exception {
        enviar(URL, null, CUERPO).andExpect(status().isUnauthorized());
        verifyNoInteractions(registrar);
    }

    @Test
    void comoCocina_403() throws Exception {
        enviar(URL, cocina(), CUERPO)
           .andExpect(status().isForbidden())
           .andExpect(jsonPath("$.code").value("ACCESO_DENEGADO"));
        verifyNoInteractions(registrar);
    }

    @Test
    void sinItems_400() throws Exception {
        enviar(URL, mozo(), "{\"items\":[]}")
           .andExpect(status().isBadRequest())
           .andExpect(jsonPath("$.fields[?(@.campo == 'items')]").exists());
        verifyNoInteractions(registrar);
    }

    @Test
    void idNoNumerico_400() throws Exception {
        enviar("/api/v1/cuentas/abc/pedidos", mozo(), CUERPO)
           .andExpect(status().isBadRequest())
           .andExpect(jsonPath("$.code").value("PARAMETRO_INVALIDO"));
        verifyNoInteractions(registrar);
    }

    @Test
    void cuentaInexistente_404() throws Exception {
        when(registrar.agregarACuenta(anyLong(), any(), any()))
                .thenThrow(new RecursoNoEncontradoException("CUENTA_NO_ENCONTRADA", "No existe"));

        enviar(URL, mozo(), CUERPO)
           .andExpect(status().isNotFound())
           .andExpect(jsonPath("$.code").value("CUENTA_NO_ENCONTRADA"));
    }

    @Test
    void cuentaPagada_409() throws Exception {
        when(registrar.agregarACuenta(anyLong(), any(), any()))
                .thenThrow(new ConflictoNegocioException("CUENTA_PAGADA", "Pagada"));

        enviar(URL, mozo(), CUERPO)
           .andExpect(status().isConflict())
           .andExpect(jsonPath("$.code").value("CUENTA_PAGADA"));
    }

    @Test
    void cuentaModificadaEnParalelo_409ConflictoConcurrente() throws Exception {
        when(registrar.agregarACuenta(anyLong(), any(), any()))
                .thenThrow(new ObjectOptimisticLockingFailureException("CuentaEntity", 20L));

        enviar(URL, mozo(), CUERPO)
           .andExpect(status().isConflict())
           .andExpect(jsonPath("$.code").value("CONFLICTO_CONCURRENTE"));
    }

    @Test
    void cuentaParaLlevar_422_rn18() throws Exception {
        when(registrar.agregarACuenta(anyLong(), any(), any()))
                .thenThrow(new ReglaNegocioException("CUENTA_NO_ES_DE_MESA", "Solo mesa"));

        enviar(URL, mozo(), CUERPO)
           .andExpect(status().isUnprocessableEntity())
           .andExpect(jsonPath("$.code").value("CUENTA_NO_ES_DE_MESA"));
    }

    // ---- HU-13 -----------------------------------------------------------------------------

    private static final String URL_TAPER = "/api/v1/cuentas/20/taper";

    private static PedidoRegistrado taper() {
        Cuenta cuenta = Cuenta.reconstituir(20L, TipoCuenta.MESA, new NumeroMesa(5), null, EstadoCuenta.ABIERTA,
                Dinero.de("32.00"), AHORA, 3L);
        Pedido pedido = Pedido.reconstituir(52L, 20L, 2L, EstadoPedido.ENTREGADO, AHORA, null, AHORA, List.of(
                DetallePedido.reconstituir(111L, 9L, null, "Taper", 2, Dinero.de("1.00"), false, true)));
        return new PedidoRegistrado(cuenta, pedido);
    }

    @Test
    void taper_comoMozo_201_hu13() throws Exception {
        when(registrar.agregarTaper(20L, 2L, 2)).thenReturn(taper());

        enviar(URL_TAPER, mozo(), "{\"cantidad\":2}")
           .andExpect(status().isCreated())
           .andExpect(jsonPath("$.totalCuenta").value(32.00))
           .andExpect(jsonPath("$.pedido.estado").value("ENTREGADO"))
           .andExpect(jsonPath("$.pedido.subtotal").value(2.00));
    }

    @Test
    void taper_cantidadAusenteOFueraDeRango_400() throws Exception {
        for (String cuerpo : new String[] {"{}", "{\"cantidad\":0}", "{\"cantidad\":100}"}) {
            enviar(URL_TAPER, mozo(), cuerpo)
               .andExpect(status().isBadRequest())
               .andExpect(jsonPath("$.fields[?(@.campo == 'cantidad')]").exists());
        }
        verifyNoInteractions(registrar);
    }

    @Test
    void taper_sinToken401_cocina403() throws Exception {
        enviar(URL_TAPER, null, "{\"cantidad\":1}").andExpect(status().isUnauthorized());
        enviar(URL_TAPER, cocina(), "{\"cantidad\":1}").andExpect(status().isForbidden());
        verifyNoInteractions(registrar);
    }

    @Test
    void taper_errores404_409_422() throws Exception {
        when(registrar.agregarTaper(anyLong(), any(), org.mockito.ArgumentMatchers.anyInt()))
                .thenThrow(new RecursoNoEncontradoException("CUENTA_NO_ENCONTRADA", "No"))
                .thenThrow(new ConflictoNegocioException("CUENTA_PAGADA", "Pagada"))
                .thenThrow(new ReglaNegocioException("TAPER_SOLO_EN_MESA", "Solo mesa"));

        enviar(URL_TAPER, mozo(), "{\"cantidad\":1}").andExpect(status().isNotFound());
        enviar(URL_TAPER, mozo(), "{\"cantidad\":1}").andExpect(status().isConflict());
        enviar(URL_TAPER, mozo(), "{\"cantidad\":1}")
           .andExpect(status().isUnprocessableEntity())
           .andExpect(jsonPath("$.code").value("TAPER_SOLO_EN_MESA"));
    }
}
