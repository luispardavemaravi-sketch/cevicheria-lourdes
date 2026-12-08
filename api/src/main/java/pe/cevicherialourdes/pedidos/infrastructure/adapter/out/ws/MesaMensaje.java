package pe.cevicherialourdes.pedidos.infrastructure.adapter.out.ws;

import pe.cevicherialourdes.pedidos.domain.model.MesaEstadoCambiado;

/** Unico mensaje en /topic/mesas (HU-16): el estado nuevo de la mesa (HU-11). */
record MesaMensaje(String tipo, int mesa, String estado) {

    static MesaMensaje de(MesaEstadoCambiado e) {
        return new MesaMensaje("MESA_ESTADO_CAMBIADO", e.mesa(), e.estado().name());
    }
}
