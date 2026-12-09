package pe.cevicherialourdes.pedidos.infrastructure.adapter.in.web;

import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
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
import pe.cevicherialourdes.pedidos.domain.port.in.ConsultarCuentaUseCase;
import pe.cevicherialourdes.pedidos.domain.port.in.ConsultarCuentaUseCase.CuentaDetalle;
import pe.cevicherialourdes.shared.domain.exception.RecursoNoEncontradoException;
import pe.cevicherialourdes.shared.domain.model.Dinero;
import pe.cevicherialourdes.support.ConfigWebPrueba;

/** B-01. Un GET de lectura: no hay 409 ni 422 que probar (no cambia nada). */
@WebMvcTest(controllers = ConsultaCuentaController.class)
@Import({ConfigWebPrueba.class, PedidoWebMapperImpl.class})
class ConsultaCuentaControllerTest {

    private static final String URL = "/api/v1/cuentas/20";
    private static final Instant ABIERTA_EN = Instant.parse("2026-12-08T15:00:00Z");

    @Autowired MockMvc mvc;
    @MockitoBean ConsultarCuentaUseCase consultar;

    private static CuentaDetalle detalleDeMesa() {
        Cuenta cuenta = Cuenta.reconstituir(20L, TipoCuenta.MESA, new NumeroMesa(5), null, EstadoCuenta.ABIERTA,
                Dinero.de("53.00"), ABIERTA_EN, 0L);
        DetallePedido ceviche = DetallePedido.reconstituir(100L, 1L, null, "Ceviche de pescado", 2,
                Dinero.de("25.00"), true, false, "bien picante", List.of(new AcompanamientoQuitado(7L, "Camote")));
        DetallePedido chicha = DetallePedido.reconstituir(101L, 3L, 31L, "Chicha morada Vaso", 1,
                Dinero.de("3.00"), false, false);
        Pedido pedido = Pedido.reconstituir(90L, 20L, 2L, EstadoPedido.PENDIENTE, ABIERTA_EN, null, null,
                List.of(ceviche, chicha));
        return new CuentaDetalle(cuenta, List.of(pedido));
    }

    @Test
    void comoMozo_200_conPedidosItemsYTotalDelBackend() throws Exception {
        when(consultar.detalle(20L)).thenReturn(detalleDeMesa());

        mvc.perform(get(URL).with(mozo()))
           .andExpect(status().isOk())
           .andExpect(jsonPath("$.id").value(20))
           .andExpect(jsonPath("$.tipo").value("MESA"))
           .andExpect(jsonPath("$.mesa").value(5))
           .andExpect(jsonPath("$.cliente").doesNotExist())
           .andExpect(jsonPath("$.estado").value("ABIERTA"))
           .andExpect(jsonPath("$.total").value(53.00))
           .andExpect(jsonPath("$.abiertaEn").value("2026-12-08T15:00:00Z"))
           .andExpect(jsonPath("$.pagadaEn").doesNotExist())
           .andExpect(jsonPath("$.pedidos.length()").value(1))
           .andExpect(jsonPath("$.pedidos[0].id").value(90))
           .andExpect(jsonPath("$.pedidos[0].estado").value("PENDIENTE"))
           .andExpect(jsonPath("$.pedidos[0].subtotal").value(53.00))
           .andExpect(jsonPath("$.pedidos[0].items[0].descripcion").value("Ceviche de pescado"))
           .andExpect(jsonPath("$.pedidos[0].items[0].importe").value(50.00))
           .andExpect(jsonPath("$.pedidos[0].items[0].nota").value("bien picante"))
           .andExpect(jsonPath("$.pedidos[0].items[0].sinAcompanamientos[0].nombre").value("Camote"))
           .andExpect(jsonPath("$.pedidos[0].items[1].presentacionId").value(31))
           .andExpect(jsonPath("$.pedidos[0].items[1].nota").doesNotExist());
    }

    @Test
    void paraLlevar_200_conClienteYSinMesa() throws Exception {
        Cuenta cuenta = Cuenta.reconstituir(21L, TipoCuenta.PARA_LLEVAR, null, "Rosa", EstadoCuenta.PAGADA,
                Dinero.de("26.00"), ABIERTA_EN, ABIERTA_EN.plusSeconds(60), 1L);
        when(consultar.detalle(21L)).thenReturn(new CuentaDetalle(cuenta, List.of()));

        mvc.perform(get("/api/v1/cuentas/21").with(mozo()))
           .andExpect(status().isOk())
           .andExpect(jsonPath("$.tipo").value("PARA_LLEVAR"))
           .andExpect(jsonPath("$.cliente").value("Rosa"))
           .andExpect(jsonPath("$.mesa").doesNotExist())
           .andExpect(jsonPath("$.estado").value("PAGADA"))
           .andExpect(jsonPath("$.pagadaEn").value("2026-12-08T15:01:00Z"));
    }

    @Test
    void comoAdmin_200_heredaMozo_rn16() throws Exception {
        when(consultar.detalle(20L)).thenReturn(detalleDeMesa());

        mvc.perform(get(URL).with(admin())).andExpect(status().isOk());
    }

    @Test
    void idNoNumerico_400() throws Exception {
        mvc.perform(get("/api/v1/cuentas/abc").with(mozo()))
           .andExpect(status().isBadRequest())
           .andExpect(jsonPath("$.code").value("PARAMETRO_INVALIDO"));
        verifyNoInteractions(consultar);
    }

    @Test
    void sinToken_401() throws Exception {
        mvc.perform(get(URL)).andExpect(status().isUnauthorized());
        verifyNoInteractions(consultar);
    }

    @Test
    void comoCocina_403() throws Exception {
        mvc.perform(get(URL).with(cocina()))
           .andExpect(status().isForbidden())
           .andExpect(jsonPath("$.code").value("ACCESO_DENEGADO"));
        verifyNoInteractions(consultar);
    }

    @Test
    void cuentaInexistente_404() throws Exception {
        when(consultar.detalle(20L)).thenThrow(
                new RecursoNoEncontradoException("CUENTA_NO_ENCONTRADA", "No existe la cuenta 20"));

        mvc.perform(get(URL).with(mozo()))
           .andExpect(status().isNotFound())
           .andExpect(jsonPath("$.code").value("CUENTA_NO_ENCONTRADA"));
    }
}
