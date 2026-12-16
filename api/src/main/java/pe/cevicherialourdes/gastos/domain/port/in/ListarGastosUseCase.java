package pe.cevicherialourdes.gastos.domain.port.in;

import java.time.YearMonth;

import pe.cevicherialourdes.gastos.domain.model.Gasto;
import pe.cevicherialourdes.gastos.domain.model.TipoGasto;
import pe.cevicherialourdes.shared.domain.model.Pagina;
import pe.cevicherialourdes.shared.domain.model.Paginacion;

/** HU-33: consultar historial paginado de gastos por mes, tipo y estado de anulacion. */
public interface ListarGastosUseCase {

    Pagina<Gasto> listar(YearMonth mes, TipoGasto tipo, boolean incluirAnulados, Paginacion paginacion);
}
