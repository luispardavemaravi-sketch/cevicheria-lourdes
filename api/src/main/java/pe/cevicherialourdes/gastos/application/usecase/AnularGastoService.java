package pe.cevicherialourdes.gastos.application.usecase;

import java.time.Clock;
import java.time.Instant;
import java.time.YearMonth;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import pe.cevicherialourdes.gastos.domain.model.Gasto;
import pe.cevicherialourdes.gastos.domain.port.in.AnularGastoUseCase;
import pe.cevicherialourdes.gastos.domain.port.out.GastoRepositorio;
import pe.cevicherialourdes.shared.domain.exception.RecursoNoEncontradoException;

@Service
public class AnularGastoService implements AnularGastoUseCase {

    private static final Logger log = LoggerFactory.getLogger(AnularGastoService.class);

    private final GastoRepositorio gastos;
    private final Clock clock;

    public AnularGastoService(GastoRepositorio gastos, Clock clock) {
        this.gastos = gastos;
        this.clock = clock;
    }

    @Override
    @Transactional
    public Gasto anular(Long gastoId, String motivo, Long anuladoPor) {
        Gasto gasto = gastos.buscarPorId(gastoId)
                .orElseThrow(() -> new RecursoNoEncontradoException("GASTO_NO_ENCONTRADO",
                        "No existe el gasto " + gastoId));
        YearMonth mesActual = YearMonth.now(clock);
        Instant ahora = clock.instant();
        gasto.anular(motivo, anuladoPor, mesActual, ahora);
        Gasto guardado = gastos.guardar(gasto);
        log.info("Gasto {} ({}, {}) anulado por el usuario {}", guardado.getId(), guardado.getTipo(),
                guardado.getMes(), anuladoPor);
        return guardado;
    }
}
