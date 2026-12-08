package pe.cevicherialourdes.pedidos.domain.port.in;

import pe.cevicherialourdes.pedidos.domain.model.Pedido;

/**
 * HU-15: cocina marca un pedido LISTO y puede deshacerlo en 10 s. HU-16: el mozo lo marca ENTREGADO.
 * Los mozos se enteran por /topic/pedidos-listos y el estado de la mesa por /topic/mesas, despues del commit.
 * Errores: 404 PEDIDO_NO_ENCONTRADO; 409 PEDIDO_NO_PENDIENTE, PEDIDO_NO_LISTO, DESHACER_EXPIRADO,
 * PARA_LLEVAR_SIN_PAGAR (RN-03) y CONFLICTO_CONCURRENTE (otro lo cambio a la vez).
 */
public interface CambiarEstadoPedidoUseCase {

    Pedido marcarListo(Long pedidoId);

    Pedido deshacerListo(Long pedidoId);

    /** HU-16 (MOZO): solo desde LISTO; 409 PEDIDO_NO_LISTO si no. */
    Pedido marcarEntregado(Long pedidoId);
}
