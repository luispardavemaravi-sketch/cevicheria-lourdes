package pe.cevicherialourdes.pedidos.domain.port.out;

import pe.cevicherialourdes.pedidos.domain.model.Pedido;

public interface PedidoRepositorio {

    /** Devuelve el pedido con los ids asignados (pedido y detalles), en el mismo orden. */
    Pedido guardar(Pedido pedido);
}
