package pe.cevicherialourdes.caja.infrastructure.adapter.out.persistence;

import java.time.LocalDate;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;

public interface CajaJpaRepository extends JpaRepository<CajaEntity, Long> {

    Optional<CajaEntity> findByFecha(LocalDate fecha);
}
