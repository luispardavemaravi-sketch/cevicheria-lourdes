package pe.cevicherialourdes.caja.domain.port.out;

import java.time.Instant;

import pe.cevicherialourdes.caja.domain.model.CuentaPorCobrar;
import pe.cevicherialourdes.caja.domain.model.CuentasSinCobrar;

/** Las cuentas viven en el contexto {@code pedidos}; caja solo consulta el total y las marca pagadas. */
public interface CuentasPorCobrar {

    /** 404 CUENTA_NO_ENCONTRADA; 409 CUENTA_PAGADA (RN-09). */
    CuentaPorCobrar buscar(Long cuentaId);

    /**
     * La marca PAGADA si sigue en la version leida (si no, 409 CONFLICTO_CONCURRENTE). Libera la mesa o manda el
     * pedido para llevar a cocina; los avisos salen despues del commit.
     */
    void marcarPagada(CuentaPorCobrar cuenta, Instant ahora);

    /**
     * Cuentas ABIERTAS (mesa o para llevar) de cualquier dia: con alguna no se cierra la caja (RN-11). Las mas
     * antiguas primero, hasta {@link CuentasSinCobrar#LIMITE}, y cuantas hay en total.
     */
    CuentasSinCobrar sinCobrar();
}
