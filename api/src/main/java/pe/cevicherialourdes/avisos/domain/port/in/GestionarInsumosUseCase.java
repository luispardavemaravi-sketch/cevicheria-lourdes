package pe.cevicherialourdes.avisos.domain.port.in;

import java.util.List;

import pe.cevicherialourdes.avisos.domain.model.Insumo;
import pe.cevicherialourdes.avisos.domain.model.InsumoSolicitado;
import pe.cevicherialourdes.shared.domain.model.Pagina;
import pe.cevicherialourdes.shared.domain.model.Paginacion;

/** HU-30. */
public interface GestionarInsumosUseCase {

    /** Ordenados por {@code orden}. Sin {@code incluirInactivos}, solo los activos. */
    Pagina<Insumo> listar(boolean incluirInactivos, Paginacion paginacion);

    /** Reemplaza la lista completa (ver {@code ListaDeInsumos}); devuelve la lista guardada en orden. */
    List<Insumo> reemplazar(List<InsumoSolicitado> solicitados);
}
