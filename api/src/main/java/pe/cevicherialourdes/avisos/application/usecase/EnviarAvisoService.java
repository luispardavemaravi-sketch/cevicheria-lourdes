package pe.cevicherialourdes.avisos.application.usecase;

import java.time.Clock;
import java.util.Optional;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import pe.cevicherialourdes.avisos.domain.model.AvisoInsumo;
import pe.cevicherialourdes.avisos.domain.model.AvisoPublicado;
import pe.cevicherialourdes.avisos.domain.model.Insumo;
import pe.cevicherialourdes.avisos.domain.model.Prioridad;
import pe.cevicherialourdes.avisos.domain.port.in.EnviarAvisoUseCase;
import pe.cevicherialourdes.avisos.domain.port.in.EnviarAvisoUseCase.AvisoEnviado;
import pe.cevicherialourdes.avisos.domain.port.out.AvisoRepositorio;
import pe.cevicherialourdes.avisos.domain.port.out.InsumoRepositorio;
import pe.cevicherialourdes.avisos.domain.port.out.NotificadorAvisos;
import pe.cevicherialourdes.shared.domain.exception.ConflictoNegocioException;
import pe.cevicherialourdes.shared.domain.exception.ReglaNegocioException;

@Service
public class EnviarAvisoService implements EnviarAvisoUseCase {

    private static final Logger log = LoggerFactory.getLogger(EnviarAvisoService.class);

    private final InsumoRepositorio insumos;
    private final AvisoRepositorio avisos;
    private final NotificadorAvisos notificador;
    private final Clock clock;

    public EnviarAvisoService(InsumoRepositorio insumos, AvisoRepositorio avisos, NotificadorAvisos notificador,
                              Clock clock) {
        this.insumos = insumos;
        this.avisos = avisos;
        this.notificador = notificador;
        this.clock = clock;
    }

    @Override
    @Transactional
    public AvisoEnviado enviar(Long insumoId, Long creadoPor, Prioridad prioridad) {
        Insumo insumo = insumos.buscarPorId(insumoId).orElseThrow(() -> new ReglaNegocioException(
                "INSUMO_NO_ENCONTRADO", "El insumo " + insumoId + " no existe"));
        AvisoInsumo nuevo = AvisoInsumo.nuevo(insumo, creadoPor, prioridad, clock.instant());
        Optional<AvisoInsumo> existente = avisos.buscarNoListoDe(insumoId);
        if (existente.isPresent()) {
            return escalar(existente.get(), prioridad);
        }
        AvisoInsumo guardado = avisos.guardar(nuevo);
        notificador.publicar(new AvisoPublicado(guardado));
        log.info("Aviso {} de insumo {} ({})", guardado.getId(), insumoId, prioridad);
        return new AvisoEnviado(guardado, false);
    }

    /** RN-19: mayor prioridad escala el existente y se republica; igual o menor -> 409 (lo decide el dominio). */
    private AvisoEnviado escalar(AvisoInsumo aviso, Prioridad prioridad) {
        Prioridad leida = aviso.getPrioridad();
        aviso.escalarA(prioridad);
        if (!avisos.escalar(aviso, leida)) {
            throw new ConflictoNegocioException("CONFLICTO_CONCURRENTE",
                    "Otro usuario cambio este aviso. Vuelve a cargar e intenta de nuevo");
        }
        notificador.publicar(new AvisoPublicado(aviso));
        log.info("Aviso {} escalado {} -> {}", aviso.getId(), leida, prioridad);
        return new AvisoEnviado(aviso, true);
    }
}
