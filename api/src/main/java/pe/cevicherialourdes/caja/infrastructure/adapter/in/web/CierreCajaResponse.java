package pe.cevicherialourdes.caja.infrastructure.adapter.in.web;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.Map;

import pe.cevicherialourdes.caja.domain.model.Caja;
import pe.cevicherialourdes.caja.domain.port.in.CerrarCajaUseCase.CajaCerrada;

/**
 * {@code ventasPorMetodo}: EFECTIVO y YAPE siempre presentes. {@code diferencia} = contado - esperado (negativa =
 * falta). {@code cerradaPor}: id del usuario del token.
 */
public record CierreCajaResponse(Long id, LocalDate fecha, String estado, BigDecimal montoInicial,
                                 Map<String, BigDecimal> ventasPorMetodo, BigDecimal totalVentas,
                                 BigDecimal efectivoEsperado, BigDecimal efectivoContado, BigDecimal diferencia,
                                 String observacion, Long abiertaPor, Long cerradaPor, Instant cerradaEn) {

    static CierreCajaResponse de(CajaCerrada cierre) {
        Caja c = cierre.caja();
        Map<String, BigDecimal> ventas = new LinkedHashMap<>();
        cierre.ventas().comoMapa().forEach((metodo, monto) -> ventas.put(metodo.name(), monto.monto()));
        return new CierreCajaResponse(c.getId(), c.getFecha(), c.getEstado().name(), c.getMontoInicial().monto(),
                ventas, cierre.ventas().total().monto(), cierre.efectivoEsperado().monto(),
                c.getEfectivoContado().monto(), c.getDiferencia().monto(), c.getObservacion(), c.getAbiertaPor(),
                c.getCerradaPor(), c.getCerradaEn());
    }
}
