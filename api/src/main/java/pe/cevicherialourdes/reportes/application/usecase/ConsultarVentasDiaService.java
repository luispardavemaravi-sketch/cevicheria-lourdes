package pe.cevicherialourdes.reportes.application.usecase;

import java.time.Clock;
import java.time.LocalDate;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import pe.cevicherialourdes.reportes.domain.model.DiaOperativo;
import pe.cevicherialourdes.reportes.domain.model.VentasDelDia;
import pe.cevicherialourdes.reportes.domain.port.in.ConsultarVentasDiaUseCase;
import pe.cevicherialourdes.reportes.domain.port.out.ReporteVentas;
import pe.cevicherialourdes.shared.domain.exception.ReglaNegocioException;

@Service
public class ConsultarVentasDiaService implements ConsultarVentasDiaUseCase {

    private final ReporteVentas reporte;
    private final Clock clock;

    public ConsultarVentasDiaService(ReporteVentas reporte, Clock clock) {
        this.reporte = reporte;
        this.clock = clock;
    }

    @Override
    @Transactional(readOnly = true)
    public VentasDelDia ventasDelDia(LocalDate fecha) {
        LocalDate hoy = LocalDate.now(clock);
        LocalDate dia = fecha == null ? hoy : fecha;
        if (dia.isAfter(hoy)) {
            throw new ReglaNegocioException("FECHA_FUTURA", "No hay ventas de un dia que aun no llega: " + dia);
        }
        DiaOperativo operativo = DiaOperativo.de(dia, clock.getZone());
        return new VentasDelDia(dia, reporte.ventas(operativo.desde(), operativo.hasta()));
    }
}
