package pe.cevicherialourdes.shared.application.usecase;

import java.time.Clock;
import java.time.Instant;
import java.util.UUID;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import pe.cevicherialourdes.shared.domain.model.RespuestaGuardada;
import pe.cevicherialourdes.shared.domain.model.RespuestaHttp;
import pe.cevicherialourdes.shared.domain.model.SolicitudIdempotente;
import pe.cevicherialourdes.shared.domain.port.in.IdempotenciaUseCase;
import pe.cevicherialourdes.shared.domain.port.out.SolicitudIdempotenteRepositorio;

/**
 * Una sola transaccion envuelve clave + operacion + respuesta. El caso de uso protegido (cobrar, registrar pedido)
 * corre dentro, en el mismo hilo, y se une a ella (propagacion REQUIRED).
 */
@Service
public class IdempotenciaService implements IdempotenciaUseCase {

    private static final Logger log = LoggerFactory.getLogger(IdempotenciaService.class);

    private final SolicitudIdempotenteRepositorio solicitudes;
    private final Clock clock;

    public IdempotenciaService(SolicitudIdempotenteRepositorio solicitudes, Clock clock) {
        this.solicitudes = solicitudes;
        this.clock = clock;
    }

    @Override
    @Transactional
    public Ejecucion ejecutar(UUID clave, String huella, Operacion operacion) {
        Instant ahora = clock.instant();
        solicitudes.borrarSiVencida(clave, ahora);
        // Si otra solicitud con esta clave sigue en curso, el INSERT espera su commit o rollback.
        if (!solicitudes.insertarSiNoExiste(SolicitudIdempotente.enProceso(clave, huella, ahora))) {
            RespuestaGuardada guardada = solicitudes.buscar(clave)
                    .orElseThrow(() -> new IllegalStateException("La clave existia y ya no esta"))
                    .repetir(huella);
            log.info("Idempotency-Key repetida: se devuelve la respuesta guardada ({})", guardada.status());
            return new Ejecucion(guardada.aHttp(), true);
        }
        RespuestaHttp respuesta = operacion.ejecutar();
        if (!respuesta.esExito()) {
            // Revierte la clave y lo que haya hecho la operacion: se puede reintentar con la misma clave.
            throw new RespuestaSinExito(respuesta);
        }
        // Si esto falla, se revierte tambien la operacion: nunca "confirmada sin respuesta".
        solicitudes.completar(clave, RespuestaGuardada.de(respuesta));
        return new Ejecucion(respuesta, false);
    }

    @Override
    @Transactional
    public int purgarVencidas() {
        int borradas = solicitudes.borrarVencidas(clock.instant());
        if (borradas > 0) {
            log.info("Idempotency-Key: {} solicitudes vencidas borradas", borradas);
        }
        return borradas;
    }
}
