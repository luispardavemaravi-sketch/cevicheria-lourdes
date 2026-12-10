package pe.cevicherialourdes.caja.domain.port.in;

import pe.cevicherialourdes.caja.domain.model.Caja;
import pe.cevicherialourdes.caja.domain.model.VentasPorMetodo;
import pe.cevicherialourdes.shared.domain.model.Dinero;

public interface ConsultarCajaActualUseCase {

    /**
     * B-03: detalle de la caja abierta del dia operativo de Lima (RN-14), con sus ventas acumuladas y efectivo
     * esperado.
     *
     * @throws pe.cevicherialourdes.shared.domain.exception.RecursoNoEncontradoException 404 CAJA_NO_ABIERTA si no
     *         se ha abierto hoy o ya se cerro
     */
    CajaActual actual();

    record CajaActual(Caja caja, VentasPorMetodo ventas, Dinero efectivoEsperado) {
    }
}
