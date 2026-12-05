package pe.cevicherialourdes.pedidos.infrastructure.adapter.out.ws;

import java.time.Instant;

import pe.cevicherialourdes.pedidos.domain.model.MesaLiberada;

/** Mensaje en /topic/mesas. {@code tipo} distingue los eventos de mesa (HU-11 agregara mas). */
record MesaMensaje(String tipo, int mesa, Long cuentaId, Instant en) {

    static MesaMensaje de(MesaLiberada e) {
        return new MesaMensaje("MESA_LIBERADA", e.mesa(), e.cuentaId(), e.liberadaEn());
    }
}
