package pe.cevicherialourdes.pedidos.domain.port.in;

import pe.cevicherialourdes.pedidos.domain.model.Cuenta;
import pe.cevicherialourdes.pedidos.domain.model.Pedido;

/**
 * HU-12 (RN-10): solo ADMIN anula un item, con motivo; anulacion logica y auditada (quien, cuando, por que).
 * Errores: 404 PEDIDO_NO_ENCONTRADO, ITEM_NO_ENCONTRADO; 409 CUENTA_PAGADA (RN-09), CUENTA_ANULADA, ITEM_YA_ANULADO,
 * PEDIDO_ANULADO, CONFLICTO_CONCURRENTE (p. ej. cocina lo marco LISTO a la vez); 422 MOTIVO_REQUERIDO, MOTIVO_INVALIDO.
 */
public interface AnularItemUseCase {

    /** @param anuladoPor usuario autenticado (del JWT, nunca del cuerpo) */
    ItemAnulado anular(Long pedidoId, Long itemId, String motivo, Long anuladoPor);

    /** El pedido y la cuenta tal como quedaron, y lo que se anulo. */
    record ItemAnulado(Pedido pedido, Cuenta cuenta, Pedido.ItemAnulado item) {
    }
}
