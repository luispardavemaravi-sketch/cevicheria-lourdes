package pe.cevicherialourdes.avisos.domain.port.in;

import pe.cevicherialourdes.avisos.domain.model.AvisoInsumo;
import pe.cevicherialourdes.avisos.domain.model.Prioridad;

/**
 * HU-28. 422 INSUMO_NO_ENCONTRADO (el id viene en el cuerpo), 422 INSUMO_INACTIVO,
 * 409 AVISO_YA_PENDIENTE (RN-15 con igual o menor prioridad), 409 CONFLICTO_CONCURRENTE.
 */
public interface EnviarAvisoUseCase {

    AvisoEnviado enviar(Long insumoId, Long creadoPor, Prioridad prioridad);

    /** @param escalado true si no se creo un aviso sino que se subio la prioridad del existente (RN-19) */
    record AvisoEnviado(AvisoInsumo aviso, boolean escalado) {
    }
}
