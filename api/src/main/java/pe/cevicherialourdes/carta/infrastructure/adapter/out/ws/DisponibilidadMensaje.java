package pe.cevicherialourdes.carta.infrastructure.adapter.out.ws;

import java.time.Instant;

import pe.cevicherialourdes.carta.domain.model.DisponibilidadCambiada;

/** Mensaje en /topic/cocina (HU-06): {@code tipo} PRODUCTO_AGOTADO o PRODUCTO_DISPONIBLE. */
record DisponibilidadMensaje(String tipo, Long productoId, String nombre, Instant en) {

    static DisponibilidadMensaje de(DisponibilidadCambiada e) {
        return new DisponibilidadMensaje(e.disponible() ? "PRODUCTO_DISPONIBLE" : "PRODUCTO_AGOTADO", e.productoId(),
                e.nombre(), e.en());
    }
}
