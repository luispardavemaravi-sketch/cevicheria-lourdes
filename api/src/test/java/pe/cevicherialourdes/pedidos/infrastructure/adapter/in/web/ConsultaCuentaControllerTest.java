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
import pe.cevicherialourdes.pedidos.domain.model.FiltroCuentas;
import pe.cevicherialourdes.pedidos.domain.model.NumeroMesa;
import pe.cevicherialourdes.pedidos.domain.model.Pedido;
import pe.cevicherialourdes.pedidos.domain.model.PedidoListoDeCuenta;
import pe.cevicherialourdes.pedidos.domain.model.TipoCuenta;
import pe.cevicherialourdes.pedidos.domain.port.in.ConsultarCuentaUseCase;
import pe.cevicherialourdes.pedidos.domain.port.in.ConsultarCuentaUseCase.CuentaDetalle;
import pe.cevicherialourdes.pedidos.domain.port.in.ListarCuentasUseCase;
import pe.cevicherialourdes.pedidos.domain.port.in.ListarCuentasUseCase.CuentaResumen;
import pe.cevicherialourdes.shared.domain.exception.RecursoNoEncontradoException;
import pe.cevicherialourdes.shared.domain.model.Dinero;
import pe.cevicherialourdes.shared.domain.model.Pagina;
import pe.cevicherialourdes.shared.domain.model.Paginacion;
import pe.cevicherialourdes.support.ConfigWebPrueba;

/** B-01 y B-02. Endpoints GET de lectura: no hay 409 ni 422 que probar (no cambian nada). */
@WebMvcTest(controllers = ConsultaCuentaController.class)
@Import({ConfigWebPrueba.class, PedidoWebMapperImpl.class})
class ConsultaCuentaControllerTest {

    private static final String URL_LISTA = "/api/v1/cuentas";
    private static final String URL = "/api/v1/cuentas/20";
    private static final Instant ABIERTA_EN = Instant.parse("2026-12-08T15:00:00Z");

    @Autowired MockMvc mvc;
    @MockitoBean ConsultarCuentaUseCase consultar;
    @MockitoBean ListarCuentasUseCase listar;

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

    @Test
    void listar_comoMozo_200_sinFiltros_paginacionPorDefecto() throws Exception {
        Cuenta mesa = Cuenta.reconstituir(20L, TipoCuenta.MESA, new NumeroMesa(5), null, EstadoCuenta.ABIERTA,
                Dinero.de("53.00"), ABIERTA_EN, 0L);
        Cuenta llevar = Cuenta.reconstituir(21L, TipoCuenta.PARA_LLEVAR, null, "Rosa", EstadoCuenta.PAGADA,
                Dinero.de("25.00"), ABIERTA_EN.plusSeconds(60), ABIERTA_EN.plusSeconds(90), 1L);
        var resumenMesa = new CuentaResumen(mesa, List.of(new PedidoListoDeCuenta(20L, 90L, ABIERTA_EN.plusSeconds(30))));
        var resumenLlevar = new CuentaResumen(llevar, List.of());
        when(listar.listar(new FiltroCuentas(null, null, false), new Paginacion(0, 50)))
                .thenReturn(new Pagina<>(List.of(resumenMesa, resumenLlevar), 0, 50, 2));

        mvc.perform(get(URL_LISTA).with(mozo()))
           .andExpect(status().isOk())
           .andExpect(jsonPath("$.pagina").value(0))
           .andExpect(jsonPath("$.tamano").value(50))
           .andExpect(jsonPath("$.totalElementos").value(2))
           .andExpect(jsonPath("$.totalPaginas").value(1))
           .andExpect(jsonPath("$.contenido.length()").value(2))
           .andExpect(jsonPath("$.contenido[0].id").value(20))
           .andExpect(jsonPath("$.contenido[0].tipo").value("MESA"))
           .andExpect(jsonPath("$.contenido[0].mesa").value(5))
           .andExpect(jsonPath("$.contenido[0].cliente").doesNotExist())
           .andExpect(jsonPath("$.contenido[0].estado").value("ABIERTA"))
           .andExpect(jsonPath("$.contenido[0].total").value(53.00))
           .andExpect(jsonPath("$.contenido[0].abiertaEn").value("2026-12-08T15:00:00Z"))
           .andExpect(jsonPath("$.contenido[0].pagadaEn").doesNotExist())
           .andExpect(jsonPath("$.contenido[0].pedidosListos[0].id").value(90))
           .andExpect(jsonPath("$.contenido[0].pedidosListos[0].listoEn").value("2026-12-08T15:00:30Z"))
           .andExpect(jsonPath("$.contenido[1].tipo").value("PARA_LLEVAR"))
           .andExpect(jsonPath("$.contenido[1].cliente").value("Rosa"))
           .andExpect(jsonPath("$.contenido[1].mesa").doesNotExist())
           .andExpect(jsonPath("$.contenido[1].pagadaEn").value("2026-12-08T15:01:30Z"))
           .andExpect(jsonPath("$.contenido[1].pedidosListos").isEmpty());
    }

    @Test
    void listar_conFiltrosYPaginacion_200() throws Exception {
        when(listar.listar(new FiltroCuentas(EstadoCuenta.ABIERTA, TipoCuenta.PARA_LLEVAR, true),
                new Paginacion(1, 20))).thenReturn(new Pagina<>(List.of(), 1, 20, 0));

        mvc.perform(get(URL_LISTA)
                        .param("estado", "ABIERTA")
                        .param("tipo", "PARA_LLEVAR")
                        .param("conPedidoListo", "true")
                        .param("page", "1")
                        .param("size", "20")
                        .with(admin()))
           .andExpect(status().isOk())
           .andExpect(jsonPath("$.pagina").value(1))
           .andExpect(jsonPath("$.tamano").value(20))
           .andExpect(jsonPath("$.contenido").isEmpty());
    }

    @Test
    void listar_estadoInvalido_400() throws Exception {
        mvc.perform(get(URL_LISTA).param("estado", "CUALQUIERA").with(mozo()))
           .andExpect(status().isBadRequest())
           .andExpect(jsonPath("$.code").value("PARAMETRO_INVALIDO"));
        verifyNoInteractions(listar);
    }

    @Test
    void listar_tipoInvalido_400() throws Exception {
        mvc.perform(get(URL_LISTA).param("tipo", "DELIVERY").with(mozo()))
           .andExpect(status().isBadRequest())
           .andExpect(jsonPath("$.code").value("PARAMETRO_INVALIDO"));
        verifyNoInteractions(listar);
    }

    @Test
    void listar_conPedidoListoInvalido_400() throws Exception {
        mvc.perform(get(URL_LISTA).param("conPedidoListo", "si").with(mozo()))
           .andExpect(status().isBadRequest())
           .andExpect(jsonPath("$.code").value("PARAMETRO_INVALIDO"));
        verifyNoInteractions(listar);
    }

    @Test
    void listar_sinToken_401() throws Exception {
        mvc.perform(get(URL_LISTA)).andExpect(status().isUnauthorized());
        verifyNoInteractions(listar);
    }

    @Test
    void listar_comoCocina_403() throws Exception {
        mvc.perform(get(URL_LISTA).with(cocina()))
           .andExpect(status().isForbidden())
           .andExpect(jsonPath("$.code").value("ACCESO_DENEGADO"));
        verifyNoInteractions(listar);
    }
}
