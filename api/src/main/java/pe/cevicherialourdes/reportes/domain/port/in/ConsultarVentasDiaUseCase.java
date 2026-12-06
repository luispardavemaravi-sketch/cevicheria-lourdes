package pe.cevicherialourdes.reportes.domain.port.in;

import java.time.LocalDate;

import pe.cevicherialourdes.reportes.domain.model.VentasDelDia;

/** HU-24: reporte de ventas del dia. */
public interface ConsultarVentasDiaUseCase {

    /**
     * @param fecha dia operativo de Lima; null = hoy (Clock)
     * @throws pe.cevicherialourdes.shared.domain.exception.ReglaNegocioException 422 FECHA_FUTURA
     */
    VentasDelDia ventasDelDia(LocalDate fecha);
}
