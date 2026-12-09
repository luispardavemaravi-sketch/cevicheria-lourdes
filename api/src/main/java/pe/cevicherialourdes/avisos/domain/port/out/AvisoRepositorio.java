package pe.cevicherialourdes.avisos.domain.port.out;

import java.util.Optional;

import pe.cevicherialourdes.avisos.domain.model.AvisoInsumo;
import pe.cevicherialourdes.avisos.domain.model.EstadoAviso;
import pe.cevicherialourdes.avisos.domain.model.Prioridad;
import pe.cevicherialourdes.shared.domain.model.Pagina;
import pe.cevicherialourdes.shared.domain.model.Paginacion;

public interface AvisoRepositorio {

    /** B-04: avisos ordenados del mas reciente al mas antiguo, con nombre de insumo (sin N+1). */
    Pagina<AvisoInsumo> buscar(boolean soloActivos, Paginacion paginacion);

    /** RN-15: el aviso PENDIENTE o PREPARANDO del insumo (hay como maximo uno), con el nombre del insumo. */
    Optional<AvisoInsumo> buscarNoListoDe(Long insumoId);

    /**
     * RN-19: guarda la nueva prioridad solo si el aviso sigue no LISTO y con {@code prioridadLeida}
     * (compare-and-set).
     *
     * @return false si otro lo cambio entre la lectura y esta escritura
     */
    boolean escalar(AvisoInsumo aviso, Prioridad prioridadLeida);

    /**
     * Si dos mozos avisan a la vez el mismo insumo, el indice {@code ux_aviso_pendiente} rechaza al segundo:
     * el adaptador lo traduce a 409 AVISO_YA_PENDIENTE.
     */
    AvisoInsumo guardar(AvisoInsumo aviso);

    /** Con el nombre del insumo. */
    Optional<AvisoInsumo> buscarPorId(Long id);

    /**
     * HU-29: guarda el nuevo estado solo si en la base sigue en {@code estadoLeido} (compare-and-set).
     *
     * @return false si otro lo cambio entre la lectura y esta escritura
     */
    boolean actualizarEstado(AvisoInsumo aviso, EstadoAviso estadoLeido);
}
