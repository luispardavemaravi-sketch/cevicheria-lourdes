package pe.cevicherialourdes.pedidos.domain.model;

import java.time.Instant;
import java.util.List;

/**
 * Evento: un pedido entro a la cola de cocina. Solo lleva las lineas que se cocinan (RN-06).
 *
 * @param mesa    null en PARA_LLEVAR
 * @param cliente null en MESA
 */
public record ComandaRegistrada(Long pedidoId, Long cuentaId, Integer mesa, String cliente, Instant creadoEn,
                                List<Item> items) {

    public ComandaRegistrada {
        items = List.copyOf(items);
    }

    public record Item(Long detalleId, String descripcion, int cantidad) {
    }

    public static ComandaRegistrada de(Cuenta cuenta, Pedido pedido) {
        List<Item> items = pedido.detallesDeCocina().stream()
                .map(d -> new Item(d.getId(), d.getDescripcion(), d.getCantidad()))
                .toList();
        return new ComandaRegistrada(pedido.getId(), cuenta.getId(),
                cuenta.getMesa() == null ? null : cuenta.getMesa().valor(), cuenta.getClienteNombre(),
                pedido.getCreadoEn(), items);
    }
}
