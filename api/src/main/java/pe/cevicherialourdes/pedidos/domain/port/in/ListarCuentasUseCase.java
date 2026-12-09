package pe.cevicherialourdes.pedidos.domain.port.in;

import java.util.List;

import pe.cevicherialourdes.pedidos.domain.model.Cuenta;
import pe.cevicherialourdes.pedidos.domain.model.FiltroCuentas;
import pe.cevicherialourdes.pedidos.domain.model.PedidoListoDeCuenta;
import pe.cevicherialourdes.shared.domain.model.Pagina;
import pe.cevicherialourdes.shared.domain.model.Paginacion;

/**
 * B-02: cuentas paginadas por antiguedad (abierta_en, id), con filtros opcionales. Sirve para los para llevar por
 * cobrar y, con {@code conPedidoListo}, para que el mozo resincronice los pedidos listos por llevar (F-11): un
 * para llevar ya pagado puede tener su pedido LISTO.
 */
public interface ListarCuentasUseCase {

    Pagina<CuentaResumen> listar(FiltroCuentas filtro, Paginacion paginacion);

    /** {@code listos}: sus pedidos LISTO por llevar, por orden de listo_en. */
    record CuentaResumen(Cuenta cuenta, List<PedidoListoDeCuenta> listos) {
        public CuentaResumen {
            listos = List.copyOf(listos);
        }
    }
}
