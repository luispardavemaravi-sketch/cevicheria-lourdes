package pe.cevicherialourdes.caja.infrastructure.adapter.out.persistence;

import java.time.LocalDate;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;

import jakarta.persistence.LockModeType;

public interface CajaJpaRepository extends JpaRepository<CajaEntity, Long> {

    Optional<CajaEntity> findByFecha(LocalDate fecha);

    /** SELECT ... FOR SHARE (PostgreSQL). */
    @Lock(LockModeType.PESSIMISTIC_READ)
    @Query("select c from CajaEntity c where c.fecha = :fecha")
    Optional<CajaEntity> buscarPorFechaCompartida(LocalDate fecha);

    /** SELECT ... FOR UPDATE. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select c from CajaEntity c where c.id = :id")
    Optional<CajaEntity> buscarPorIdExclusiva(Long id);
}
