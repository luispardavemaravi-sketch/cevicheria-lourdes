package pe.cevicherialourdes.shared.infrastructure.adapter.in.scheduler;

import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import pe.cevicherialourdes.shared.domain.port.in.IdempotenciaUseCase;

/** Issue #14: borra cada hora las Idempotency-Key vencidas (24 h). */
@Component
public class LimpiezaIdempotenciaJob {

    private final IdempotenciaUseCase idempotencia;

    public LimpiezaIdempotenciaJob(IdempotenciaUseCase idempotencia) {
        this.idempotencia = idempotencia;
    }

    @Scheduled(fixedDelayString = "PT1H", initialDelayString = "PT10M")
    public void purgar() {
        idempotencia.purgarVencidas();
    }
}
