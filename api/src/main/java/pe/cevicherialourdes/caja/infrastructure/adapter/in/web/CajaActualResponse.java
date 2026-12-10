package pe.cevicherialourdes.caja.infrastructure.adapter.in.web;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.Map;

import pe.cevicherialourdes.caja.domain.model.Caja;
import pe.cevicherialourdes.caja.domain.port.in.ConsultarCajaActualUseCase.CajaActual;

/**
 * B-03: detalle en vivo de la caja abierta del dia operativo de Lima (RN-14). {@code ventasPorMetodo}: EFECTIVO y
 * YAPE siempre presentes. {@code efectivoEsperado} = sencillo inicial + cobros en efectivo.
 */
public record CajaActualResponse(Long id, LocalDate fecha, BigDecimal montoInicial, String estado,
                                 Map<String, BigDecimal> ventasPorMetodo, BigDecimal totalVentas,
                                 BigDecimal efectivoEsperado, Long abiertaPor, Instant abiertaEn) {

    static CajaActualResponse de(CajaActual actual) {
        Caja c = actual.caja();
        Map<String, BigDecimal> ventas = new LinkedHashMap<>();
        actual.ventas().comoMapa().forEach((metodo, monto) -> ventas.put(metodo.name(), monto.monto()));
        return new CajaActualResponse(c.getId(), c.getFecha(), c.getMontoInicial().monto(), c.getEstado().name(),
                ventas, actual.ventas().total().monto(), actual.efectivoEsperado().monto(),
                c.getAbiertaPor(), c.getAbiertaEn());
    }
}
