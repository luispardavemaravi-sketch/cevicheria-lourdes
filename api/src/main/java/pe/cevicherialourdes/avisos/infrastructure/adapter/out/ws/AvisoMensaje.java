package pe.cevicherialourdes.avisos.infrastructure.adapter.out.ws;

import java.time.Instant;

import pe.cevicherialourdes.avisos.domain.model.AvisoInsumo;

/** Lo que recibe la pantalla de cocina en {@code /topic/avisos}. */
public record AvisoMensaje(Long id, Long insumoId, String insumo, String prioridad, String estado, Instant creadoEn,
                           Instant preparandoEn, Instant listoEn) {

    static AvisoMensaje de(AvisoInsumo a) {
        return new AvisoMensaje(a.getId(), a.getInsumoId(), a.getInsumoNombre(), a.getPrioridad().name(),
                a.getEstado().name(), a.getCreadoEn(), a.getPreparandoEn(), a.getListoEn());
    }
}
