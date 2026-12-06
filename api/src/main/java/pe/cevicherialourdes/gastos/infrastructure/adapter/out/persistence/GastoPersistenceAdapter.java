package pe.cevicherialourdes.gastos.infrastructure.adapter.out.persistence;

import org.springframework.stereotype.Component;

import pe.cevicherialourdes.gastos.domain.model.Gasto;
import pe.cevicherialourdes.gastos.domain.port.out.GastoRepositorio;

@Component
class GastoPersistenceAdapter implements GastoRepositorio {

    private final GastoJpaRepository jpa;

    GastoPersistenceAdapter(GastoJpaRepository jpa) {
        this.jpa = jpa;
    }

    @Override
    public Gasto guardar(Gasto nuevo) {
        return jpa.save(GastoEntity.nuevo(nuevo)).aDominio();
    }
}
