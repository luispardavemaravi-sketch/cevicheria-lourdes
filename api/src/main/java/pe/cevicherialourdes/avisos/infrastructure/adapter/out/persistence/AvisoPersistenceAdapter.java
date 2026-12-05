package pe.cevicherialourdes.avisos.infrastructure.adapter.out.persistence;

import org.hibernate.exception.ConstraintViolationException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Component;

import pe.cevicherialourdes.avisos.domain.model.AvisoInsumo;
import pe.cevicherialourdes.avisos.domain.model.EstadoAviso;
import pe.cevicherialourdes.avisos.domain.port.out.AvisoRepositorio;
import pe.cevicherialourdes.shared.domain.exception.ConflictoNegocioException;

@Component
class AvisoPersistenceAdapter implements AvisoRepositorio {

    private static final Logger log = LoggerFactory.getLogger(AvisoPersistenceAdapter.class);
    static final String INDICE_AVISO_PENDIENTE = "ux_aviso_pendiente";

    private final AvisoInsumoJpaRepository jpa;

    AvisoPersistenceAdapter(AvisoInsumoJpaRepository jpa) {
        this.jpa = jpa;
    }

    @Override
    public boolean existeNoListoDe(Long insumoId) {
        return jpa.existeConEstadoDistintoDe(insumoId, EstadoAviso.LISTO);
    }

    /**
     * saveAndFlush: la carrera de dos mozos avisando el mismo insumo (los dos pasaron el chequeo previo) choca
     * aqui con {@value #INDICE_AVISO_PENDIENTE} y se vuelve 409 AVISO_YA_PENDIENTE (RN-15). Cualquier otra
     * violacion se relanza tal cual (409 RESTRICCION_VIOLADA generico).
     */
    @Override
    public AvisoInsumo guardar(AvisoInsumo aviso) {
        try {
            return jpa.saveAndFlush(AvisoInsumoEntity.desde(aviso)).aDominio(aviso.getInsumoNombre());
        } catch (DataIntegrityViolationException ex) {
            if (INDICE_AVISO_PENDIENTE.equals(nombreDeConstraint(ex))) {
                log.info("Carrera al avisar el insumo {}: otro aviso llego primero", aviso.getInsumoId());
                throw new ConflictoNegocioException("AVISO_YA_PENDIENTE",
                        "Ya hay un aviso de '" + aviso.getInsumoNombre() + "' que cocina no termino (RN-15)");
            }
            throw ex;
        }
    }

    /** Mismo mecanismo que CuentaPersistenceAdapter: nombre exacto de la constraint, nunca el mensaje. */
    static String nombreDeConstraint(DataIntegrityViolationException ex) {
        for (Throwable causa = ex; causa != null; causa = causa.getCause()) {
            if (causa instanceof ConstraintViolationException violacion) {
                return violacion.getConstraintName();
            }
        }
        return null;
    }
}
