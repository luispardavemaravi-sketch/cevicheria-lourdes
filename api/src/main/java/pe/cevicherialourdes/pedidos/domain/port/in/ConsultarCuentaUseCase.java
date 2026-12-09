package pe.cevicherialourdes.pedidos.domain.port.in;

import java.util.List;

import pe.cevicherialourdes.pedidos.domain.model.Cuenta;
import pe.cevicherialourdes.pedidos.domain.model.Pedido;

/**
 * B-01: detalle de una cuenta (de cualquier tipo y estado) con sus pedidos e items vigentes, para ver la cuenta,
 * agregarle items o taper (F-09) y cobrarla (F-16). 404 CUENTA_NO_ENCONTRADA.
 */
public interface ConsultarCuentaUseCase {

    CuentaDetalle detalle(Long cuentaId);

    /** {@code pedidos} en orden de llegada, cada uno solo con sus lineas no anuladas (RN-10). */
    record CuentaDetalle(Cuenta cuenta, List<Pedido> pedidos) {
        public CuentaDetalle {
            pedidos = List.copyOf(pedidos);
        }
    }
}
