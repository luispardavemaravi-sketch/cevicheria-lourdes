package pe.cevicherialourdes.reportes.domain.port.in;

import java.time.LocalDate;

import pe.cevicherialourdes.reportes.domain.model.RankingPlatos;
import pe.cevicherialourdes.shared.domain.model.Paginacion;

/**
 * HU-26: ranking de platos por porciones vendidas en un rango de dias de Lima (RN-14), solo cuentas PAGADA (RN-09).
 * 422: FECHA_FUTURA, RANGO_INVALIDO (desde despues de hasta), RANGO_DEMASIADO_GRANDE (un ano o mas).
 *
 * @param desde null = primer dia del mes de {@code hasta}
 * @param hasta null = hoy en Lima
 */
public interface ConsultarRankingUseCase {

    RankingPlatos ranking(LocalDate desde, LocalDate hasta, Paginacion paginacion);
}
