package pe.cevicherialourdes.pedidos.domain.model;

import java.time.Instant;
import java.util.Objects;

/** Un pedido LISTO esperando que el mozo lo lleve (HU-15/16), visto desde su cuenta (B-02). */
public record PedidoListoDeCuenta(Long cuentaId, Long pedidoId, Instant listoEn) {

    public PedidoListoDeCuenta {
        Objects.requireNonNull(cuentaId, "cuentaId");
        Objects.requireNonNull(pedidoId, "pedidoId");
        Objects.requireNonNull(listoEn, "listoEn");
    }
}
