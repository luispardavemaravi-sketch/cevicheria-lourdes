package pe.cevicherialourdes.avisos.domain.port.in;

import pe.cevicherialourdes.avisos.domain.model.AvisoInsumo;
import pe.cevicherialourdes.avisos.domain.model.EstadoAviso;

/**
 * HU-29. 404 AVISO_NO_ENCONTRADO; 409 AVISO_TRANSICION_INVALIDA; 409 CONFLICTO_CONCURRENTE si otro lo cambio a la
 * vez.
 */
public interface AtenderAvisoUseCase {

    AvisoInsumo avanzar(Long avisoId, EstadoAviso destino);
}
