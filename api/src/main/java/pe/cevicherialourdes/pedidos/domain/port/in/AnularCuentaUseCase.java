package pe.cevicherialourdes.pedidos.domain.port.in;

import pe.cevicherialourdes.pedidos.domain.model.Cuenta;

/** HU-31 (RN-20): anular una cuenta ABIERTA con motivo. */
public interface AnularCuentaUseCase {

    /**
     * @param anuladaPor usuario autenticado (JWT)
     * @throws pe.cevicherialourdes.shared.domain.exception.RecursoNoEncontradoException 404 CUENTA_NO_ENCONTRADA
     * @throws pe.cevicherialourdes.shared.domain.exception.ConflictoNegocioException   409 CUENTA_PAGADA,
     *         CUENTA_ANULADA, CONFLICTO_CONCURRENTE
     * @throws pe.cevicherialourdes.shared.domain.exception.ReglaNegocioException       422 MOTIVO_REQUERIDO,
     *         MOTIVO_INVALIDO
     */
    CuentaAnulada anular(Long cuentaId, String motivo, Long anuladaPor);

    /** @param pedidosRetirados pedidos PENDIENTE que salieron de la cola de cocina (quedaron ANULADO) */
    record CuentaAnulada(Cuenta cuenta, int pedidosRetirados) {
    }
}
