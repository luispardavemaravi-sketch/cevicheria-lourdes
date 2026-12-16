package pe.cevicherialourdes.gastos.infrastructure.adapter.out.persistence;

import java.time.YearMonth;
import java.util.Optional;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Component;

import pe.cevicherialourdes.gastos.domain.model.Gasto;
import pe.cevicherialourdes.gastos.domain.model.TipoGasto;
import pe.cevicherialourdes.gastos.domain.port.out.GastoRepositorio;
import pe.cevicherialourdes.shared.domain.model.Pagina;
import pe.cevicherialourdes.shared.domain.model.Paginacion;

@Component
class GastoPersistenceAdapter implements GastoRepositorio {

    private static final Sort ORDEN_RECIENTE = Sort.by(
            Sort.Order.desc("registradoEn"),
            Sort.Order.desc("id"));

    private final GastoJpaRepository jpa;

    GastoPersistenceAdapter(GastoJpaRepository jpa) {
        this.jpa = jpa;
    }

    @Override
    public Gasto guardar(Gasto gasto) {
        return jpa.saveAndFlush(GastoEntity.desde(gasto)).aDominio();
    }

    @Override
    public Optional<Gasto> buscarPorId(Long id) {
        return jpa.findById(id).map(GastoEntity::aDominio);
    }

    @Override
    public Pagina<Gasto> listar(YearMonth mes, TipoGasto tipo, boolean incluirAnulados, Paginacion paginacion) {
        Page<GastoEntity> pagina = jpa.buscar(mes.toString(), tipo, incluirAnulados,
                PageRequest.of(paginacion.pagina(), paginacion.tamano(), ORDEN_RECIENTE));
        return new Pagina<>(pagina.getContent().stream().map(GastoEntity::aDominio).toList(),
                paginacion.pagina(), paginacion.tamano(), pagina.getTotalElements());
    }
}
