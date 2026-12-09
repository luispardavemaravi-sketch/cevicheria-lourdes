package pe.cevicherialourdes.pedidos.infrastructure.adapter.out.persistence;

import java.util.Optional;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;

import org.hibernate.exception.ConstraintViolationException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Component;

import pe.cevicherialourdes.pedidos.domain.model.Cuenta;
import pe.cevicherialourdes.pedidos.domain.model.EstadoCuenta;
import pe.cevicherialourdes.pedidos.domain.model.FiltroCuentas;
import pe.cevicherialourdes.shared.domain.model.Pagina;
import pe.cevicherialourdes.shared.domain.model.Paginacion;
import pe.cevicherialourdes.pedidos.domain.model.NumeroMesa;
import pe.cevicherialourdes.pedidos.domain.port.out.CuentaRepositorio;
import pe.cevicherialourdes.shared.domain.exception.ConflictoNegocioException;

@Component
class CuentaPersistenceAdapter implements CuentaRepositorio {

    private static final Logger log = LoggerFactory.getLogger(CuentaPersistenceAdapter.class);
    static final String INDICE_MESA_ABIERTA = "ux_cuenta_mesa_abierta";

    private final CuentaJpaRepository jpa;

    CuentaPersistenceAdapter(CuentaJpaRepository jpa) {
        this.jpa = jpa;
    }

    @Override
    public boolean existeAbiertaEnMesa(NumeroMesa mesa) {
        return jpa.existeAbiertaEnMesa((short) mesa.valor());
    }

    @Override
    public Pagina<Cuenta> abiertas(Paginacion paginacion) {
        Page<CuentaEntity> pagina = jpa.findByEstado(EstadoCuenta.ABIERTA, PageRequest.of(paginacion.pagina(),
                paginacion.tamano(), Sort.by("abiertaEn", "id")));
        return new Pagina<>(pagina.getContent().stream().map(CuentaEntity::aDominio).toList(), paginacion.pagina(),
                paginacion.tamano(), pagina.getTotalElements());
    }

    @Override
    public Pagina<Cuenta> buscar(FiltroCuentas filtro, Paginacion paginacion) {
        Page<CuentaEntity> pagina = jpa.buscar(filtro.estado(), filtro.tipo(), filtro.conPedidoListo(),
                PageRequest.of(paginacion.pagina(), paginacion.tamano(), Sort.by("abiertaEn", "id")));
        return new Pagina<>(pagina.getContent().stream().map(CuentaEntity::aDominio).toList(), paginacion.pagina(),
                paginacion.tamano(), pagina.getTotalElements());
    }

    @Override
    public Optional<Cuenta> buscarPorId(Long id) {
        return jpa.findById(id).map(CuentaEntity::aDominio);
    }

    /**
     * saveAndFlush: el INSERT se ejecuta aqui, asi la carrera de dos mozos abriendo la misma mesa
     * (los dos pasaron el chequeo previo) se convierte en 409 MESA_OCUPADA y no en un error generico al commit.
     * Solo se traduce la violacion de {@value #INDICE_MESA_ABIERTA}; cualquier otra (CHECK, FK...) se relanza
     * tal cual y termina en el 409 RESTRICCION_VIOLADA generico del GlobalExceptionHandler.
     * Si la cuenta cambio desde que se leyo (otro pedido o un cobro, regla 11), Hibernate lanza
     * ObjectOptimisticLockingFailureException: 409 CONFLICTO_CONCURRENTE.
     */
    @Override
    public Cuenta guardar(Cuenta cuenta) {
        try {
            return jpa.saveAndFlush(CuentaEntity.desde(cuenta)).aDominio();
        } catch (DataIntegrityViolationException ex) {
            if (INDICE_MESA_ABIERTA.equals(nombreDeConstraint(ex))) {
                log.info("Carrera al abrir la mesa {}: otra cuenta la abrio primero", cuenta.getMesa());
                throw new ConflictoNegocioException("MESA_OCUPADA",
                        "La mesa " + cuenta.getMesa() + " ya tiene una cuenta abierta");
            }
            throw ex;
        }
    }

    /**
     * Nombre exacto de la constraint violada, tal como lo reporta el driver (SQLState 23xxx) y lo expone
     * Hibernate; null si la causa no es una violacion de constraint. No depende del texto del mensaje.
     */
    static String nombreDeConstraint(DataIntegrityViolationException ex) {
        for (Throwable causa = ex; causa != null; causa = causa.getCause()) {
            if (causa instanceof ConstraintViolationException violacion) {
                return violacion.getConstraintName();
            }
        }
        return null;
    }
}
