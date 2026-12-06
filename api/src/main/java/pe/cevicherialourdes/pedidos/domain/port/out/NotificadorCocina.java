package pe.cevicherialourdes.pedidos.domain.port.out;

import pe.cevicherialourdes.pedidos.domain.model.ComandaRegistrada;
import pe.cevicherialourdes.pedidos.domain.model.PedidoAnulado;

/** La implementacion entrega la comanda a la pantalla de cocina solo despues del commit (regla 10). */
public interface NotificadorCocina {

    void comandaRegistrada(ComandaRegistrada comanda);

    /** HU-31: retirar de la pantalla un pedido de la cola cuya cuenta se anulo (despues del commit). */
    void pedidoAnulado(PedidoAnulado pedido);
}
