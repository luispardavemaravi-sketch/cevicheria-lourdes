package pe.cevicherialourdes.pedidos.infrastructure.adapter.out.ws;

import java.time.Instant;
import java.util.List;

import pe.cevicherialourdes.pedidos.domain.model.ComandaRegistrada;

/** Contrato del mensaje en /topic/cocina (lo consume la pantalla del 2.o piso). */
public record ComandaMensaje(Long pedidoId, Long cuentaId, Integer mesa, String cliente, Instant creadoEn,
                      List<Item> items) {

    /** {@code nota} se omite si no hay; {@code sin}: ["Cebolla"] = "sin cebolla". */
    public record Item(Long detalleId, String descripcion, int cantidad, String nota, List<String> sin) {
    }

    static ComandaMensaje de(ComandaRegistrada c) {
        return new ComandaMensaje(c.pedidoId(), c.cuentaId(), c.mesa(), c.cliente(), c.creadoEn(),
                c.items().stream().map(i -> new Item(i.detalleId(), i.descripcion(), i.cantidad(), i.nota(), i.sin())).toList());
    }
}
