package pe.cevicherialourdes.avisos.infrastructure.adapter.in.web;

import java.time.Instant;

import pe.cevicherialourdes.avisos.domain.model.AvisoInsumo;

/** Las fechas que aun no ocurren se omiten. */
public record AvisoResponse(Long id, Long insumoId, String insumo, String prioridad, String estado,
                            Instant creadoEn, Instant preparandoEn, Instant listoEn) {

    static AvisoResponse de(AvisoInsumo a) {
        return new AvisoResponse(a.getId(), a.getInsumoId(), a.getInsumoNombre(), a.getPrioridad().name(),
                a.getEstado().name(), a.getCreadoEn(), a.getPreparandoEn(), a.getListoEn());
    }
}
