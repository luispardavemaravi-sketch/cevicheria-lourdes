package pe.cevicherialourdes.pedidos.domain.port.in;

import java.time.Instant;

import pe.cevicherialourdes.pedidos.domain.model.TipoCuenta;
import pe.cevicherialourdes.shared.domain.model.Dinero;

/**
 * HU-19, lado de la cuenta. Lo usa el contexto {@code caja} para cobrar: primero consulta el total y la version,
 * despues la marca PAGADA con esa version (regla 11). Las dos llamadas corren en la transaccion del cobro.
 */
public interface LiquidarCuentaUseCase {

    /**
     * @throws pe.cevicherialourdes.shared.domain.exception.RecursoNoEncontradoException 404 CUENTA_NO_ENCONTRADA
     * @throws pe.cevicherialourdes.shared.domain.exception.ConflictoNegocioException   409 CUENTA_PAGADA (RN-09)
     */
    CuentaPorCobrar porCobrar(Long cuentaId);

    /**
     * La marca PAGADA. En MESA libera la mesa ({@code /topic/mesas}); en PARA_LLEVAR sus pedidos entran a la
     * cola de cocina ({@code /topic/cocina}, RN-03). Ambos avisos salen despues del commit.
     *
     * @param version la de {@link #porCobrar}; si la cuenta cambio desde entonces -> 409 CONFLICTO_CONCURRENTE
     */
    void marcarPagada(Long cuentaId, Long version, Instant ahora);

    /** Cuentas aun por cobrar, de cualquier tipo y dia (HU-21: con alguna no se cierra la caja). */
    long contarAbiertas();

    /** @param mesa null en PARA_LLEVAR; @param cliente null en MESA */
    record CuentaPorCobrar(Long id, TipoCuenta tipo, Integer mesa, String cliente, Dinero total, Long version) {
    }
}
