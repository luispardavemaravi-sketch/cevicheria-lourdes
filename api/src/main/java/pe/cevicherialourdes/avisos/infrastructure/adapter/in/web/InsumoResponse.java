package pe.cevicherialourdes.avisos.infrastructure.adapter.in.web;

import pe.cevicherialourdes.avisos.domain.model.Insumo;

public record InsumoResponse(Long id, String nombre, int orden, boolean activo) {

    static InsumoResponse de(Insumo i) {
        return new InsumoResponse(i.getId(), i.getNombre(), i.getOrden(), i.isActivo());
    }
}
