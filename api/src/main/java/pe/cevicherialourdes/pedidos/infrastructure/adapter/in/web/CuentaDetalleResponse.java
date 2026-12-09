package pe.cevicherialourdes.pedidos.infrastructure.adapter.in.web;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

import pe.cevicherialourdes.pedidos.infrastructure.adapter.in.web.PedidoRegistradoResponse.PedidoResponse;

/**
 * B-01. {@code total} lo calcula el backend (suma de items vigentes; los anulados ya no cuentan, RN-10).
 * {@code mesa} solo en MESA; {@code cliente} solo en PARA_LLEVAR; {@code pagadaEn} solo en PAGADA.
 * {@code pedidos} en orden de llegada, cada uno con sus items no anulados.
 */
public record CuentaDetalleResponse(Long id, String tipo, Integer mesa, String cliente, String estado,
                                    BigDecimal total, Instant abiertaEn, Instant pagadaEn,
                                    List<PedidoResponse> pedidos) {
}
