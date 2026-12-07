package pe.cevicherialourdes.identidad.application.usecase;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import pe.cevicherialourdes.identidad.domain.port.in.ConsultarCredencialesUseCase;
import pe.cevicherialourdes.identidad.domain.port.out.UsuarioRepositorio;

/** Sin cache: desactivar o cambiar el PIN corta el acceso en el siguiente request. */
@Service
public class ConsultarCredencialesService implements ConsultarCredencialesUseCase {

    private final UsuarioRepositorio usuarios;

    public ConsultarCredencialesService(UsuarioRepositorio usuarios) {
        this.usuarios = usuarios;
    }

    @Override
    @Transactional(readOnly = true)
    public boolean vigentes(long usuarioId, long version) {
        return usuarios.buscarPorId(usuarioId).map(u -> u.credencialesVigentes(version)).orElse(false);
    }
}
