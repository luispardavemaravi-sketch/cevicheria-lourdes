package pe.cevicherialourdes.caja.domain.port.in;

import pe.cevicherialourdes.caja.domain.model.CuentaPorCobrar;
import pe.cevicherialourdes.caja.domain.model.MetodoPago;
import pe.cevicherialourdes.caja.domain.model.Pago;
import pe.cevicherialourdes.shared.domain.model.Dinero;

/**
 * HU-19. 409 CAJA_NO_ABIERTA (RN-11), 404 CUENTA_NO_ENCONTRADA, 409 CUENTA_PAGADA (RN-09), 409
 * CONFLICTO_CONCURRENTE (otro cobro a la vez, regla 11), 422 EFECTIVO_INSUFICIENTE / RECIBIDO_REQUERIDO /
 * RECIBIDO_SOLO_EFECTIVO / NRO_OPERACION_SOLO_YAPE / NRO_OPERACION_INVALIDO.
 */
public interface CobrarCuentaUseCase {

    /**
     * @param recibido     solo EFECTIVO
     * @param nroOperacion solo YAPE, opcional
     * @param cobradoPor   usuario autenticado (JWT)
     */
    CobroRegistrado cobrar(Long cuentaId, MetodoPago metodo, Dinero recibido, String nroOperacion, Long cobradoPor);

    record CobroRegistrado(Pago pago, CuentaPorCobrar cuenta) {
    }
}
