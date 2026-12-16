package pe.cevicherialourdes.gastos.application.usecase;

import java.time.Clock;
import java.time.YearMonth;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import pe.cevicherialourdes.gastos.domain.model.Gasto;
import pe.cevicherialourdes.gastos.domain.model.TipoGasto;
import pe.cevicherialourdes.gastos.domain.port.in.ListarGastosUseCase;
import pe.cevicherialourdes.gastos.domain.port.out.GastoRepositorio;
import pe.cevicherialourdes.shared.domain.model.Pagina;
import pe.cevicherialourdes.shared.domain.model.Paginacion;

@Service
public class ListarGastosService implements ListarGastosUseCase {

    private final GastoRepositorio gastos;
    private final Clock clock;

    public ListarGastosService(GastoRepositorio gastos, Clock clock) {
        this.gastos = gastos;
        this.clock = clock;
    }

    @Override
    @Transactional(readOnly = true)
    public Pagina<Gasto> listar(YearMonth mes, TipoGasto tipo, boolean incluirAnulados, Paginacion paginacion) {
        YearMonth mesEfectivo = mes != null ? mes : YearMonth.now(clock);
        return gastos.listar(mesEfectivo, tipo, incluirAnulados, paginacion);
    }
}
