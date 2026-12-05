package pe.cevicherialourdes.caja.infrastructure.adapter.in.web;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;

import pe.cevicherialourdes.caja.domain.model.Caja;

/** {@code fecha}: dia operativo en Lima (RN-14). {@code abiertaPor}: id del usuario que la abrio (del JWT). */
public record CajaResponse(Long id, LocalDate fecha, BigDecimal montoInicial, String estado, Long abiertaPor,
                           Instant abiertaEn) {

    static CajaResponse de(Caja c) {
        return new CajaResponse(c.getId(), c.getFecha(), c.getMontoInicial().monto(), c.getEstado().name(),
                c.getAbiertaPor(), c.getAbiertaEn());
    }
}
