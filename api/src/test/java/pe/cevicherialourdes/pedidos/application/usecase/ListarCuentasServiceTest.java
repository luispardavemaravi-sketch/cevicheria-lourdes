package pe.cevicherialourdes.pedidos.application.usecase;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import java.time.Instant;
import java.util.List;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import pe.cevicherialourdes.pedidos.domain.model.Cuenta;
import pe.cevicherialourdes.pedidos.domain.model.EstadoCuenta;
import pe.cevicherialourdes.pedidos.domain.model.FiltroCuentas;
import pe.cevicherialourdes.pedidos.domain.model.NumeroMesa;
import pe.cevicherialourdes.pedidos.domain.model.PedidoListoDeCuenta;
import pe.cevicherialourdes.pedidos.domain.model.TipoCuenta;
import pe.cevicherialourdes.pedidos.domain.port.out.CuentaRepositorio;
import pe.cevicherialourdes.pedidos.domain.port.out.PedidoRepositorio;
import pe.cevicherialourdes.shared.domain.model.Dinero;
import pe.cevicherialourdes.shared.domain.model.Pagina;
import pe.cevicherialourdes.shared.domain.model.Paginacion;

@ExtendWith(MockitoExtension.class)
class ListarCuentasServiceTest {

    private static final Instant ABIERTA_EN = Instant.parse("2026-12-08T15:00:00Z");

    @Mock CuentaRepositorio cuentas;
    @Mock PedidoRepositorio pedidos;
    @InjectMocks ListarCuentasService servicio;

    @Test
    void agrupaLosPedidosListosEnUnaSolaConsulta_conservandoElOrden() {
        Cuenta mesa = Cuenta.reconstituir(10L, TipoCuenta.MESA, new NumeroMesa(3), null, EstadoCuenta.ABIERTA,
                Dinero.de("50.00"), ABIERTA_EN, 0L);
        Cuenta llevar = Cuenta.reconstituir(11L, TipoCuenta.PARA_LLEVAR, null, "Rosa", EstadoCuenta.PAGADA,
                Dinero.de("25.00"), ABIERTA_EN.plusSeconds(60), ABIERTA_EN.plusSeconds(90), 1L);
        FiltroCuentas filtro = new FiltroCuentas(null, null, false);
        Paginacion paginacion = new Paginacion(0, 50);
        when(cuentas.buscar(filtro, paginacion)).thenReturn(new Pagina<>(List.of(mesa, llevar), 0, 50, 2));
        PedidoListoDeCuenta primero = new PedidoListoDeCuenta(10L, 100L, ABIERTA_EN.plusSeconds(120));
        PedidoListoDeCuenta segundo = new PedidoListoDeCuenta(10L, 101L, ABIERTA_EN.plusSeconds(180));
        when(pedidos.listosDeCuentas(List.of(10L, 11L))).thenReturn(List.of(primero, segundo));

        var pagina = servicio.listar(filtro, paginacion);

        assertThat(pagina.totalElementos()).isEqualTo(2);
        assertThat(pagina.contenido()).hasSize(2);
        assertThat(pagina.contenido().get(0).cuenta()).isSameAs(mesa);
        assertThat(pagina.contenido().get(0).listos()).containsExactly(primero, segundo);
        assertThat(pagina.contenido().get(1).cuenta()).isSameAs(llevar);
        assertThat(pagina.contenido().get(1).listos()).isEmpty();
        verify(pedidos).listosDeCuentas(List.of(10L, 11L));
    }

    @Test
    void paginaVacia_noConsultaPedidos() {
        FiltroCuentas filtro = new FiltroCuentas(EstadoCuenta.ABIERTA, TipoCuenta.PARA_LLEVAR, false);
        Paginacion paginacion = new Paginacion(0, 20);
        when(cuentas.buscar(filtro, paginacion)).thenReturn(new Pagina<>(List.of(), 0, 20, 0));

        var pagina = servicio.listar(filtro, paginacion);

        assertThat(pagina.contenido()).isEmpty();
        assertThat(pagina.totalElementos()).isZero();
        verifyNoInteractions(pedidos);
    }

    @Test
    void cuentaAnulada_noConsultaNiDevuelvePedidosListos_rn20() {
        Cuenta abierta = Cuenta.reconstituir(10L, TipoCuenta.MESA, new NumeroMesa(4), null, EstadoCuenta.ABIERTA,
                Dinero.de("25.00"), ABIERTA_EN, 0L);
        Cuenta anulada = Cuenta.reconstituir(12L, TipoCuenta.MESA, new NumeroMesa(5), null, EstadoCuenta.ANULADA,
                Dinero.de("25.00"), ABIERTA_EN.plusSeconds(30), null,
                new Cuenta.Anulacion(1L, ABIERTA_EN.plusSeconds(90), "cliente se fue"), 1L);
        FiltroCuentas filtro = new FiltroCuentas(null, null, false);
        Paginacion paginacion = new Paginacion(0, 50);
        when(cuentas.buscar(filtro, paginacion)).thenReturn(new Pagina<>(List.of(abierta, anulada), 0, 50, 2));
        PedidoListoDeCuenta listo = new PedidoListoDeCuenta(10L, 100L, ABIERTA_EN.plusSeconds(120));
        when(pedidos.listosDeCuentas(List.of(10L))).thenReturn(List.of(listo));

        var pagina = servicio.listar(filtro, paginacion);

        assertThat(pagina.contenido().get(0).listos()).containsExactly(listo);
        assertThat(pagina.contenido().get(1).listos()).isEmpty();
        verify(pedidos).listosDeCuentas(List.of(10L));
    }

    @Test
    void soloCuentasAnuladasEnLaPagina_noConsultaPedidos() {
        Cuenta anulada = Cuenta.reconstituir(12L, TipoCuenta.PARA_LLEVAR, null, "Luis", EstadoCuenta.ANULADA,
                Dinero.de("25.00"), ABIERTA_EN, null, new Cuenta.Anulacion(1L, ABIERTA_EN.plusSeconds(60), "cancelo"),
                1L);
        FiltroCuentas filtro = new FiltroCuentas(EstadoCuenta.ANULADA, null, false);
        Paginacion paginacion = new Paginacion(0, 50);
        when(cuentas.buscar(filtro, paginacion)).thenReturn(new Pagina<>(List.of(anulada), 0, 50, 1));

        var pagina = servicio.listar(filtro, paginacion);

        assertThat(pagina.contenido()).hasSize(1);
        assertThat(pagina.contenido().get(0).listos()).isEmpty();
        verifyNoInteractions(pedidos);
    }

    @Test
    void pedidoListoDeCuenta_exigeCamposNoNulos() {
        assertThatThrownBy(() -> new PedidoListoDeCuenta(null, 1L, ABIERTA_EN))
                .isInstanceOf(NullPointerException.class);
        assertThatThrownBy(() -> new PedidoListoDeCuenta(1L, null, ABIERTA_EN))
                .isInstanceOf(NullPointerException.class);
        assertThatThrownBy(() -> new PedidoListoDeCuenta(1L, 1L, null))
                .isInstanceOf(NullPointerException.class);
    }
}
