package pe.cevicherialourdes.pedidos.infrastructure.adapter.in.web;

import java.math.BigDecimal;
import java.time.Instant;

import pe.cevicherialourdes.pedidos.domain.model.SituacionMesa;

/**
 * HU-11. En una mesa LIBRE se omiten {@code cuentaId}, {@code total} y {@code abiertaEn}; {@code pedidosListos}
 * siempre va (0 si no hay).
 */
public record MesaResponse(int numero, String estado, Long cuentaId, BigDecimal total, Instant abiertaEn,
                           int pedidosListos) {

    static MesaResponse de(SituacionMesa s) {
        return new MesaResponse(s.mesa().valor(), s.estado().name(), s.cuentaId(),
                s.total() == null ? null : s.total().monto(), s.abiertaEn(), s.pedidosListos());
    }
}
