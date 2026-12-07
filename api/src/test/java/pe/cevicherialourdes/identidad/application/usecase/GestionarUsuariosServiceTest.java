package pe.cevicherialourdes.identidad.application.usecase;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import java.util.List;
import java.util.Optional;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InOrder;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import pe.cevicherialourdes.identidad.domain.model.Pin;
import pe.cevicherialourdes.identidad.domain.model.Rol;
import pe.cevicherialourdes.identidad.domain.model.Usuario;
import pe.cevicherialourdes.identidad.domain.port.in.GestionarUsuariosUseCase.CambiosUsuario;
import pe.cevicherialourdes.identidad.domain.port.in.GestionarUsuariosUseCase.NuevoUsuario;
import pe.cevicherialourdes.identidad.domain.port.out.CodificadorPin;
import pe.cevicherialourdes.identidad.domain.port.out.UsuarioRepositorio;
import pe.cevicherialourdes.shared.domain.exception.ConflictoNegocioException;
import pe.cevicherialourdes.shared.domain.exception.RecursoNoEncontradoException;
import pe.cevicherialourdes.shared.domain.model.Pagina;
import pe.cevicherialourdes.shared.domain.model.Paginacion;

@ExtendWith(MockitoExtension.class)
class GestionarUsuariosServiceTest {

    @Mock UsuarioRepositorio usuarios;
    @Mock CodificadorPin codificador;

    private GestionarUsuariosService servicio() {
        return new GestionarUsuariosService(usuarios, codificador);
    }

    private static Usuario existente(Rol rol, boolean activo) {
        return Usuario.reconstituir(5L, "Hijo", "hijo", "$hash", rol, activo, 0, null, 0);
    }

    @Test
    void crear_cifraElPin_yNormalizaElUsername_hu02() {
        when(codificador.codificar(new Pin("4826"))).thenReturn("$bcrypt");
        when(usuarios.existeUsername("diego")).thenReturn(false);
        when(usuarios.guardar(any())).thenAnswer(i -> i.getArgument(0));

        Usuario creado = servicio().crear(new NuevoUsuario("Diego", " Diego ", "4826", Rol.MOZO));

        assertThat(creado.getUsername()).isEqualTo("diego");
        assertThat(creado.getPinHash()).isEqualTo("$bcrypt");
        assertThat(creado.isActivo()).isTrue();
        assertThat(creado.getVersionCredenciales()).isZero();
    }

    @Test
    void crear_usernameRepetido_409_sinGuardar() {
        when(codificador.codificar(any())).thenReturn("$bcrypt");
        when(usuarios.existeUsername("diego")).thenReturn(true);

        assertThatThrownBy(() -> servicio().crear(new NuevoUsuario("Diego", "diego", "4826", Rol.MOZO)))
                .isInstanceOf(ConflictoNegocioException.class)
                .hasFieldOrPropertyWithValue("codigo", "USUARIO_DUPLICADO");
        verify(usuarios, never()).guardar(any());
    }

    @Test
    void crear_pinInvalido_422_sinCifrar() {
        assertThatThrownBy(() -> servicio().crear(new NuevoUsuario("Diego", "diego", "12a4", Rol.MOZO)))
                .hasFieldOrPropertyWithValue("codigo", "PIN_INVALIDO");
        verifyNoInteractions(codificador, usuarios);
    }

    @Test
    void actualizar_bloqueaLosAdminsAntesQueAlUsuario_yGuarda() {
        when(usuarios.bloquearAdminsActivos()).thenReturn(1L);
        when(usuarios.buscarParaActualizar(5L)).thenReturn(Optional.of(existente(Rol.MOZO, true)));
        when(usuarios.guardar(any())).thenAnswer(i -> i.getArgument(0));

        Usuario r = servicio().actualizar(5L, new CambiosUsuario(false, null, null));

        assertThat(r.isActivo()).isFalse();
        assertThat(r.getVersionCredenciales()).isEqualTo(1);
        InOrder orden = inOrder(usuarios);
        orden.verify(usuarios).bloquearAdminsActivos();
        orden.verify(usuarios).buscarParaActualizar(5L);
        orden.verify(usuarios).guardar(r);
    }

    @Test
    void actualizar_cambiarPin_guardaElHashNuevo() {
        when(codificador.codificar(new Pin("9173"))).thenReturn("$nuevo");
        when(usuarios.bloquearAdminsActivos()).thenReturn(1L);
        when(usuarios.buscarParaActualizar(5L)).thenReturn(Optional.of(existente(Rol.COCINA, true)));
        when(usuarios.guardar(any())).thenAnswer(i -> i.getArgument(0));

        servicio().actualizar(5L, new CambiosUsuario(null, "9173", null));

        ArgumentCaptor<Usuario> guardado = ArgumentCaptor.forClass(Usuario.class);
        verify(usuarios).guardar(guardado.capture());
        assertThat(guardado.getValue().getPinHash()).isEqualTo("$nuevo");
        assertThat(guardado.getValue().getVersionCredenciales()).isEqualTo(1);
    }

    @Test
    void actualizar_ultimoAdmin_409_sinGuardar() {
        when(usuarios.bloquearAdminsActivos()).thenReturn(1L);
        when(usuarios.buscarParaActualizar(5L)).thenReturn(Optional.of(existente(Rol.ADMIN, true)));

        assertThatThrownBy(() -> servicio().actualizar(5L, new CambiosUsuario(false, null, null)))
                .hasFieldOrPropertyWithValue("codigo", "ULTIMO_ADMIN");
        verify(usuarios, never()).guardar(any());
    }

    @Test
    void actualizar_inexistente_404() {
        when(usuarios.buscarParaActualizar(99L)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> servicio().actualizar(99L, new CambiosUsuario(false, null, null)))
                .isInstanceOf(RecursoNoEncontradoException.class)
                .hasFieldOrPropertyWithValue("codigo", "USUARIO_NO_ENCONTRADO");
        verify(usuarios, never()).guardar(any());
    }

    @Test
    void listar_delegaLaPaginacion() {
        Pagina<Usuario> pagina = new Pagina<>(List.of(existente(Rol.MOZO, true)), 0, 50, 1);
        when(usuarios.listar(new Paginacion(0, 50))).thenReturn(pagina);

        assertThat(servicio().listar(new Paginacion(0, 50))).isSameAs(pagina);
    }

    @Test
    void elPinNuncaApareceEnElToStringDeLosComandos() {
        assertThat(new NuevoUsuario("Diego", "diego", "4826", Rol.MOZO).toString()).doesNotContain("4826");
        assertThat(new CambiosUsuario(null, "9173", null).toString()).doesNotContain("9173");
    }
}
