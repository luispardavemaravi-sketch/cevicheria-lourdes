package pe.cevicherialourdes.pedidos.domain.port.in;

import java.util.List;

import pe.cevicherialourdes.pedidos.domain.model.Cuenta;
import pe.cevicherialourdes.pedidos.domain.model.Pedido;

/** HU-07: pedido de mesa (abre la cuenta si la mesa esta libre). HU-08: pedido para llevar. */
public interface RegistrarPedidoUseCase {

    /** @param presentacionId obligatorio en bebidas (HU-04); null en el resto */
    record LineaSolicitada(Long productoId, Long presentacionId, int cantidad) {
    }

    record PedidoRegistrado(Cuenta cuenta, Pedido pedido) {
    }

    /** @param creadoPor id del usuario autenticado (sub del JWT) */
    PedidoRegistrado enMesa(int mesa, Long creadoPor, List<LineaSolicitada> lineas);

    /** Abre una cuenta PARA_LLEVAR pendiente de pago; el pedido no va a cocina hasta pagarse (RN-03). */
    PedidoRegistrado paraLlevar(String cliente, Long creadoPor, List<LineaSolicitada> lineas);
}
