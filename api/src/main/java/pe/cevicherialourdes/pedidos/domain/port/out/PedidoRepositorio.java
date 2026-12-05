package pe.cevicherialourdes.pedidos.domain.port.out;

import java.util.List;
import java.util.Optional;

import pe.cevicherialourdes.pedidos.domain.model.Pedido;

public interface PedidoRepositorio {

    /** Devuelve el pedido con los ids asignados (pedido y detalles), en el mismo orden. */
    Pedido guardar(Pedido pedido);

    /** Con sus lineas no anuladas y la version actual. */
    Optional<Pedido> buscarPorId(Long id);

    /**
     * HU-15: guarda estado, listoEn y entregadoEn. Si la version en la base ya no es la del pedido (otro lo
     * cambio desde que se leyo) falla con el error de concurrencia del adaptador (409 CONFLICTO_CONCURRENTE).
     *
     * @return el pedido con la version nueva
     */
    Pedido actualizarEstado(Pedido pedido);

    /** HU-19 (RN-03): los pedidos PENDIENTE de la cuenta, en orden de creacion. */
    List<Pedido> pendientesDeCuenta(Long cuentaId);
}
