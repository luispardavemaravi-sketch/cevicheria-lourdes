package pe.cevicherialourdes.caja.infrastructure.adapter.in.web;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

import com.fasterxml.jackson.annotation.JsonInclude;

import pe.cevicherialourdes.caja.domain.model.MetodoPago;
import pe.cevicherialourdes.caja.domain.model.Pago;
import pe.cevicherialourdes.caja.domain.port.in.CobrarCuentaUseCase.CobroRegistrado;

/**
 * HU-19 / HU-20. Mantiene campos de nivel superior para compatibilidad y expone {@code estadoCuenta} y {@code pagos}
 * (1 elemento en cobro simple, 2 en MIXTO). {@code vuelto} es 0.00 en YAPE puro y el vuelto del efectivo en EFECTIVO
 * o MIXTO.
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record CobroResponse(Long pagoId, Long cuentaId, String estadoCuenta, Integer mesa, String cliente,
                            String metodo, BigDecimal total, BigDecimal recibido, BigDecimal vuelto,
                            String nroOperacion, Long cobradoPor, Instant registradoEn, List<PagoItem> pagos) {

    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record PagoItem(Long id, String metodo, BigDecimal monto, BigDecimal recibido, BigDecimal vuelto,
                           String nroOperacion, Long cobradoPor, Instant registradoEn) {

        static PagoItem de(Pago p) {
            return new PagoItem(p.getId(), p.getMetodo().name(), p.getMonto().monto(),
                    p.getRecibido() == null ? null : p.getRecibido().monto(),
                    p.getVuelto() == null ? null : p.getVuelto().monto(),
                    p.getNroOperacion(), p.getCobradoPor(), p.getRegistradoEn());
        }
    }

    static CobroResponse de(CobroRegistrado c) {
        Pago primero = c.pago();
        BigDecimal recibido = c.pagos().stream()
                .filter(p -> p.getMetodo() == MetodoPago.EFECTIVO && p.getRecibido() != null)
                .map(p -> p.getRecibido().monto())
                .findFirst()
                .orElse(null);
        String nroOperacion = c.pagos().stream()
                .filter(p -> p.getMetodo() == MetodoPago.YAPE && p.getNroOperacion() != null)
                .map(Pago::getNroOperacion)
                .findFirst()
                .orElse(null);
        return new CobroResponse(primero.getId(), c.cuenta().id(), "PAGADA", c.cuenta().mesa(),
                c.cuenta().cliente(), c.modalidad().name(), c.cuenta().total().monto(), recibido,
                c.vuelto().monto(), nroOperacion, primero.getCobradoPor(), primero.getRegistradoEn(),
                c.pagos().stream().map(PagoItem::de).toList());
    }
}
