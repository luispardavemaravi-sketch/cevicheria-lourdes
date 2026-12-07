package pe.cevicherialourdes.identidad.application.usecase;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.when;

import java.util.Optional;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import pe.cevicherialourdes.identidad.domain.model.Rol;
import pe.cevicherialourdes.identidad.domain.model.Usuario;
import pe.cevicherialourdes.identidad.domain.port.out.UsuarioRepositorio;

/** Issue #10. */
@ExtendWith(MockitoExtension.class)
class ConsultarCredencialesServiceTest {

    @Mock UsuarioRepositorio usuarios;

    private static Usuario usuario(boolean activo, long version) {
        return Usuario.reconstituir(5L, "Hijo", "hijo", "$hash", Rol.MOZO, activo, 0, null, version);
    }

    @Test
    void vigentes_soloSiActivoYMismaVersion() {
        ConsultarCredencialesService servicio = new ConsultarCredencialesService(usuarios);
        when(usuarios.buscarPorId(5L)).thenReturn(Optional.of(usuario(true, 2)));
        when(usuarios.buscarPorId(6L)).thenReturn(Optional.of(usuario(false, 2)));
        when(usuarios.buscarPorId(7L)).thenReturn(Optional.empty());

        assertThat(servicio.vigentes(5L, 2)).isTrue();
        assertThat(servicio.vigentes(5L, 1)).as("token anterior al cambio de PIN").isFalse();
        assertThat(servicio.vigentes(6L, 2)).as("desactivado").isFalse();
        assertThat(servicio.vigentes(7L, 0)).as("no existe").isFalse();
    }
}
