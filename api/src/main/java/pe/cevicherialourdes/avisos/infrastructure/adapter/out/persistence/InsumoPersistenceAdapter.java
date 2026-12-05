package pe.cevicherialourdes.avisos.infrastructure.adapter.out.persistence;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;

import org.hibernate.exception.ConstraintViolationException;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Component;

import pe.cevicherialourdes.avisos.domain.model.Insumo;
import pe.cevicherialourdes.avisos.domain.model.ListaDeInsumos;
import pe.cevicherialourdes.avisos.domain.port.out.InsumoRepositorio;
import pe.cevicherialourdes.shared.domain.exception.ConflictoNegocioException;
import pe.cevicherialourdes.shared.domain.model.Pagina;
import pe.cevicherialourdes.shared.domain.model.Paginacion;

@Component
class InsumoPersistenceAdapter implements InsumoRepositorio {

    /** V1 (UNIQUE sensible a mayusculas) y V7 (lower(nombre)). */
    static final Set<String> INDICES_NOMBRE = Set.of("insumo_nombre_key", "ux_insumo_nombre_ci");
    private static final Sort POR_ORDEN = Sort.by("orden", "id");

    private final InsumoJpaRepository jpa;

    InsumoPersistenceAdapter(InsumoJpaRepository jpa) {
        this.jpa = jpa;
    }

    @Override
    public Optional<Insumo> buscarPorId(Long id) {
        return jpa.findById(id).map(InsumoEntity::aDominio);
    }

    @Override
    public Pagina<Insumo> listar(boolean incluirInactivos, Paginacion paginacion) {
        PageRequest pagina = PageRequest.of(paginacion.pagina(), paginacion.tamano(), POR_ORDEN);
        Page<InsumoEntity> r = incluirInactivos ? jpa.findAll(pagina) : jpa.findByActivoTrue(pagina);
        return new Pagina<>(r.map(InsumoEntity::aDominio).getContent(), paginacion.pagina(), paginacion.tamano(),
                r.getTotalElements());
    }

    @Override
    public List<Insumo> todos() {
        return jpa.findAll(PageRequest.of(0, ListaDeInsumos.MAXIMO + 1, POR_ORDEN)).map(InsumoEntity::aDominio)
                .getContent();
    }

    /**
     * Dos fases para que un intercambio de nombres en el mismo PUT ("A"->"B" y "B"->"A") no choque con el
     * indice unico: primero los renombrados toman un nombre temporal y se hace flush; luego se aplican los
     * definitivos. Todo en la transaccion del caso de uso.
     */
    @Override
    public List<Insumo> guardarTodos(List<Insumo> insumos) {
        try {
            Map<Long, InsumoEntity> existentes = jpa.findAllById(insumos.stream().map(Insumo::getId)
                            .filter(id -> id != null).toList()).stream()
                    .collect(Collectors.toMap(InsumoEntity::getId, Function.identity()));
            boolean renombrados = false;
            for (Insumo i : insumos) {
                InsumoEntity e = i.getId() == null ? null : existentes.get(i.getId());
                if (e != null && !e.getNombre().equals(i.getNombre())) {
                    e.renombrarTemporal();
                    renombrados = true;
                }
            }
            if (renombrados) {
                jpa.flush();
            }
            List<InsumoEntity> guardadas = new ArrayList<>(insumos.size());
            for (Insumo i : insumos) {
                InsumoEntity e = i.getId() == null ? InsumoEntity.nueva(i) : existentes.get(i.getId());
                e.aplicar(i);
                guardadas.add(jpa.save(e));
            }
            jpa.flush();
            return guardadas.stream().map(InsumoEntity::aDominio).toList();
        } catch (DataIntegrityViolationException ex) {
            if (INDICES_NOMBRE.contains(nombreDeConstraint(ex))) {
                throw new ConflictoNegocioException("INSUMO_DUPLICADO",
                        "Otro insumo ya tiene uno de esos nombres (no se distinguen mayusculas)");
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
