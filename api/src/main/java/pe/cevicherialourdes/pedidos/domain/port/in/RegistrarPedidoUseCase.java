package pe.cevicherialourdes.pedidos.domain.port.in;

import java.util.List;

import pe.cevicherialourdes.pedidos.domain.model.Cuenta;
import pe.cevicherialourdes.pedidos.domain.model.Pedido;

/**
 * HU-07: pedido de mesa (abre la cuenta si la mesa esta libre). HU-08: pedido para llevar.
 * HU-10: pedido nuevo en una cuenta de mesa abierta.
 */
public interface RegistrarPedidoUseCase {

    /**
     * HU-13: agrega {@code cantidad} tapers (precio de la carta, RN-05) a una cuenta de MESA abierta, como un pedido
     * aparte que nace ENTREGADO (no va a cocina, RN-06/RN-17).
     *
     * @throws pe.cevicherialourdes.shared.domain.exception.ReglaNegocioException 422 TAPER_SOLO_EN_MESA,
     *         TAPER_NO_DISPONIBLE, CANTIDAD_INVALIDA
     */
    PedidoRegistrado agregarTaper(Long cuentaId, Long creadoPor, int cantidad);

    /**
     * @param presentacionId     obligatorio en bebidas (HU-04); null en el resto
     * @param nota               HU-09: opcional, maximo 80 ("bien picante")
     * @param sinAcompanamientos HU-09: ids de acompanamientos del plato que se quitan (RN-01: mismo precio)
     */
    record LineaSolicitada(Long productoId, Long presentacionId, int cantidad, String nota,
                           List<Long> sinAcompanamientos) {

        public LineaSolicitada {
            sinAcompanamientos = sinAcompanamientos == null ? List.of() : List.copyOf(sinAcompanamientos);
        }

        public LineaSolicitada(Long productoId, Long presentacionId, int cantidad) {
            this(productoId, presentacionId, cantidad, null, List.of());
        }
    }

    record PedidoRegistrado(Cuenta cuenta, Pedido pedido) {
    }

    /** @param creadoPor id del usuario autenticado (sub del JWT) */
    PedidoRegistrado enMesa(int mesa, Long creadoPor, List<LineaSolicitada> lineas);

    /** Abre una cuenta PARA_LLEVAR pendiente de pago; el pedido no va a cocina hasta pagarse (RN-03). */
    PedidoRegistrado paraLlevar(String cliente, Long creadoPor, List<LineaSolicitada> lineas);

    /**
     * 404 CUENTA_NO_ENCONTRADA; 422 CUENTA_NO_ES_DE_MESA (RN-18); 409 CUENTA_PAGADA (RN-09);
     * 409 CONFLICTO_CONCURRENTE si la cuenta cambio mientras tanto (regla 11).
     */
    PedidoRegistrado agregarACuenta(Long cuentaId, Long creadoPor, List<LineaSolicitada> lineas);
}
