package pe.cevicherialourdes.pedidos.domain.port.out;

import pe.cevicherialourdes.pedidos.domain.model.ComandaRegistrada;
import pe.cevicherialourdes.pedidos.domain.model.ItemDeComandaAnulado;
import pe.cevicherialourdes.pedidos.domain.model.MesaDeCuentaCambiada;
import pe.cevicherialourdes.pedidos.domain.model.PedidoAnulado;

/** La implementacion entrega la comanda a la pantalla de cocina solo despues del commit (regla 10). */
public interface NotificadorCocina {

    void comandaRegistrada(ComandaRegistrada comanda);

    /** HU-31: retirar de la pantalla un pedido de la cola cuya cuenta se anulo (despues del commit). */
    void pedidoAnulado(PedidoAnulado pedido);

    /** HU-12: tachar de la comanda en pantalla un plato anulado de un pedido que sigue en la cola. */
    void itemAnulado(ItemDeComandaAnulado item);

    /** HU-34: actualizar en la pantalla de cocina la mesa de una cuenta con comandas pendientes. */
    void mesaCambiada(MesaDeCuentaCambiada cambio);
}
