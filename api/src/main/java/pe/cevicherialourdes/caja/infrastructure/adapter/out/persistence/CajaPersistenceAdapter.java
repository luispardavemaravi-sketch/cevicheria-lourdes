package pe.cevicherialourdes.caja.infrastructure.adapter.out.persistence;

import java.time.LocalDate;
import java.util.Optional;

import org.hibernate.exception.ConstraintViolationException;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Component;

import pe.cevicherialourdes.caja.domain.model.Caja;
import pe.cevicherialourdes.caja.domain.port.out.CajaRepositorio;

@Component
public class CajaPersistenceAdapter implements CajaRepositorio {

    /** RN-11: UNIQUE (fecha) de V1. */
    static final String INDICE_FECHA = "caja_fecha_key";

    private final CajaJpaRepository jpa;

    public CajaPersistenceAdapter(CajaJpaRepository jpa) {
        this.jpa = jpa;
    }

    @Override
    public Optional<Caja> buscarPorFecha(LocalDate fecha) {
        return jpa.findByFecha(fecha).map(CajaEntity::aDominio);
    }

    @Override
    public Optional<Caja> buscarPorFechaParaCobrar(LocalDate fecha) {
        return jpa.buscarPorFechaCompartida(fecha).map(CajaEntity::aDominio);
    }

    @Override
    public Optional<Caja> buscarParaCerrar(Long id) {
        return jpa.buscarPorIdExclusiva(id).map(CajaEntity::aDominio);
    }

    @Override
    public Caja guardarCierre(Caja caja) {
        CajaEntity entidad = jpa.findById(caja.getId())
                .orElseThrow(() -> new IllegalStateException("La caja " + caja.getId() + " ya no existe"));
        entidad.registrarCierre(caja);
        return jpa.saveAndFlush(entidad).aDominio();
    }

    @Override
    public Caja guardarNueva(Caja caja) {
        try {
            return jpa.saveAndFlush(CajaEntity.nueva(caja)).aDominio();
        } catch (DataIntegrityViolationException ex) {
            if (INDICE_FECHA.equals(nombreDeConstraint(ex))) {
                throw Caja.yaAbiertaEl(caja.getFecha());
            }
            throw ex;
        }
    }

    private static String nombreDeConstraint(DataIntegrityViolationException ex) {
        for (Throwable causa = ex; causa != null; causa = causa.getCause()) {
            if (causa instanceof ConstraintViolationException violacion) {
                return violacion.getConstraintName();
            }
        }
        return null;
    }
}
