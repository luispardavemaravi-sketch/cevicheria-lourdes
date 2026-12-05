package pe.cevicherialourdes.avisos.application.usecase;

import java.time.Clock;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import pe.cevicherialourdes.avisos.domain.model.AvisoInsumo;
import pe.cevicherialourdes.avisos.domain.model.AvisoPublicado;
import pe.cevicherialourdes.avisos.domain.model.Insumo;
import pe.cevicherialourdes.avisos.domain.model.Prioridad;
import pe.cevicherialourdes.avisos.domain.port.in.EnviarAvisoUseCase;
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
    public AvisoInsumo enviar(Long insumoId, Long creadoPor, Prioridad prioridad) {
        Insumo insumo = insumos.buscarPorId(insumoId).orElseThrow(() -> new ReglaNegocioException(
                "INSUMO_NO_ENCONTRADO", "El insumo " + insumoId + " no existe"));
        AvisoInsumo nuevo = AvisoInsumo.nuevo(insumo, creadoPor, prioridad, clock.instant());
        if (avisos.existeNoListoDe(insumoId)) {
            throw yaPendiente(insumo);
        }
        AvisoInsumo guardado = avisos.guardar(nuevo);
        notificador.publicar(new AvisoPublicado(guardado));
        log.info("Aviso {} de insumo {} ({})", guardado.getId(), insumoId, prioridad);
        return guardado;
    }

    static ConflictoNegocioException yaPendiente(Insumo insumo) {
        return new ConflictoNegocioException("AVISO_YA_PENDIENTE",
                "Ya hay un aviso de '" + insumo.getNombre() + "' que cocina no termino (RN-15)");
    }
}
