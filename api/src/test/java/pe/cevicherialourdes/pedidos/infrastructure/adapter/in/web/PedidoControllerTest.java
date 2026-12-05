package pe.cevicherialourdes.pedidos.infrastructure.adapter.in.web;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;
import static pe.cevicherialourdes.support.ComoUsuario.admin;
import static pe.cevicherialourdes.support.ComoUsuario.cocina;
import static pe.cevicherialourdes.support.ComoUsuario.conRol;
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

import pe.cevicherialourdes.pedidos.domain.model.AcompanamientoQuitado;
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
import pe.cevicherialourdes.shared.domain.exception.ReglaNegocioException;
import pe.cevicherialourdes.shared.domain.model.Dinero;
import pe.cevicherialourdes.support.ConfigWebPrueba;

@WebMvcTest(controllers = PedidoController.class)
@Import({ConfigWebPrueba.class, PedidoWebMapperImpl.class})
class PedidoControllerTest {

    private static final String URL = "/api/v1/pedidos/mesa";
    private static final String CUERPO = """
            {"mesa":5,"items":[{"productoId":1,"cantidad":2},{"productoId":7,"presentacionId":3,"cantidad":1}]}
            """;
    private static final Instant AHORA = Instant.parse("2026-12-06T15:30:00Z");

    @Autowired MockMvc mvc;
    @MockitoBean RegistrarPedidoUseCase registrar;

    private static PedidoRegistrado registrado() {
        Cuenta cuenta = Cuenta.reconstituir(20L, TipoCuenta.MESA, new NumeroMesa(5), null, EstadoCuenta.ABIERTA,
                Dinero.de("36.00"), AHORA, 1L);
        Pedido pedido = Pedido.reconstituir(50L, 20L, 2L, EstadoPedido.PENDIENTE, AHORA, null, null, List.of(
                DetallePedido.reconstituir(101L, 1L, null, "Ceviche de pescado", 2, Dinero.de("15.00"), true, false),
                DetallePedido.reconstituir(102L, 7L, 3L, "Inca Kola 1 L", 1, Dinero.de("6.00"), false, false)));
        return new PedidoRegistrado(cuenta, pedido);
    }

    private org.springframework.test.web.servlet.ResultActions enviar(
            org.springframework.test.web.servlet.request.RequestPostProcessor usuario, String cuerpo) throws Exception {
        var peticion = post(URL).contentType(MediaType.APPLICATION_JSON).content(cuerpo);
        return mvc.perform(usuario == null ? peticion : peticion.with(usuario));
    }

    @Test
    void comoMozo_201ConCuentaTotalYPrecioCongelado() throws Exception {
        when(registrar.enMesa(eq(5), eq(2L), any())).thenReturn(registrado());

        enviar(mozo(), CUERPO)
           .andExpect(status().isCreated())
           .andExpect(jsonPath("$.cuentaId").value(20))
           .andExpect(jsonPath("$.tipoCuenta").value("MESA"))
           .andExpect(jsonPath("$.mesa").value(5))
           .andExpect(jsonPath("$.totalCuenta").value(36.00))
           .andExpect(jsonPath("$.pedido.id").value(50))
           .andExpect(jsonPath("$.pedido.estado").value("PENDIENTE"))
           .andExpect(jsonPath("$.pedido.subtotal").value(36.00))
           .andExpect(jsonPath("$.pedido.items[0].id").value(101))
           .andExpect(jsonPath("$.pedido.items[0].precioUnitario").value(15.00))
           .andExpect(jsonPath("$.pedido.items[0].importe").value(30.00))
           .andExpect(jsonPath("$.pedido.items[1].descripcion").value("Inca Kola 1 L"));

        verify(registrar).enMesa(5, 2L, List.of(new LineaSolicitada(1L, null, 2), new LineaSolicitada(7L, 3L, 1)));
    }

    @Test
    void elCreadorSaleDelJwtNoDelCuerpo() throws Exception {
        when(registrar.enMesa(anyInt(), any(), any())).thenReturn(registrado());

        enviar(conRol(77L, "MOZO"), CUERPO).andExpect(status().isCreated());

        verify(registrar).enMesa(eq(5), eq(77L), any());
    }

    @Test
    void comoAdmin_tambienPuede_rn16() throws Exception {
        when(registrar.enMesa(anyInt(), any(), any())).thenReturn(registrado());

        enviar(admin(), CUERPO).andExpect(status().isCreated());
    }

    @Test
    void sinToken_401() throws Exception {
        enviar(null, CUERPO).andExpect(status().isUnauthorized());
        verifyNoInteractions(registrar);
    }

    @Test
    void comoCocina_403() throws Exception {
        enviar(cocina(), CUERPO)
           .andExpect(status().isForbidden())
           .andExpect(jsonPath("$.code").value("ACCESO_DENEGADO"));
        verifyNoInteractions(registrar);
    }

    @Test
    void validacion_400_mesaFueraDeRango_itemsVacios() throws Exception {
        enviar(mozo(), "{\"mesa\":15,\"items\":[]}")
           .andExpect(status().isBadRequest())
           .andExpect(jsonPath("$.code").value("VALIDACION_FALLIDA"))
           .andExpect(jsonPath("$.fields[?(@.campo == 'mesa')]").exists())
           .andExpect(jsonPath("$.fields[?(@.campo == 'items')]").exists());
        verifyNoInteractions(registrar);
    }

    @Test
    void validacion_400_itemSinProductoNiCantidad() throws Exception {
        enviar(mozo(), "{\"mesa\":5,\"items\":[{\"cantidad\":0}]}")
           .andExpect(status().isBadRequest())
           .andExpect(jsonPath("$.fields[?(@.campo == 'items[0].productoId')]").exists())
           .andExpect(jsonPath("$.fields[?(@.campo == 'items[0].cantidad')]").exists());
    }

    // ---- HU-08: para llevar ----------------------------------------------------------------

    private static final String URL_LLEVAR = "/api/v1/pedidos/para-llevar";
    private static final String CUERPO_LLEVAR = """
            {"cliente":"Rosa","items":[{"productoId":1,"cantidad":2}]}
            """;

    private org.springframework.test.web.servlet.ResultActions llevar(
            org.springframework.test.web.servlet.request.RequestPostProcessor usuario, String cuerpo) throws Exception {
        var peticion = post(URL_LLEVAR).contentType(MediaType.APPLICATION_JSON).content(cuerpo);
        return mvc.perform(usuario == null ? peticion : peticion.with(usuario));
    }

    private static PedidoRegistrado paraLlevar() {
        Cuenta cuenta = Cuenta.reconstituir(30L, TipoCuenta.PARA_LLEVAR, null, "Rosa", EstadoCuenta.ABIERTA,
                Dinero.de("30.00"), AHORA, 1L);
        Pedido pedido = Pedido.reconstituir(60L, 30L, 2L, EstadoPedido.PENDIENTE, AHORA, null, null, List.of(
                DetallePedido.reconstituir(201L, 1L, null, "Ceviche de pescado", 2, Dinero.de("15.00"), true, false)));
        return new PedidoRegistrado(cuenta, pedido);
    }

    @Test
    void paraLlevar_comoMozo_201PendienteDePago_sinMesa() throws Exception {
        when(registrar.paraLlevar(eq("Rosa"), eq(2L), any())).thenReturn(paraLlevar());

        llevar(mozo(), CUERPO_LLEVAR)
           .andExpect(status().isCreated())
           .andExpect(jsonPath("$.cuentaId").value(30))
           .andExpect(jsonPath("$.tipoCuenta").value("PARA_LLEVAR"))
           .andExpect(jsonPath("$.cliente").value("Rosa"))
           .andExpect(jsonPath("$.estadoCuenta").value("ABIERTA"))
           .andExpect(jsonPath("$.mesa").doesNotExist())
           .andExpect(jsonPath("$.totalCuenta").value(30.00))
           .andExpect(jsonPath("$.pedido.estado").value("PENDIENTE"));

        verify(registrar).paraLlevar("Rosa", 2L, List.of(new LineaSolicitada(1L, null, 2)));
    }

    @Test
    void paraLlevar_sinToken_401() throws Exception {
        llevar(null, CUERPO_LLEVAR).andExpect(status().isUnauthorized());
        verifyNoInteractions(registrar);
    }

    @Test
    void paraLlevar_comoCocina_403() throws Exception {
        llevar(cocina(), CUERPO_LLEVAR).andExpect(status().isForbidden());
        verifyNoInteractions(registrar);
    }

    @Test
    void paraLlevar_sinNombreONombreLargo_400() throws Exception {
        String items = ",\"items\":[{\"productoId\":1,\"cantidad\":1}]}";
        llevar(mozo(), "{\"cliente\":\" \"" + items)
           .andExpect(status().isBadRequest())
           .andExpect(jsonPath("$.fields[?(@.campo == 'cliente')]").exists());
        llevar(mozo(), "{\"cliente\":\"" + "x".repeat(31) + "\"" + items)
           .andExpect(status().isBadRequest())
           .andExpect(jsonPath("$.fields[?(@.campo == 'cliente')]").exists());
        verifyNoInteractions(registrar);
    }

    @Test
    void paraLlevar_conTaper_422() throws Exception {
        when(registrar.paraLlevar(any(), any(), any()))
                .thenThrow(new ReglaNegocioException("TAPER_SOLO_EN_MESA", "Solo en mesa"));

        llevar(mozo(), CUERPO_LLEVAR)
           .andExpect(status().isUnprocessableEntity())
           .andExpect(jsonPath("$.code").value("TAPER_SOLO_EN_MESA"));
    }

    // ---- HU-09: nota y acompanamientos quitados -------------------------------------------

    @Test
    void notaYSinAcompanamientos_viajanAlCasoDeUso_yVuelvenEnLaRespuesta_hu09() throws Exception {
        Cuenta cuenta = Cuenta.reconstituir(20L, TipoCuenta.MESA, new NumeroMesa(5), null, EstadoCuenta.ABIERTA,
                Dinero.de("15.00"), AHORA, 1L);
        Pedido pedido = Pedido.reconstituir(50L, 20L, 2L, EstadoPedido.PENDIENTE, AHORA, null, null, List.of(
                DetallePedido.reconstituir(101L, 1L, null, "Ceviche de pescado", 1, Dinero.de("15.00"), true, false,
                        "bien picante", List.of(new AcompanamientoQuitado(2L, "Cebolla")))));
        when(registrar.enMesa(anyInt(), any(), any())).thenReturn(new PedidoRegistrado(cuenta, pedido));

        enviar(mozo(), """
                {"mesa":5,"items":[{"productoId":1,"cantidad":1,"nota":"bien picante","sinAcompanamientos":[2]}]}
                """)
           .andExpect(status().isCreated())
           .andExpect(jsonPath("$.pedido.items[0].nota").value("bien picante"))
           .andExpect(jsonPath("$.pedido.items[0].sinAcompanamientos[0].id").value(2))
           .andExpect(jsonPath("$.pedido.items[0].sinAcompanamientos[0].nombre").value("Cebolla"))
           .andExpect(jsonPath("$.pedido.items[0].precioUnitario").value(15.00));

        verify(registrar).enMesa(5, 2L, List.of(new LineaSolicitada(1L, null, 1, "bien picante", List.of(2L))));
    }

    @Test
    void notaDeMasDe80_400() throws Exception {
        enviar(mozo(), "{\"mesa\":5,\"items\":[{\"productoId\":1,\"cantidad\":1,\"nota\":\""
                + "x".repeat(81) + "\"}]}")
           .andExpect(status().isBadRequest())
           .andExpect(jsonPath("$.fields[?(@.campo == 'items[0].nota')]").exists());
        verifyNoInteractions(registrar);
    }

    @Test
    void acompanamientoNulo_400() throws Exception {
        enviar(mozo(), "{\"mesa\":5,\"items\":[{\"productoId\":1,\"cantidad\":1,\"sinAcompanamientos\":[null]}]}")
           .andExpect(status().isBadRequest());
        verifyNoInteractions(registrar);
    }

    @Test
    void acompanamientoQueNoEsDelPlato_422() throws Exception {
        when(registrar.enMesa(anyInt(), any(), any()))
                .thenThrow(new ReglaNegocioException("ACOMPANAMIENTO_NO_PERTENECE", "No es del plato"));

        enviar(mozo(), CUERPO)
           .andExpect(status().isUnprocessableEntity())
           .andExpect(jsonPath("$.code").value("ACOMPANAMIENTO_NO_PERTENECE"));
    }

    @Test
    void productoInexistenteEnElCuerpo_422_no404() throws Exception {
        when(registrar.enMesa(anyInt(), any(), any()))
                .thenThrow(new ReglaNegocioException("PRODUCTO_NO_ENCONTRADO", "No existe en la carta"));

        enviar(mozo(), CUERPO)
           .andExpect(status().isUnprocessableEntity())
           .andExpect(jsonPath("$.code").value("PRODUCTO_NO_ENCONTRADO"));
    }

    @Test
    void mesaOcupada_409() throws Exception {
        when(registrar.enMesa(anyInt(), any(), any()))
                .thenThrow(new ConflictoNegocioException("MESA_OCUPADA", "Ocupada"));

        enviar(mozo(), CUERPO)
           .andExpect(status().isConflict())
           .andExpect(jsonPath("$.code").value("MESA_OCUPADA"));
    }

    @Test
    void bebidaSinPresentacion_422() throws Exception {
        when(registrar.enMesa(anyInt(), any(), any()))
                .thenThrow(new ReglaNegocioException("PRESENTACION_REQUERIDA", "Elige presentacion"));

        enviar(mozo(), CUERPO)
           .andExpect(status().isUnprocessableEntity())
           .andExpect(jsonPath("$.code").value("PRESENTACION_REQUERIDA"));
    }
}
