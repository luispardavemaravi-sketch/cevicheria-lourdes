package pe.cevicherialourdes.reportes.application.usecase;

import java.time.Clock;
import java.time.Instant;
import java.time.YearMonth;
import java.time.ZoneId;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import pe.cevicherialourdes.reportes.domain.model.GananciaMes;
import pe.cevicherialourdes.reportes.domain.port.in.ConsultarGananciaMesUseCase;
import pe.cevicherialourdes.reportes.domain.port.out.ReporteGanancia;
import pe.cevicherialourdes.reportes.domain.port.out.ReporteGanancia.GastosDelMes;
import pe.cevicherialourdes.shared.domain.exception.ReglaNegocioException;

/** El mes va del dia 1 a las 00:00 al dia 1 del mes siguiente, en Lima (RN-14). */
@Service
public class ConsultarGananciaMesService implements ConsultarGananciaMesUseCase {

    private final ReporteGanancia reporte;
    private final Clock clock;

    public ConsultarGananciaMesService(ReporteGanancia reporte, Clock clock) {
        this.reporte = reporte;
        this.clock = clock;
    }

    @Override
    @Transactional(readOnly = true)
    public GananciaMes gananciaDelMes(YearMonth mes) {
        YearMonth actual = YearMonth.now(clock);
        YearMonth consultado = mes == null ? actual : mes;
        if (consultado.isAfter(actual)) {
            throw new ReglaNegocioException("MES_FUTURO", "No hay ganancia de un mes que aun no llega: " + consultado);
        }
        ZoneId zona = clock.getZone();
        Instant desde = consultado.atDay(1).atStartOfDay(zona).toInstant();
        Instant hasta = consultado.plusMonths(1).atDay(1).atStartOfDay(zona).toInstant();
        GastosDelMes gastos = reporte.gastos(consultado);
        return new GananciaMes(consultado, reporte.ventas(desde, hasta), gastos.diarios(), gastos.fijos(),
                reporte.diasConVentasSinGasto(desde, hasta, zona));
    }
}
