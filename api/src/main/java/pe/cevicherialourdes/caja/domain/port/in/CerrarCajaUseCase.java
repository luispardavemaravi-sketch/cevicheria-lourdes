package pe.cevicherialourdes.caja.domain.port.in;

import pe.cevicherialourdes.caja.domain.model.Caja;
import pe.cevicherialourdes.caja.domain.model.VentasPorMetodo;
import pe.cevicherialourdes.shared.domain.model.Dinero;

/** HU-21: arqueo y cierre de la caja. */
public interface CerrarCajaUseCase {

    /**
     * @param cerradaPor usuario autenticado (JWT)
     * @throws pe.cevicherialourdes.shared.domain.exception.RecursoNoEncontradoException 404 CAJA_NO_ENCONTRADA
     * @throws pe.cevicherialourdes.shared.domain.exception.ConflictoNegocioException   409 CAJA_YA_CERRADA,
     *                                                                                   CUENTAS_ABIERTAS
     * @throws pe.cevicherialourdes.shared.domain.exception.ReglaNegocioException       422 OBSERVACION_REQUERIDA...
     */
    CajaCerrada cerrar(Long cajaId, Dinero efectivoContado, String observacion, Long cerradaPor);

    record CajaCerrada(Caja caja, VentasPorMetodo ventas, Dinero efectivoEsperado) {
    }
}
