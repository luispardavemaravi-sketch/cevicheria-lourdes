package pe.cevicherialourdes.pedidos.domain.model;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.Instant;
import java.util.List;

import org.junit.jupiter.api.Test;

import pe.cevicherialourdes.shared.domain.exception.ConflictoNegocioException;
import pe.cevicherialourdes.shared.domain.exception.RecursoNoEncontradoException;
import pe.cevicherialourdes.shared.domain.exception.ReglaNegocioException;
import pe.cevicherialourdes.shared.domain.model.Dinero;

/** HU-12 (RN-10). */
class AnulacionItemTest {

    private static final Instant CREADO = Instant.parse("2026-12-06T15:00:00Z");
    private static final Instant AHORA = Instant.parse("2026-12-06T15:05:00Z");

    private static DetallePedido ceviche(long id) {
        return DetallePedido.reconstituir(id, 1L, null, "Ceviche de pescado", 2, Dinero.de("25.00"), true, false);
    }

    private static DetallePedido incaKola(long id) {
        return DetallePedido.reconstituir(id, 2L, 5L, "Inca Kola Personal", 1, Dinero.de("3.50"), false, false);
    }

    private static Pedido pedido(EstadoPedido estado, DetallePedido... lineas) {
        return Pedido.reconstituir(50L, 20L, 2L, estado, CREADO, estado == EstadoPedido.LISTO ? CREADO : null,
                estado == EstadoPedido.ENTREGADO ? CREADO : null, List.of(lineas), 3L);
    }

    @Test
    void pendienteConOtroPlato_sigueEnLaCola_yDevuelveImporteYAuditoria() {
        Pedido p = pedido(EstadoPedido.PENDIENTE, ceviche(101L), ceviche(102L));

        Pedido.ItemAnulado r = p.anularItem(101L, "  El cliente   cambio de plato ", 1L, AHORA);

        assertThat(r).isEqualTo(new Pedido.ItemAnulado(50L, 101L, Dinero.de("50.00"), "El cliente cambio de plato",
                1L, AHORA, false, true));
        assertThat(p.getEstado()).isEqualTo(EstadoPedido.PENDIENTE);
        assertThat(p.getDetalles()).extracting(DetallePedido::getId).containsExactly(102L);
        assertThat(p.tieneItem(101L)).isFalse();
        assertThat(p.subtotal()).isEqualTo(Dinero.de("50.00"));
    }

    @Test
    void pendienteSinItemsDeCocina_saleDeLaCola_yQuedaEntregado_rn17() {
        Pedido p = pedido(EstadoPedido.PENDIENTE, ceviche(101L), incaKola(102L));

        Pedido.ItemAnulado r = p.anularItem(101L, "No hay pescado", 1L, AHORA);

        assertThat(r.salioDeCocina()).isTrue();
        assertThat(r.quitadoDeComanda()).as("excluyentes: se publica PEDIDO_ANULADO, no ITEM_ANULADO").isFalse();
        assertThat(p.getEstado()).isEqualTo(EstadoPedido.ENTREGADO);
        assertThat(p.getEntregadoEn()).isEqualTo(AHORA);
        assertThat(p.getListoEn()).isNull();
    }

    @Test
    void pendienteSinNingunItem_quedaAnulado() {
        Pedido p = pedido(EstadoPedido.PENDIENTE, ceviche(101L));

        Pedido.ItemAnulado r = p.anularItem(101L, "Se arrepintio", 1L, AHORA);

        assertThat(r.salioDeCocina()).isTrue();
        assertThat(p.getEstado()).isEqualTo(EstadoPedido.ANULADO);
        assertThat(p.getDetalles()).isEmpty();
    }

    @Test
    void listo_conservaSuEstado_loPreparadoNoSeRevierte() {
        Pedido p = pedido(EstadoPedido.LISTO, ceviche(101L), incaKola(102L));

        Pedido.ItemAnulado r = p.anularItem(101L, "Llego frio", 1L, AHORA);

        assertThat(r.salioDeCocina()).as("ya no estaba en la cola").isFalse();
        assertThat(r.quitadoDeComanda()).isFalse();
        assertThat(p.getEstado()).isEqualTo(EstadoPedido.LISTO);
    }

    @Test
    void entregadoSinItems_quedaAnulado_peroNoSaleDeCocina() {
        Pedido p = pedido(EstadoPedido.ENTREGADO, incaKola(102L));

        Pedido.ItemAnulado r = p.anularItem(102L, "Se equivoco de bebida", 1L, AHORA);

        assertThat(r.salioDeCocina()).isFalse();
        assertThat(p.getEstado()).isEqualTo(EstadoPedido.ANULADO);
    }

    @Test
    void pendienteQueSigueEnLaCola_alAnularUnaBebida_noTocaLaComanda() {
        Pedido p = pedido(EstadoPedido.PENDIENTE, ceviche(101L), incaKola(102L));

        Pedido.ItemAnulado r = p.anularItem(102L, "Ya no la quiere", 1L, AHORA);

        assertThat(r.salioDeCocina()).isFalse();
        assertThat(r.quitadoDeComanda()).as("RN-06: la bebida nunca estuvo en la comanda").isFalse();
        assertThat(p.getEstado()).isEqualTo(EstadoPedido.PENDIENTE);
    }

    @Test
    void itemQueNoEsDelPedido_404() {
        Pedido p = pedido(EstadoPedido.PENDIENTE, ceviche(101L));

        assertThatThrownBy(() -> p.anularItem(999L, "x", 1L, AHORA))
                .isInstanceOf(RecursoNoEncontradoException.class)
                .extracting("codigo").isEqualTo("ITEM_NO_ENCONTRADO");
        assertThat(p.getDetalles()).hasSize(1);
    }

    @Test
    void motivoVacioOLargo_422() {
        Pedido p = pedido(EstadoPedido.PENDIENTE, ceviche(101L));

        assertThatThrownBy(() -> p.anularItem(101L, "   ", 1L, AHORA))
                .isInstanceOf(ReglaNegocioException.class).extracting("codigo").isEqualTo("MOTIVO_REQUERIDO");
        assertThatThrownBy(() -> p.anularItem(101L, null, 1L, AHORA))
                .isInstanceOf(ReglaNegocioException.class).extracting("codigo").isEqualTo("MOTIVO_REQUERIDO");
        assertThatThrownBy(() -> p.anularItem(101L, "x".repeat(Pedido.MOTIVO_ANULACION_MAX + 1), 1L, AHORA))
                .isInstanceOf(ReglaNegocioException.class).extracting("codigo").isEqualTo("MOTIVO_INVALIDO");
        assertThat(p.getEstado()).isEqualTo(EstadoPedido.PENDIENTE);
    }

    @Test
    void pedidoAnulado_409() {
        Pedido p = pedido(EstadoPedido.ANULADO, ceviche(101L));

        assertThatThrownBy(() -> p.anularItem(101L, "x", 1L, AHORA))
                .isInstanceOf(ConflictoNegocioException.class).extracting("codigo").isEqualTo("PEDIDO_ANULADO");
    }

    @Test
    void cuenta_quitarConsumo_descuentaDelTotal() {
        Cuenta c = Cuenta.reconstituir(20L, TipoCuenta.MESA, new NumeroMesa(5), null, EstadoCuenta.ABIERTA,
                Dinero.de("53.50"), CREADO, 3L);

        c.quitarConsumo(Dinero.de("50.00"));

        assertThat(c.getTotal()).isEqualTo(Dinero.de("3.50"));
    }

    @Test
    void cuentaPagada_esInmutable_rn09() {
        Cuenta c = Cuenta.reconstituir(20L, TipoCuenta.MESA, new NumeroMesa(5), null, EstadoCuenta.PAGADA,
                Dinero.de("53.50"), CREADO, AHORA, 3L);

        assertThatThrownBy(c::exigirModificable)
                .isInstanceOf(ConflictoNegocioException.class).extracting("codigo").isEqualTo("CUENTA_PAGADA");
        assertThatThrownBy(() -> c.quitarConsumo(Dinero.de("1.00")))
                .isInstanceOf(ConflictoNegocioException.class).extracting("codigo").isEqualTo("CUENTA_PAGADA");
        assertThat(c.getTotal()).isEqualTo(Dinero.de("53.50"));
    }

    @Test
    void cuenta_totalNuncaNegativo() {
        Cuenta c = Cuenta.reconstituir(20L, TipoCuenta.MESA, new NumeroMesa(5), null, EstadoCuenta.ABIERTA,
                Dinero.de("3.50"), CREADO, 3L);

        assertThatThrownBy(() -> c.quitarConsumo(Dinero.de("5.00"))).isInstanceOf(IllegalStateException.class);
    }
}
