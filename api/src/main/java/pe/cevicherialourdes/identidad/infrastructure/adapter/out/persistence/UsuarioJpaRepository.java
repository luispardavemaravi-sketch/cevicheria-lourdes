package pe.cevicherialourdes.identidad.infrastructure.adapter.out.persistence;

import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;

import jakarta.persistence.LockModeType;

import pe.cevicherialourdes.identidad.domain.model.Rol;

interface UsuarioJpaRepository extends JpaRepository<UsuarioEntity, Long> {

    /** SELECT ... FOR UPDATE. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select u from UsuarioEntity u where u.username = :username")
    Optional<UsuarioEntity> buscarPorUsernameBloqueando(String username);

    /** SELECT ... FOR UPDATE. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select u from UsuarioEntity u where u.id = :id")
    Optional<UsuarioEntity> buscarPorIdBloqueando(Long id);

    /** SELECT ... FOR UPDATE, en orden de id. Son pocas filas (los ADMIN). */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select u from UsuarioEntity u where u.rol = :rol and u.activo = true order by u.id")
    List<UsuarioEntity> activosConRolBloqueando(Rol rol);

    boolean existsByUsername(String username);

    boolean existsByRol(Rol rol);
}
