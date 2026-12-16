package pe.cevicherialourdes.pedidos.infrastructure.adapter.out.ws;

import java.time.Instant;

import pe.cevicherialourdes.pedidos.domain.model.MesaDeCuentaCambiada;

record MesaCambiadaMensaje(String tipo, Long cuentaId, int mesaOrigen, int mesaDestino, Instant en) {

    static MesaCambiadaMensaje de(MesaDeCuentaCambiada c) {
        return new MesaCambiadaMensaje("MESA_CAMBIADA", c.cuentaId(), c.mesaOrigen(), c.mesaDestino(), c.en());
    }
}
