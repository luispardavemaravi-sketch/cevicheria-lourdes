package pe.cevicherialourdes.avisos.infrastructure.adapter.out.persistence;

import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;

import org.hibernate.exception.ConstraintViolationException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Component;

import pe.cevicherialourdes.avisos.domain.model.AvisoInsumo;
import pe.cevicherialourdes.avisos.domain.model.EstadoAviso;
import pe.cevicherialourdes.avisos.domain.model.Prioridad;
import pe.cevicherialourdes.avisos.domain.port.out.AvisoRepositorio;
import pe.cevicherialourdes.shared.domain.exception.ConflictoNegocioException;
import pe.cevicherialourdes.shared.domain.model.Pagina;
import pe.cevicherialourdes.shared.domain.model.Paginacion;

@Component
class AvisoPersistenceAdapter implements AvisoRepositorio {

    private static final Logger log = LoggerFactory.getLogger(AvisoPersistenceAdapter.class);
    static final String INDICE_AVISO_PENDIENTE = "ux_aviso_pendiente";

    private final AvisoInsumoJpaRepository jpa;
    private final InsumoJpaRepository insumos;

    AvisoPersistenceAdapter(AvisoInsumoJpaRepository jpa, InsumoJpaRepository insumos) {
        this.jpa = jpa;
        this.insumos = insumos;
    }

    /** B-04: una consulta para la pagina de avisos y una sola para los nombres de insumo (sin N+1). */
    @Override
    public Pagina<AvisoInsumo> buscar(boolean soloActivos, Paginacion paginacion) {
        Page<AvisoInsumoEntity> pagina = jpa.buscar(soloActivos, PageRequest.of(paginacion.pagina(),
                paginacion.tamano(), Sort.by(Sort.Direction.DESC, "creadoEn", "id")));
        Set<Long> insumoIds = pagina.getContent().stream().map(AvisoInsumoEntity::getInsumoId)
                .collect(Collectors.toSet());
        Map<Long, String> nombres = insumoIds.isEmpty() ? Map.of()
                : insumos.findAllById(insumoIds).stream()
                        .collect(Collectors.toMap(InsumoEntity::getId, InsumoEntity::getNombre));
        return new Pagina<>(
                pagina.getContent().stream().map(e -> e.aDominio(nombres.get(e.getInsumoId()))).toList(),
                paginacion.pagina(), paginacion.tamano(), pagina.getTotalElements());
    }

    @Override
    public Optional<AvisoInsumo> buscarPorId(Long id) {
        return jpa.findById(id).map(e -> e.aDominio(
                insumos.findById(e.getInsumoId()).map(InsumoEntity::getNombre).orElse(null)));
    }

    /**
     * {@code UPDATE ... WHERE id = ? AND estado = ?}: si dos pantallas de cocina avanzan el mismo aviso a la vez,
     * PostgreSQL hace esperar al segundo UPDATE, reevalua el WHERE con el estado ya confirmado y no toca filas.
     * La tabla no tiene columna de version: el propio estado hace de version (solo avanza).
     */
    @Override
    public boolean actualizarEstado(AvisoInsumo aviso, EstadoAviso estadoLeido) {
        return jpa.cambiarEstado(aviso.getId(), estadoLeido, aviso.getEstado(), aviso.getPreparandoEn(),
                aviso.getListoEn()) == 1;
    }

    @Override
    public Optional<AvisoInsumo> buscarNoListoDe(Long insumoId) {
        return jpa.findFirstByInsumoIdAndEstadoNot(insumoId, EstadoAviso.LISTO).map(e -> e.aDominio(
                insumos.findById(insumoId).map(InsumoEntity::getNombre).orElse(null)));
    }

    @Override
    public boolean escalar(AvisoInsumo aviso, Prioridad prioridadLeida) {
        return jpa.cambiarPrioridad(aviso.getId(), prioridadLeida, aviso.getPrioridad(), EstadoAviso.LISTO) == 1;
    }

    /**
     * saveAndFlush: la carrera de dos mozos avisando el mismo insumo (los dos pasaron el chequeo previo) choca
     * aqui con {@value #INDICE_AVISO_PENDIENTE} y se vuelve 409 AVISO_YA_PENDIENTE (RN-15; reintentar con mayor
     * prioridad lo escala, RN-19). Cualquier otra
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
