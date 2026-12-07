package pe.cevicherialourdes.identidad.domain.model;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.Duration;
import java.time.Instant;

import org.junit.jupiter.api.Test;

import pe.cevicherialourdes.shared.domain.exception.ConflictoNegocioException;
import pe.cevicherialourdes.shared.domain.exception.ReglaNegocioException;

class UsuarioTest {

    private static final Instant AHORA = Instant.parse("2026-11-24T13:00:00Z");

    private Usuario mozo() {
        return Usuario.nuevo("Hijo", "hijo", "$hash", Rol.MOZO);
    }

    private static void fallar(Usuario u, int veces, Instant cuando) {
        for (int i = 0; i < veces; i++) {
            u.registrarFallo(cuando);
        }
    }

    @Test
    void nuevo_normalizaElUsernameAMinusculasSinEspacios() {
        Usuario u = Usuario.nuevo("Mama", "  Mama  ", "$hash", Rol.ADMIN);
        assertThat(u.getUsername()).isEqualTo("mama");
        assertThat(u.isActivo()).isTrue();
        assertThat(u.getIntentosFallidos()).isZero();
        assertThat(u.getBloqueadoHasta()).isNull();
    }

    @Test
    void nuevo_rechazaUsernameConCaracteresInvalidos() {
        assertThatThrownBy(() -> Usuario.nuevo("X", "ma ma", "$hash", Rol.MOZO))
                .isInstanceOf(ReglaNegocioException.class)
                .extracting("codigo").isEqualTo("USERNAME_INVALIDO");
    }

    @Test
    void nuevo_rechazaNombreVacio() {
        assertThatThrownBy(() -> Usuario.nuevo("  ", "hijo", "$hash", Rol.MOZO))
                .isInstanceOf(ReglaNegocioException.class)
                .extracting("codigo").isEqualTo("NOMBRE_INVALIDO");
    }

    @Test
    void cuatroFallosNoBloquean() {
        Usuario u = mozo();
        fallar(u, 4, AHORA);
        assertThat(u.estaBloqueado(AHORA)).isFalse();
        assertThat(u.getIntentosFallidos()).isEqualTo(4);
    }

    @Test
    void elQuintoFalloSeguidoBloqueaCincoMinutos() {
        Usuario u = mozo();
        fallar(u, 5, AHORA);
        assertThat(u.estaBloqueado(AHORA)).isTrue();
        assertThat(u.estaBloqueado(AHORA.plus(Duration.ofMinutes(5)).minusSeconds(1))).isTrue();
        assertThat(u.estaBloqueado(AHORA.plus(Duration.ofMinutes(5)))).isFalse();
        assertThat(u.getBloqueadoHasta()).isEqualTo(AHORA.plus(Duration.ofMinutes(5)));
    }

    @Test
    void unAccesoExitosoReiniciaElConteo_losFallosDebenSerSeguidos() {
        Usuario u = mozo();
        fallar(u, 4, AHORA);
        u.registrarAccesoExitoso();
        u.registrarFallo(AHORA);
        assertThat(u.getIntentosFallidos()).isEqualTo(1);
        assertThat(u.estaBloqueado(AHORA)).isFalse();
    }

    @Test
    void trasVencerElBloqueo_seVuelveAContarDesdeCero() {
        Usuario u = mozo();
        fallar(u, 5, AHORA);
        Instant despues = AHORA.plus(Duration.ofMinutes(6));
        u.registrarFallo(despues);
        assertThat(u.estaBloqueado(despues)).isFalse();
        assertThat(u.getIntentosFallidos()).isEqualTo(1);
    }

    @Test
    void noSeRegistranFallosMientrasEstaBloqueado() {
        Usuario u = mozo();
        fallar(u, 5, AHORA);
        assertThatThrownBy(() -> u.registrarFallo(AHORA.plusSeconds(10)))
                .isInstanceOf(IllegalStateException.class);
    }

    @Test
    void minutosRestantesDeBloqueo_redondeaHaciaArriba() {
        Usuario u = mozo();
        fallar(u, 5, AHORA);
        assertThat(u.minutosRestantesDeBloqueo(AHORA)).isEqualTo(5);
        assertThat(u.minutosRestantesDeBloqueo(AHORA.plusSeconds(61))).isEqualTo(4);
        assertThat(u.minutosRestantesDeBloqueo(AHORA.plusSeconds(299))).isEqualTo(1);
    }

    // ---- HU-02 / issue #10 -----------------------------------------------------------------------

    private static Usuario existente(Rol rol, boolean activo, long version) {
        return Usuario.reconstituir(5L, "Hijo", "hijo", "$hash", rol, activo, 0, null, version);
    }

    @Test
    void desactivar_revocaLosTokens_hu02() {
        Usuario u = existente(Rol.MOZO, true, 3);

        assertThat(u.actualizar(false, null, null, 1)).isTrue();

        assertThat(u.isActivo()).isFalse();
        assertThat(u.getVersionCredenciales()).isEqualTo(4);
        assertThat(u.credencialesVigentes(3)).as("el token anterior").isFalse();
        assertThat(u.credencialesVigentes(4)).as("inactivo: ningun token vale").isFalse();
    }

    @Test
    void cambiarPin_revocaYLevantaElBloqueo() {
        Usuario u = existente(Rol.MOZO, true, 0);
        fallar(u, Usuario.MAX_INTENTOS_FALLIDOS, AHORA);
        assertThat(u.estaBloqueado(AHORA)).isTrue();

        assertThat(u.actualizar(null, "$nuevo", null, 1)).isTrue();

        assertThat(u.getPinHash()).isEqualTo("$nuevo");
        assertThat(u.getVersionCredenciales()).isEqualTo(1);
        assertThat(u.estaBloqueado(AHORA)).isFalse();
        assertThat(u.credencialesVigentes(0)).isFalse();
        assertThat(u.credencialesVigentes(1)).isTrue();
    }

    @Test
    void cambiarRol_revoca_porqueElTokenLlevaElRolViejo() {
        Usuario u = existente(Rol.MOZO, true, 0);

        assertThat(u.actualizar(null, null, Rol.COCINA, 1)).isTrue();

        assertThat(u.getRol()).isEqualTo(Rol.COCINA);
        assertThat(u.getVersionCredenciales()).isEqualTo(1);
    }

    @Test
    void reactivar_oNoCambiarNada_noIncrementaLaVersion() {
        Usuario inactivo = existente(Rol.MOZO, false, 2);
        assertThat(inactivo.actualizar(true, null, Rol.MOZO, 1)).isFalse();
        assertThat(inactivo.isActivo()).isTrue();
        assertThat(inactivo.getVersionCredenciales()).as("los tokens viejos murieron al desactivar").isEqualTo(2);

        Usuario activo = existente(Rol.COCINA, true, 2);
        assertThat(activo.actualizar(true, null, Rol.COCINA, 1)).isFalse();
        assertThat(activo.getVersionCredenciales()).isEqualTo(2);
    }

    @Test
    void ultimoAdmin_noSeDesactivaNiPierdeElRol_409_sinCambiarNada() {
        Usuario admin = existente(Rol.ADMIN, true, 0);

        assertThatThrownBy(() -> admin.actualizar(false, null, null, 1))
                .isInstanceOf(ConflictoNegocioException.class)
                .hasFieldOrPropertyWithValue("codigo", "ULTIMO_ADMIN");
        assertThatThrownBy(() -> admin.actualizar(null, "$nuevo", Rol.MOZO, 1))
                .hasFieldOrPropertyWithValue("codigo", "ULTIMO_ADMIN");

        assertThat(admin.isActivo()).isTrue();
        assertThat(admin.getRol()).isEqualTo(Rol.ADMIN);
        assertThat(admin.getPinHash()).as("ni el PIN que venia junto").isEqualTo("$hash");
        assertThat(admin.getVersionCredenciales()).isZero();
    }

    @Test
    void ultimoAdmin_siPuedeCambiarSuPin_oSeguirSiendoAdmin() {
        Usuario admin = existente(Rol.ADMIN, true, 0);

        assertThat(admin.actualizar(true, "$nuevo", Rol.ADMIN, 1)).isTrue();
        assertThat(admin.getVersionCredenciales()).isEqualTo(1);
    }

    @Test
    void conOtroAdminActivo_siSeDesactiva() {
        Usuario admin = existente(Rol.ADMIN, true, 0);

        admin.actualizar(false, null, null, 2);

        assertThat(admin.isActivo()).isFalse();
    }

    @Test
    void adminYaInactivo_noCuentaComoUltimo() {
        Usuario inactivo = existente(Rol.ADMIN, false, 1);

        inactivo.actualizar(null, null, Rol.MOZO, 0);

        assertThat(inactivo.getRol()).isEqualTo(Rol.MOZO);
    }
}
