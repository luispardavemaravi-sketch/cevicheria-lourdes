package pe.cevicherialourdes.identidad.application.usecase;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import pe.cevicherialourdes.identidad.domain.model.Pin;
import pe.cevicherialourdes.identidad.domain.model.Usuario;
import pe.cevicherialourdes.identidad.domain.port.in.GestionarUsuariosUseCase;
import pe.cevicherialourdes.identidad.domain.port.out.CodificadorPin;
import pe.cevicherialourdes.identidad.domain.port.out.UsuarioRepositorio;
import pe.cevicherialourdes.shared.domain.exception.ConflictoNegocioException;
import pe.cevicherialourdes.shared.domain.exception.RecursoNoEncontradoException;
import pe.cevicherialourdes.shared.domain.model.Pagina;
import pe.cevicherialourdes.shared.domain.model.Paginacion;

@Service
public class GestionarUsuariosService implements GestionarUsuariosUseCase {

    private static final Logger log = LoggerFactory.getLogger(GestionarUsuariosService.class);

    private final UsuarioRepositorio usuarios;
    private final CodificadorPin codificador;

    public GestionarUsuariosService(UsuarioRepositorio usuarios, CodificadorPin codificador) {
        this.usuarios = usuarios;
        this.codificador = codificador;
    }

    @Override
    @Transactional(readOnly = true)
    public Pagina<Usuario> listar(Paginacion paginacion) {
        return usuarios.listar(paginacion);
    }

    @Override
    @Transactional
    public Usuario crear(NuevoUsuario nuevo) {
        Pin pin = Pin.de(nuevo.pin());
        Usuario usuario = Usuario.nuevo(nuevo.nombre(), nuevo.username(), codificador.codificar(pin), nuevo.rol());
        if (usuarios.existeUsername(usuario.getUsername())) {
            throw new ConflictoNegocioException("USUARIO_DUPLICADO", "Ya existe el usuario " + usuario.getUsername());
        }
        Usuario guardado = usuarios.guardar(usuario);
        log.info("Usuario {} creado ({})", guardado.getId(), guardado.getRol());
        return guardado;
    }

    /**
     * Orden de bloqueos fijo: primero los ADMIN activos (por id), despues el usuario. Asi dos ADMIN que se
     * desactivan a la vez no terminan los dos fuera (el segundo cuenta de nuevo y recibe 409 ULTIMO_ADMIN).
     */
    @Override
    @Transactional
    public Usuario actualizar(Long id, CambiosUsuario cambios) {
        String nuevoPinHash = cambios.pin() == null ? null : codificador.codificar(Pin.de(cambios.pin()));
        long adminsActivos = usuarios.bloquearAdminsActivos();
        Usuario usuario = usuarios.buscarParaActualizar(id)
                .orElseThrow(() -> new RecursoNoEncontradoException("USUARIO_NO_ENCONTRADO",
                        "El usuario " + id + " no existe"));
        boolean revoco = usuario.actualizar(cambios.activo(), nuevoPinHash, cambios.rol(), adminsActivos);
        Usuario guardado = usuarios.guardar(usuario);
        // Sin PIN ni hash en el log (regla 12).
        log.info("Usuario {} actualizado (activo={}, rol={}, pinCambiado={}, tokensRevocados={})", id,
                guardado.isActivo(), guardado.getRol(), cambios.pin() != null, revoco);
        return guardado;
    }
}
