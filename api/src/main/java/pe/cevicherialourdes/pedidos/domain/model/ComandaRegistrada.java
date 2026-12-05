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

    /** HU-09: {@code nota} null si no hay; {@code sin} = nombres de acompanamientos quitados. */
    public record Item(Long detalleId, String descripcion, int cantidad, String nota, List<String> sin) {

        public Item {
            sin = sin == null ? List.of() : List.copyOf(sin);
        }
    }

    /**
     * RN-03 (HU-19): el pedido para llevar entra a la cola al pagarse; su llegada a cocina es {@code pagadaEn}
     * (la misma hora que usa la cola de HU-14).
     */
    public static ComandaRegistrada alPagarse(Cuenta cuenta, Pedido pedido) {
        ComandaRegistrada base = de(cuenta, pedido);
        return new ComandaRegistrada(base.pedidoId(), base.cuentaId(), base.mesa(), base.cliente(),
                java.util.Objects.requireNonNull(cuenta.getPagadaEn(), "pagadaEn"), base.items());
    }

    public static ComandaRegistrada de(Cuenta cuenta, Pedido pedido) {
        List<Item> items = pedido.detallesDeCocina().stream()
                .map(d -> new Item(d.getId(), d.getDescripcion(), d.getCantidad(), d.getNota(),
                        d.getSinAcompanamientos().stream().map(AcompanamientoQuitado::nombre).toList()))
                .toList();
        return new ComandaRegistrada(pedido.getId(), cuenta.getId(),
                cuenta.getMesa() == null ? null : cuenta.getMesa().valor(), cuenta.getClienteNombre(),
                pedido.getCreadoEn(), items);
    }
}
