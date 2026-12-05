package pe.cevicherialourdes.avisos.domain.port.out;

import pe.cevicherialourdes.avisos.domain.model.AvisoInsumo;

public interface AvisoRepositorio {

    /** RN-15: hay un aviso PENDIENTE o PREPARANDO del insumo. */
    boolean existeNoListoDe(Long insumoId);

    /**
     * Si dos mozos avisan a la vez el mismo insumo, el indice {@code ux_aviso_pendiente} rechaza al segundo:
     * el adaptador lo traduce a 409 AVISO_YA_PENDIENTE.
     */
    AvisoInsumo guardar(AvisoInsumo aviso);
}
