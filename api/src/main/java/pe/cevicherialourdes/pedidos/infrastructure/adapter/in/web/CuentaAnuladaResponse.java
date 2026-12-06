package pe.cevicherialourdes.pedidos.infrastructure.adapter.in.web;

import java.math.BigDecimal;
import java.time.Instant;

import com.fasterxml.jackson.annotation.JsonInclude;

import pe.cevicherialourdes.pedidos.domain.model.Cuenta;
import pe.cevicherialourdes.pedidos.domain.port.in.AnularCuentaUseCase.CuentaAnulada;

/** {@code total}: lo que se consumio y ya no se cobrara (no suma en ventas, RN-09/RN-20). */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record CuentaAnuladaResponse(Long cuentaId, String tipo, Integer mesa, String cliente, String estado,
                                    BigDecimal total, String motivo, Long anuladaPor, Instant anuladaEn,
                                    int pedidosRetiradosDeCocina) {

    static CuentaAnuladaResponse de(CuentaAnulada r) {
        Cuenta c = r.cuenta();
        return new CuentaAnuladaResponse(c.getId(), c.getTipo().name(), c.getMesa() == null ? null : c.getMesa().valor(),
                c.getClienteNombre(), c.getEstado().name(), c.getTotal().monto(), c.getAnulacion().motivo(),
                c.getAnulacion().por(), c.getAnulacion().en(), r.pedidosRetirados());
    }
}
