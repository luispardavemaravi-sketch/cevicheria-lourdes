package pe.cevicherialourdes.gastos.application.usecase;

import java.time.Clock;
import java.time.LocalDate;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import pe.cevicherialourdes.gastos.domain.model.CategoriaGasto;
import pe.cevicherialourdes.gastos.domain.model.Gasto;
import pe.cevicherialourdes.gastos.domain.port.in.RegistrarGastoUseCase;
import pe.cevicherialourdes.gastos.domain.port.out.GastoRepositorio;
import pe.cevicherialourdes.shared.domain.model.Dinero;

@Service
public class RegistrarGastoService implements RegistrarGastoUseCase {

    private static final Logger log = LoggerFactory.getLogger(RegistrarGastoService.class);

    private final GastoRepositorio gastos;
    private final Clock clock;

    public RegistrarGastoService(GastoRepositorio gastos, Clock clock) {
        this.gastos = gastos;
        this.clock = clock;
    }

    @Override
    @Transactional
    public Gasto registrar(CategoriaGasto categoria, Dinero monto, String nota, Long registradoPor) {
        Gasto guardado = gastos.guardar(Gasto.registrar(categoria, monto, nota, LocalDate.now(clock), registradoPor,
                clock.instant()));
        log.info("Gasto {} {} {} de S/ {} registrado por el usuario {}", guardado.getId(), guardado.getTipo(),
                guardado.getCategoria(), guardado.getMonto(), registradoPor);
        return guardado;
    }
}
