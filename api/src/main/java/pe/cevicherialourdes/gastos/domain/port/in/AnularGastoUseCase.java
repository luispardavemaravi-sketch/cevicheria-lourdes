package pe.cevicherialourdes.gastos.domain.port.in;

import pe.cevicherialourdes.gastos.domain.model.Gasto;

/** HU-33: anulacion logica y auditada de un gasto del mes operativo actual. */
public interface AnularGastoUseCase {

    Gasto anular(Long gastoId, String motivo, Long anuladoPor);
}
