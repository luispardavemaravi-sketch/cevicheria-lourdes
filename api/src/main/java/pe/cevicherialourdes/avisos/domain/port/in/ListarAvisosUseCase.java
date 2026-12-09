package pe.cevicherialourdes.avisos.domain.port.in;

import pe.cevicherialourdes.avisos.domain.model.AvisoInsumo;
import pe.cevicherialourdes.shared.domain.model.Pagina;
import pe.cevicherialourdes.shared.domain.model.Paginacion;

/**
 * B-04: listado paginado de avisos de insumo (del mas reciente al mas antiguo). Con {@code soloActivos = true}
 * devuelve solo PENDIENTE y PREPARANDO (excluye LISTO), para pintar la cuadricula de insumos en Mozo, Caja y Cocina.
 */
public interface ListarAvisosUseCase {

    Pagina<AvisoInsumo> listar(boolean soloActivos, Paginacion paginacion);
}
