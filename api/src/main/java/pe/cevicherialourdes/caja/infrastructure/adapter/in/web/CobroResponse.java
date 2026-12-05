package pe.cevicherialourdes.caja.infrastructure.adapter.in.web;

import java.math.BigDecimal;
import java.time.Instant;

import com.fasterxml.jackson.annotation.JsonInclude;

import pe.cevicherialourdes.caja.domain.port.in.CobrarCuentaUseCase.CobroRegistrado;

/** {@code recibido} y {@code vuelto} solo en EFECTIVO; {@code mesa} o {@code cliente} segun el tipo de cuenta. */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record CobroResponse(Long pagoId, Long cuentaId, Integer mesa, String cliente, String metodo,
                            BigDecimal total, BigDecimal recibido, BigDecimal vuelto, String nroOperacion,
                            Long cobradoPor, Instant registradoEn) {

    static CobroResponse de(CobroRegistrado c) {
        var p = c.pago();
        return new CobroResponse(p.getId(), p.getCuentaId(), c.cuenta().mesa(), c.cuenta().cliente(),
                p.getMetodo().name(), p.getMonto().monto(), p.getRecibido() == null ? null : p.getRecibido().monto(),
                p.getVuelto() == null ? null : p.getVuelto().monto(), p.getNroOperacion(), p.getCobradoPor(),
                p.getRegistradoEn());
    }
}
