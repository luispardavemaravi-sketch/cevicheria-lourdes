package pe.cevicherialourdes.pedidos.infrastructure.adapter.in.web;

import java.math.BigDecimal;
import java.time.Instant;

import pe.cevicherialourdes.pedidos.domain.port.in.AnularItemUseCase.ItemAnulado;

/**
 * HU-12. {@code importeAnulado}: lo que se desconto de la cuenta; {@code totalCuenta}: el total que queda.
 * {@code estadoPedido}: ANULADO si no le quedan items; ENTREGADO si salio de la cola y solo le quedan bebidas o taper.
 */
public record ItemAnuladoResponse(Long pedidoId, Long itemId, String estadoPedido, BigDecimal importeAnulado,
                                  Long cuentaId, BigDecimal totalCuenta, String motivo, Long anuladoPor,
                                  Instant anuladoEn, boolean retiradoDeCocina) {

    static ItemAnuladoResponse de(ItemAnulado r) {
        var item = r.item();
        return new ItemAnuladoResponse(r.pedido().getId(), item.detalleId(), r.pedido().getEstado().name(),
                item.importe().monto(), r.cuenta().getId(), r.cuenta().getTotal().monto(), item.motivo(), item.por(),
                item.en(), item.salioDeCocina());
    }
}
