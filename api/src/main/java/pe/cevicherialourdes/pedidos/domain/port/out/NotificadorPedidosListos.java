package pe.cevicherialourdes.pedidos.domain.port.out;

import pe.cevicherialourdes.pedidos.domain.model.AvisoPedidoListo;

/** /topic/pedidos-listos (MOZO, ADMIN). El adaptador publica despues del commit (regla 10). */
public interface NotificadorPedidosListos {

    void avisar(AvisoPedidoListo aviso);
}
