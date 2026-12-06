package pe.cevicherialourdes.reportes.domain.port.in;

import java.time.YearMonth;

import pe.cevicherialourdes.reportes.domain.model.GananciaMes;

/** HU-25: ganancia del mes (RN-12) y dias con ventas sin gasto. */
public interface ConsultarGananciaMesUseCase {

    /**
     * @param mes null = el mes en curso en Lima (Clock)
     * @throws pe.cevicherialourdes.shared.domain.exception.ReglaNegocioException 422 MES_FUTURO
     */
    GananciaMes gananciaDelMes(YearMonth mes);
}
