package pe.cevicherialourdes.pedidos.domain.model;

import java.time.Instant;
import java.util.Objects;

/** HU-34: aviso a cocina cuando una cuenta con comandas PENDIENTE cambia de mesa. */
public record MesaDeCuentaCambiada(Long cuentaId, int mesaOrigen, int mesaDestino, Instant en) {

    public MesaDeCuentaCambiada {
        Objects.requireNonNull(cuentaId, "cuentaId");
        Objects.requireNonNull(en, "en");
    }
}
