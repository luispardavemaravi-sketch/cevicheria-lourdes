package pe.cevicherialourdes.identidad;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import java.util.Map;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.oauth2.jwt.JwtDecoder;

import pe.cevicherialourdes.support.IntegracionBase;

/** HU-02 e issue #10 contra PostgreSQL real: la revocacion de tokens y el ultimo ADMIN. */
@SuppressWarnings({"rawtypes", "unchecked"})
class UsuariosIT extends IntegracionBase {

    private static final String URL = "/api/v1/usuarios";

    @Autowired JwtDecoder jwtDecoder;

    private ResponseEntity<Map> actualizar(String token, long id, Map<String, Object> cambios) {
        return llamar(HttpMethod.PATCH, URL + "/" + id, token, cambios, Map.class);
    }

    private HttpStatus probar(String token) {
        return (HttpStatus) llamar(HttpMethod.GET, "/api/v1/productos", token, null, Map.class).getStatusCode();
    }

    private long version(long id) {
        return jdbc.queryForObject("SELECT version_credenciales FROM usuario WHERE id = ?", Long.class, id);
    }

    private String username(long id) {
        return jdbc.queryForObject("SELECT username FROM usuario WHERE id = ?", String.class, id);
    }

    @Test
    void tokenEmitido_seDesactivaElUsuario_elMismoToken401_issue10() {
        String token = tokenDe("MOZO");
        long id = usuarioDe(token);
        assertThat(probar(token)).isEqualTo(HttpStatus.OK);

        ResponseEntity<Map> r = actualizar(tokenAdmin(), id, Map.of("activo", false));

        assertThat(r.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(r.getBody()).containsEntry("activo", false);
        assertThat(version(id)).isEqualTo(1);
        ResponseEntity<Map> mismo = llamar(HttpMethod.GET, "/api/v1/productos", token, null, Map.class);
        assertThat(mismo.getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
        assertThat(mismo.getBody()).containsEntry("code", "NO_AUTENTICADO");
        assertThat(token(username(id), "1357")).as("tampoco puede volver a entrar").isNull();
    }

    @Test
    void reactivar_elTokenViejoSigueMuerto_peroPuedeVolverAEntrar() {
        String viejo = tokenDe("COCINA");
        long id = usuarioDe(viejo);
        actualizar(tokenAdmin(), id, Map.of("activo", false));

        assertThat(actualizar(tokenAdmin(), id, Map.of("activo", true)).getStatusCode()).isEqualTo(HttpStatus.OK);

        assertThat(probar(viejo)).isEqualTo(HttpStatus.UNAUTHORIZED);
        String nuevo = token(username(id), "1357");
        assertThat(jwtDecoder.decode(nuevo).getClaims()).containsEntry("ver", 1L);
        assertThat(probar(nuevo)).isEqualTo(HttpStatus.OK);
    }

    @Test
    void cambiarPin_revocaElTokenViejo_ySoloValeElPinNuevo() {
        String viejo = tokenDe("MOZO");
        long id = usuarioDe(viejo);

        assertThat(actualizar(tokenAdmin(), id, Map.of("pin", "8642")).getStatusCode()).isEqualTo(HttpStatus.OK);

        assertThat(probar(viejo)).isEqualTo(HttpStatus.UNAUTHORIZED);
        assertThat(token(username(id), "1357")).isNull();
        assertThat(probar(token(username(id), "8642"))).isEqualTo(HttpStatus.OK);
        assertThat(jdbc.queryForObject("SELECT pin_hash FROM usuario WHERE id = ?", String.class, id))
                .startsWith("$2").doesNotContain("8642");
    }

    @Test
    void cambiarRol_revoca_yElNuevoTokenLlevaElRolNuevo() {
        String viejo = tokenDe("MOZO");
        long id = usuarioDe(viejo);

        actualizar(tokenAdmin(), id, Map.of("rol", "COCINA"));

        assertThat(probar(viejo)).isEqualTo(HttpStatus.UNAUTHORIZED);
        String nuevo = token(username(id), "1357");
        assertThat(jwtDecoder.decode(nuevo).getClaims()).containsEntry("rol", "COCINA");
        assertThat(llamar(HttpMethod.GET, "/api/v1/cocina/cola", nuevo, null, Map.class).getStatusCode())
                .isEqualTo(HttpStatus.OK);
    }

    @Test
    void crear_yEntrar_conVer0_hu02() {
        String usuario = "it" + unico("").strip().replace(" ", "");
        ResponseEntity<Map> creado = llamar(HttpMethod.POST, URL, tokenAdmin(),
                Map.of("nombre", "Diego", "username", usuario.toUpperCase(), "pin", "4826", "rol", "MOZO"), Map.class);

        assertThat(creado.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        assertThat(creado.getHeaders().getLocation().getPath()).isEqualTo(URL + "/" + creado.getBody().get("id"));
        assertThat(creado.getBody()).containsEntry("username", usuario.toLowerCase()).doesNotContainKey("pinHash");
        String token = token(usuario, "4826");
        assertThat(jwtDecoder.decode(token).getClaims()).containsEntry("ver", 0L);

        ResponseEntity<Map> repetido = llamar(HttpMethod.POST, URL, tokenAdmin(),
                Map.of("nombre", "Otro", "username", usuario, "pin", "1111", "rol", "COCINA"), Map.class);
        assertThat(repetido.getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
        assertThat(repetido.getBody()).containsEntry("code", "USUARIO_DUPLICADO");

        assertThat(llamar(HttpMethod.GET, URL, token, null, Map.class).getStatusCode())
                .as("un MOZO no gestiona usuarios").isEqualTo(HttpStatus.FORBIDDEN);
        List<Map> contenido = (List<Map>) llamar(HttpMethod.GET, URL + "?size=100", tokenAdmin(), null, Map.class)
                .getBody().get("contenido");
        assertThat(contenido).isNotEmpty().allSatisfy(u -> assertThat(u).doesNotContainKey("pinHash"));
    }

    @Test
    void inexistente_404() {
        assertThat(actualizar(tokenAdmin(), 987654321L, Map.of("activo", false)).getBody())
                .containsEntry("code", "USUARIO_NO_ENCONTRADO");
    }

    /**
     * La base es compartida y otras pruebas crean ADMIN: se dejan inactivos un momento todos menos el inicial
     * (sin tocar su version) y se restauran al final.
     */
    private List<Long> dejarSoloAlAdmin(long... quedan) {
        List<Long> otros = jdbc.queryForList("SELECT id FROM usuario WHERE rol = 'ADMIN' AND activo", Long.class)
                .stream().filter(id -> java.util.Arrays.stream(quedan).noneMatch(q -> q == id)).toList();
        otros.forEach(id -> jdbc.update("UPDATE usuario SET activo = FALSE WHERE id = ?", id));
        return otros;
    }

    private void restaurar(List<Long> ids) {
        ids.forEach(id -> jdbc.update("UPDATE usuario SET activo = TRUE WHERE id = ?", id));
    }

    @Test
    void ultimoAdmin_noSeDesactivaNiPierdeElRol_409() {
        String admin = tokenAdmin();
        long id = idAdmin();
        List<Long> apartados = dejarSoloAlAdmin(id);
        try {
            ResponseEntity<Map> desactivar = actualizar(admin, id, Map.of("activo", false));
            assertThat(desactivar.getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
            assertThat(desactivar.getBody()).containsEntry("code", "ULTIMO_ADMIN");
            assertThat(actualizar(admin, id, Map.of("rol", "MOZO")).getBody()).containsEntry("code", "ULTIMO_ADMIN");

            assertThat(jdbc.queryForMap("SELECT rol, activo, version_credenciales FROM usuario WHERE id = ?", id))
                    .containsEntry("rol", "ADMIN").containsEntry("activo", true)
                    .containsEntry("version_credenciales", 0L);
            assertThat(probar(admin)).as("su token sigue valiendo").isEqualTo(HttpStatus.OK);
        } finally {
            restaurar(apartados);
        }
    }

    /**
     * Dos ADMIN se desactivan el uno al otro a la vez. Sin los bloqueos (FOR UPDATE de los ADMIN activos), los dos
     * leerian "hay 2" y el sistema quedaria sin ADMIN. Con ellos, el segundo espera, recuenta y da 409 (o 401 si
     * para entonces su propio token ya fue revocado). Siempre queda exactamente uno.
     */
    @Test
    void dosAdminsSeDesactivanALaVez_siempreQuedaUno() throws Exception {
        String a = tokenDe("ADMIN");
        String b = tokenDe("ADMIN");
        long idA = usuarioDe(a);
        long idB = usuarioDe(b);
        List<Long> apartados = dejarSoloAlAdmin(idA, idB);
        try {
            CountDownLatch salida = new CountDownLatch(1);
            CompletableFuture<ResponseEntity<Map>> aDesactivaB = CompletableFuture.supplyAsync(() -> {
                esperar(salida);
                return actualizar(a, idB, Map.of("activo", false));
            });
            CompletableFuture<ResponseEntity<Map>> bDesactivaA = CompletableFuture.supplyAsync(() -> {
                esperar(salida);
                return actualizar(b, idA, Map.of("activo", false));
            });
            salida.countDown();

            List<Integer> codigos = List.of(aDesactivaB.get(30, TimeUnit.SECONDS).getStatusCode().value(),
                    bDesactivaA.get(30, TimeUnit.SECONDS).getStatusCode().value());

            assertThat(codigos).containsOnlyOnce(200);
            assertThat(codigos).containsAnyOf(409, 401);
            assertThat(jdbc.queryForObject("SELECT count(*) FROM usuario WHERE id IN (?, ?) AND activo",
                    Integer.class, idA, idB)).isEqualTo(1);
        } finally {
            restaurar(apartados);
            jdbc.update("UPDATE usuario SET activo = FALSE WHERE id IN (?, ?)", idA, idB);
        }
    }

    private static void esperar(CountDownLatch salida) {
        try {
            salida.await();
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
        }
    }
}
