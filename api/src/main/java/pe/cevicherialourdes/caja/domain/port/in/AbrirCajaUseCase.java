package pe.cevicherialourdes.caja.domain.port.in;

import pe.cevicherialourdes.caja.domain.model.Caja;
import pe.cevicherialourdes.shared.domain.model.Dinero;

/**
 * HU-18. Una caja por dia operativo de Lima (RN-11, RN-14): 409 CAJA_YA_ABIERTA si ya se abrio hoy, 409
 * CAJA_YA_CERRADA si hoy ya se cerro (no se reabre). 422 MONTO_INICIAL_INVALIDO si es negativo.
 */
public interface AbrirCajaUseCase {

    /** @param abiertaPor usuario autenticado (JWT) */
    Caja abrir(Dinero montoInicial, Long abiertaPor);
}
