package pe.cevicherialourdes.gastos.domain.port.in;

import pe.cevicherialourdes.gastos.domain.model.CategoriaGasto;
import pe.cevicherialourdes.gastos.domain.model.Gasto;
import pe.cevicherialourdes.shared.domain.model.Dinero;

/** HU-22: gasto diario (fecha = hoy en Lima). HU-23: gasto fijo (mes = el de hoy en Lima). */
public interface RegistrarGastoUseCase {

    /** @param registradoPor usuario del JWT */
    Gasto registrar(CategoriaGasto categoria, Dinero monto, String nota, Long registradoPor);
}
