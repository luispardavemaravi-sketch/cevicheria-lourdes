package pe.cevicherialourdes.gastos.domain.port.out;

import java.time.YearMonth;
import java.util.Optional;

import pe.cevicherialourdes.gastos.domain.model.Gasto;
import pe.cevicherialourdes.gastos.domain.model.TipoGasto;
import pe.cevicherialourdes.shared.domain.model.Pagina;
import pe.cevicherialourdes.shared.domain.model.Paginacion;

public interface GastoRepositorio {

    Gasto guardar(Gasto gasto);

    Optional<Gasto> buscarPorId(Long id);

    Pagina<Gasto> listar(YearMonth mes, TipoGasto tipo, boolean incluirAnulados, Paginacion paginacion);
}
