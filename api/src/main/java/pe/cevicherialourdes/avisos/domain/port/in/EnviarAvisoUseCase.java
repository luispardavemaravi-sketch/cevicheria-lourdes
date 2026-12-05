package pe.cevicherialourdes.avisos.domain.port.in;

import pe.cevicherialourdes.avisos.domain.model.AvisoInsumo;
import pe.cevicherialourdes.avisos.domain.model.Prioridad;

/**
 * HU-28. 422 INSUMO_NO_ENCONTRADO (el id viene en el cuerpo), 422 INSUMO_INACTIVO,
 * 409 AVISO_YA_PENDIENTE (RN-15).
 */
public interface EnviarAvisoUseCase {

    AvisoInsumo enviar(Long insumoId, Long creadoPor, Prioridad prioridad);
}
