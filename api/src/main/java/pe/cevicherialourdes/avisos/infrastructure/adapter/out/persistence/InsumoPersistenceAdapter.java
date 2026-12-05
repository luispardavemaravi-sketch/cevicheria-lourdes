package pe.cevicherialourdes.avisos.infrastructure.adapter.out.persistence;

import java.util.Optional;

import org.springframework.stereotype.Component;

import pe.cevicherialourdes.avisos.domain.model.Insumo;
import pe.cevicherialourdes.avisos.domain.port.out.InsumoRepositorio;

@Component
class InsumoPersistenceAdapter implements InsumoRepositorio {

    private final InsumoJpaRepository jpa;

    InsumoPersistenceAdapter(InsumoJpaRepository jpa) {
        this.jpa = jpa;
    }

    @Override
    public Optional<Insumo> buscarPorId(Long id) {
        return jpa.findById(id).map(InsumoEntity::aDominio);
    }
}
