package pe.cevicherialourdes.cocina.application.usecase;

import java.time.Clock;
import java.time.Instant;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import pe.cevicherialourdes.cocina.domain.model.ComandaEnCola;
import pe.cevicherialourdes.cocina.domain.port.in.ConsultarColaCocinaUseCase;
import pe.cevicherialourdes.cocina.domain.port.out.ColaCocina;
import pe.cevicherialourdes.shared.domain.model.Pagina;
import pe.cevicherialourdes.shared.domain.model.Paginacion;

@Service
public class ConsultarColaCocinaService implements ConsultarColaCocinaUseCase {

    private final ColaCocina cola;
    private final Clock clock;

    public ConsultarColaCocinaService(ColaCocina cola, Clock clock) {
        this.cola = cola;
        this.clock = clock;
    }

    @Override
    @Transactional(readOnly = true)
    public Pagina<ComandaEnCola> cola(Paginacion paginacion) {
        Instant ahora = clock.instant();
        return cola.pendientes(paginacion).mapear(c -> new ComandaEnCola(c, c.minutosEsperando(ahora)));
    }
}
