package pe.cevicherialourdes.pedidos.domain.port.out;

import java.util.List;
import java.util.Optional;

import pe.cevicherialourdes.pedidos.domain.model.Pedido;
import pe.cevicherialourdes.pedidos.domain.model.PedidoListoDeCuenta;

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

    /**
     * HU-12: como {@link #buscarPorId}, pero la version del pedido subira al confirmar la transaccion aunque su fila
     * no cambie (bloqueo optimista forzado). Asi, anular un item choca con un cambio de estado simultaneo (p. ej.
     * MARCAR_LISTO): quien confirme segundo falla con 409 CONFLICTO_CONCURRENTE.
     */
    Optional<Pedido> buscarParaModificarItems(Long id);

    /** HU-12: true si el pedido tiene esa linea y ya esta anulada. */
    boolean itemAnulado(Long pedidoId, Long itemId);

    /**
     * HU-12: marca la linea como anulada (motivo, quien, cuando) y guarda el estado nuevo del pedido.
     *
     * @return el pedido con sus lineas vigentes
     */
    Pedido registrarAnulacion(Pedido pedido, Pedido.ItemAnulado item);

    /**
     * B-01: todos los pedidos de la cuenta (cualquier estado) en orden de creacion, cada uno con sus lineas no
     * anuladas. Consultas fijas, sin importar cuantos pedidos tenga la cuenta.
     */
    List<Pedido> deCuenta(Long cuentaId);

    /** B-02: los pedidos LISTO de esas cuentas, por listo_en. Una sola consulta. */
    List<PedidoListoDeCuenta> listosDeCuentas(List<Long> cuentaIds);

    /** HU-19 (RN-03): los pedidos PENDIENTE de la cuenta, en orden de creacion. */
    List<Pedido> pendientesDeCuenta(Long cuentaId);

    /** HU-31: ids de los pedidos LISTO de la cuenta (los mozos tienen el aviso de llevarlos), en orden de creacion. */
    List<Long> idsListosDeCuenta(Long cuentaId);
}
