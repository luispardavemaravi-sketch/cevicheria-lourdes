package pe.cevicherialourdes.avisos.application.usecase;

import java.time.Clock;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import pe.cevicherialourdes.avisos.domain.model.AvisoInsumo;
import pe.cevicherialourdes.avisos.domain.model.AvisoPublicado;
import pe.cevicherialourdes.avisos.domain.model.EstadoAviso;
import pe.cevicherialourdes.avisos.domain.port.in.AtenderAvisoUseCase;
import pe.cevicherialourdes.avisos.domain.port.out.AvisoRepositorio;
import pe.cevicherialourdes.avisos.domain.port.out.NotificadorAvisos;
import pe.cevicherialourdes.shared.domain.exception.ConflictoNegocioException;
import pe.cevicherialourdes.shared.domain.exception.RecursoNoEncontradoException;

@Service
public class AtenderAvisoService implements AtenderAvisoUseCase {

    private static final Logger log = LoggerFactory.getLogger(AtenderAvisoService.class);

    private final AvisoRepositorio avisos;
    private final NotificadorAvisos notificador;
    private final Clock clock;

    public AtenderAvisoService(AvisoRepositorio avisos, NotificadorAvisos notificador, Clock clock) {
        this.avisos = avisos;
        this.notificador = notificador;
        this.clock = clock;
    }

    /** El cambio se publica en /topic/avisos (despues del commit) para que todas las pantallas de cocina lo vean. */
    @Override
    @Transactional
    public AvisoInsumo avanzar(Long avisoId, EstadoAviso destino) {
        AvisoInsumo aviso = avisos.buscarPorId(avisoId).orElseThrow(() -> new RecursoNoEncontradoException(
                "AVISO_NO_ENCONTRADO", "El aviso " + avisoId + " no existe"));
        EstadoAviso leido = aviso.getEstado();
        aviso.avanzarA(destino, clock.instant());
        if (!avisos.actualizarEstado(aviso, leido)) {
            throw new ConflictoNegocioException("CONFLICTO_CONCURRENTE",
                    "Otro usuario cambio este aviso. Vuelve a cargar e intenta de nuevo");
        }
        notificador.publicar(new AvisoPublicado(aviso));
        log.info("Aviso {} {} -> {}", avisoId, leido, destino);
        return aviso;
    }
}
