package pe.cevicherialourdes.gastos.infrastructure.adapter.out.persistence;

import org.springframework.data.jpa.repository.JpaRepository;

public interface GastoJpaRepository extends JpaRepository<GastoEntity, Long> {
}
