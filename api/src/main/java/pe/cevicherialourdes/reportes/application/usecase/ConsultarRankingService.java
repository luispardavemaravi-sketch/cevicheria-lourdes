package pe.cevicherialourdes.reportes.application.usecase;

import java.time.Clock;
import java.time.LocalDate;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import pe.cevicherialourdes.reportes.domain.model.RangoFechas;
import pe.cevicherialourdes.reportes.domain.model.RankingPlatos;
import pe.cevicherialourdes.reportes.domain.port.in.ConsultarRankingUseCase;
import pe.cevicherialourdes.reportes.domain.port.out.ReporteRanking;
import pe.cevicherialourdes.shared.domain.model.Paginacion;

@Service
public class ConsultarRankingService implements ConsultarRankingUseCase {

    private final ReporteRanking reporte;
    private final Clock clock;

    public ConsultarRankingService(ReporteRanking reporte, Clock clock) {
        this.reporte = reporte;
        this.clock = clock;
    }

    @Override
    @Transactional(readOnly = true)
    public RankingPlatos ranking(LocalDate desde, LocalDate hasta, Paginacion paginacion) {
        RangoFechas rango = RangoFechas.de(desde, hasta, LocalDate.now(clock));
        return new RankingPlatos(rango,
                reporte.platos(rango.inicio(clock.getZone()), rango.fin(clock.getZone()), paginacion));
    }
}
