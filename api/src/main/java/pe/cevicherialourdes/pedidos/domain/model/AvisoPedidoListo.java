package pe.cevicherialourdes.pedidos.domain.model;

import java.time.Instant;
import java.util.Objects;

/**
 * Evento (HU-16) para los mozos en {@code /topic/pedidos-listos}.
 * <ul>
 *   <li>PEDIDO_LISTO: cocina lo marco listo; hay que llevarlo.</li>
 *   <li>PEDIDO_LISTO_DESHECHO: cocina deshizo el listo dentro de los 10 s (HU-15); el aviso anterior era falso.</li>
 *   <li>PEDIDO_ENTREGADO: un mozo ya lo llevo; las demas pantallas quitan el aviso.</li>
 *   <li>PEDIDO_ANULADO: ADMIN anulo el ultimo item de un pedido LISTO (HU-12) o la cuenta de un pedido
 *       LISTO (HU-31); ya no hay nada que llevar.</li>
 * </ul>
 *
 * @param mesa    null si es para llevar
 * @param cliente null si es de mesa
 */
public record AvisoPedidoListo(Tipo tipo, Long pedidoId, Long cuentaId, Integer mesa, String cliente, Instant en) {

    public enum Tipo {
        PEDIDO_LISTO,
        PEDIDO_LISTO_DESHECHO,
        PEDIDO_ENTREGADO,
        PEDIDO_ANULADO
    }

    public AvisoPedidoListo {
        Objects.requireNonNull(tipo, "tipo");
        Objects.requireNonNull(pedidoId, "pedidoId");
        Objects.requireNonNull(cuentaId, "cuentaId");
        Objects.requireNonNull(en, "en");
    }

    public static AvisoPedidoListo de(Tipo tipo, Pedido pedido, Cuenta cuenta, Instant en) {
        return new AvisoPedidoListo(tipo, pedido.getId(), cuenta.getId(),
                cuenta.getMesa() == null ? null : cuenta.getMesa().valor(), cuenta.getClienteNombre(), en);
    }
}
