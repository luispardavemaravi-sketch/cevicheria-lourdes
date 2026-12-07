package pe.cevicherialourdes.identidad.infrastructure.adapter.out.persistence;

import java.util.Optional;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Component;

import pe.cevicherialourdes.identidad.domain.model.Rol;
import pe.cevicherialourdes.identidad.domain.model.Usuario;
import pe.cevicherialourdes.identidad.domain.port.out.UsuarioRepositorio;
import pe.cevicherialourdes.shared.domain.model.Pagina;
import pe.cevicherialourdes.shared.domain.model.Paginacion;

@Component
class UsuarioPersistenceAdapter implements UsuarioRepositorio {

    private static final Sort POR_NOMBRE = Sort.by("nombre", "id");

    private final UsuarioJpaRepository jpa;

    UsuarioPersistenceAdapter(UsuarioJpaRepository jpa) {
        this.jpa = jpa;
    }

    @Override
    public Optional<Usuario> buscarParaLogin(String username) {
        return jpa.buscarPorUsernameBloqueando(username).map(UsuarioEntity::aDominio);
    }

    @Override
    public Optional<Usuario> buscarPorId(Long id) {
        return jpa.findById(id).map(UsuarioEntity::aDominio);
    }

    @Override
    public Optional<Usuario> buscarParaActualizar(Long id) {
        return jpa.buscarPorIdBloqueando(id).map(UsuarioEntity::aDominio);
    }

    @Override
    public long bloquearAdminsActivos() {
        return jpa.activosConRolBloqueando(Rol.ADMIN).size();
    }

    @Override
    public boolean existeUsername(String username) {
        return jpa.existsByUsername(username);
    }

    @Override
    public boolean existeConRol(Rol rol) {
        return jpa.existsByRol(rol);
    }

    @Override
    public Pagina<Usuario> listar(Paginacion paginacion) {
        Page<UsuarioEntity> pagina = jpa.findAll(PageRequest.of(paginacion.pagina(), paginacion.tamano(), POR_NOMBRE));
        return new Pagina<>(pagina.map(UsuarioEntity::aDominio).getContent(), paginacion.pagina(),
                paginacion.tamano(), pagina.getTotalElements());
    }

    @Override
    public Usuario guardar(Usuario usuario) {
        return jpa.save(UsuarioEntity.desde(usuario)).aDominio();
    }
}
