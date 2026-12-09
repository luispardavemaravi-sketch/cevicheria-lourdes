package pe.cevicherialourdes.avisos;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;

import pe.cevicherialourdes.support.IntegracionBase;

/**
 * HU-30 contra PostgreSQL real. El PUT reemplaza la lista completa, asi que cada prueba guarda la lista antes y
 * la restaura despues (otras pruebas usan los insumos de V2).
 */
@SuppressWarnings({"rawtypes", "unchecked"})
class InsumosIT extends IntegracionBase {

    private List<Map<String, Object>> antes;
    private String admin;

    @BeforeEach
    void guardarEstado() {
        antes = jdbc.queryForList("SELECT id, nombre, orden, activo FROM insumo ORDER BY id");
        admin = tokenAdmin();
    }

    @AfterEach
    void restaurarEstado() {
        List<Long> ids = antes.stream().map(f -> ((Number) f.get("id")).longValue()).toList();
        jdbc.queryForList("SELECT id FROM insumo", Long.class).stream().filter(id -> !ids.contains(id))
                .forEach(this::borrarInsumo);
        jdbc.update("UPDATE insumo SET nombre = '~restaurando-' || id");
        antes.forEach(f -> jdbc.update("UPDATE insumo SET nombre = ?, orden = ?, activo = ? WHERE id = ?",
                f.get("nombre"), f.get("orden"), f.get("activo"), f.get("id")));
    }

    /** La lista actual, completa y en orden, como la mandaria el frontend. */
    private List<Map<String, Object>> listaActual() {
        List<Map<String, Object>> lista = new ArrayList<>();
        for (Map<String, Object> f : jdbc.queryForList("SELECT id, nombre, activo FROM insumo ORDER BY orden, id")) {
            lista.add(new HashMap<>(Map.of("id", f.get("id"), "nombre", f.get("nombre"), "activo", f.get("activo"))));
        }
        return lista;
    }

    private ResponseEntity<Object> guardar(String token, Object lista) {
        return llamar(HttpMethod.PUT, "/api/v1/insumos", token, lista, Object.class);
    }

    private ResponseEntity<Map> listar(String token, String query) {
        return llamar(HttpMethod.GET, "/api/v1/insumos" + query, token, null, Map.class);
    }

    private static List<String> nombres(ResponseEntity<Map> r) {
        return ((List<Map<String, Object>>) r.getBody().get("contenido")).stream()
                .map(i -> (String) i.get("nombre")).toList();
    }

    // ---- GET ---------------------------------------------------------------------------------

    @Test
    void migracionV13_dejaLosNueveInsumosActivosEnOrden_yConservaInactivos_b05() {
        ResponseEntity<Map> activos = listar(tokenDe("MOZO"), "");

        assertThat(activos.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(nombres(activos)).containsExactly(
                "Ceviche", "Jugo de ceviche", "Pescado de ceviche", "Cancha", "Camote",
                "Chicharrón", "Cebolla", "Fideos", "Arroz con mariscos");
        assertThat((List<Map<String, Object>>) activos.getBody().get("contenido"))
                .extracting(i -> ((Number) i.get("orden")).intValue())
                .containsExactly(1, 2, 3, 4, 5, 6, 7, 8, 9);

        ResponseEntity<Map> todos = listar(admin, "?incluirInactivos=true");
        List<Map<String, Object>> inactivos = ((List<Map<String, Object>>) todos.getBody().get("contenido")).stream()
                .filter(i -> Boolean.FALSE.equals(i.get("activo"))).toList();
        assertThat(inactivos).extracting(i -> (String) i.get("nombre"))
                .contains("Lechuga", "Chaufa", "Parihuela");
    }

    @Test
    void mozoSinParametro_soloActivosOrdenados() {
        jdbc.update("UPDATE insumo SET activo = FALSE WHERE nombre = 'Cancha'");

        ResponseEntity<Map> r = listar(tokenDe("MOZO"), "");

        assertThat(r.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(nombres(r)).doesNotContain("Cancha")
                .startsWith("Ceviche", "Jugo de ceviche", "Pescado de ceviche", "Camote");
    }

    @Test
    void mozoConIncluirInactivos_403() {
        assertThat(listar(tokenDe("MOZO"), "?incluirInactivos=true").getStatusCode())
                .isEqualTo(HttpStatus.FORBIDDEN);
    }

    @Test
    void adminConIncluirInactivos_todos() {
        jdbc.update("UPDATE insumo SET activo = FALSE WHERE nombre = 'Cancha'");

        ResponseEntity<Map> r = listar(admin, "?incluirInactivos=true");

        assertThat(nombres(r)).contains("Cancha");
        assertThat(((Number) r.getBody().get("totalElementos")).intValue()).isEqualTo(antes.size());
    }

    // ---- PUT ---------------------------------------------------------------------------------

    @Test
    void reordenar_elOrdenEsLaPosicion() {
        List<Map<String, Object>> lista = listaActual();
        java.util.Collections.reverse(lista);

        ResponseEntity<Object> r = guardar(admin, lista);

        assertThat(r.getStatusCode()).isEqualTo(HttpStatus.OK);
        List<Map<String, Object>> guardada = (List<Map<String, Object>>) r.getBody();
        assertThat(guardada).extracting(i -> ((Number) i.get("orden")).intValue())
                .containsExactlyElementsOf(java.util.stream.IntStream.rangeClosed(1, lista.size()).boxed().toList());
        assertThat(jdbc.queryForObject("SELECT nombre FROM insumo ORDER BY orden LIMIT 1", String.class))
                .isEqualTo(lista.get(0).get("nombre"));
    }

    @Test
    void desactivar_conAvisoPendiente_seMantieneElAviso() {
        long cebolla = jdbc.queryForObject("SELECT id FROM insumo WHERE nombre = 'Cebolla'", Long.class);
        jdbc.update("DELETE FROM aviso_insumo WHERE insumo_id = ?", cebolla);
        ResponseEntity<Map> aviso = llamar(HttpMethod.POST, "/api/v1/avisos", tokenDe("MOZO"),
                Map.of("insumoId", cebolla, "prioridad", "URGENTE"), Map.class);
        long avisoId = ((Number) aviso.getBody().get("id")).longValue();
        List<Map<String, Object>> lista = listaActual();
        lista.stream().filter(i -> i.get("nombre").equals("Cebolla")).forEach(i -> i.put("activo", false));

        assertThat(guardar(admin, lista).getStatusCode()).isEqualTo(HttpStatus.OK);

        assertThat(jdbc.queryForObject("SELECT activo FROM insumo WHERE id = ?", Boolean.class, cebolla)).isFalse();
        assertThat(jdbc.queryForObject("SELECT estado FROM aviso_insumo WHERE id = ?", String.class, avisoId))
                .as("el aviso no se toca").isEqualTo("PENDIENTE");
        assertThat(nombres(listar(tokenDe("MOZO"), ""))).doesNotContain("Cebolla");
        assertThat(llamar(HttpMethod.PATCH, "/api/v1/avisos/" + avisoId + "/estado", tokenDe("COCINA"),
                Map.of("estado", "PREPARANDO"), Map.class).getStatusCode()).as("cocina lo sigue atendiendo")
                .isEqualTo(HttpStatus.OK);
        assertThat(llamar(HttpMethod.POST, "/api/v1/avisos", tokenDe("MOZO"),
                Map.of("insumoId", cebolla, "prioridad", "NORMAL"), Map.class).getBody())
                .containsEntry("code", "INSUMO_INACTIVO");
        jdbc.update("DELETE FROM aviso_insumo WHERE id = ?", avisoId);
    }

    @Test
    void crear_eIntercambiarNombres() {
        List<Map<String, Object>> lista = listaActual();
        Object primero = lista.get(0).get("nombre");
        lista.get(0).put("nombre", lista.get(1).get("nombre"));
        lista.get(1).put("nombre", primero);
        lista.add(new HashMap<>(Map.of("nombre", "Limón", "activo", true)));

        ResponseEntity<Object> r = guardar(admin, lista);

        assertThat(r.getStatusCode()).isEqualTo(HttpStatus.OK);
        List<Map<String, Object>> guardada = (List<Map<String, Object>>) r.getBody();
        assertThat(guardada.get(0)).containsEntry("nombre", lista.get(0).get("nombre"));
        assertThat(guardada.get(guardada.size() - 1)).containsEntry("nombre", "Limón")
                .containsEntry("orden", guardada.size()).containsKey("id");
        assertThat(jdbc.queryForObject("SELECT count(*) FROM insumo", Integer.class)).isEqualTo(antes.size() + 1);
    }

    @Test
    void listaIncompleta_422() {
        List<Map<String, Object>> lista = listaActual();
        lista.remove(lista.size() - 1);

        ResponseEntity<Object> r = guardar(admin, lista);

        assertThat(r.getStatusCode()).isEqualTo(HttpStatus.UNPROCESSABLE_ENTITY);
        assertThat((Map<String, Object>) r.getBody()).containsEntry("code", "INSUMOS_INCOMPLETOS");
        assertThat(jdbc.queryForObject("SELECT count(*) FROM insumo", Integer.class)).isEqualTo(antes.size());
    }

    @Test
    void idInexistente_422() {
        List<Map<String, Object>> lista = listaActual();
        lista.add(new HashMap<>(Map.of("id", 987654321, "nombre", "Ajo", "activo", true)));

        ResponseEntity<Object> r = guardar(admin, lista);

        assertThat(r.getStatusCode()).isEqualTo(HttpStatus.UNPROCESSABLE_ENTITY);
        assertThat((Map<String, Object>) r.getBody()).containsEntry("code", "INSUMO_NO_ENCONTRADO");
    }

    @Test
    void nombreDuplicadoSinDistinguirMayusculas_409_yNoCambiaNada() {
        List<Map<String, Object>> lista = listaActual();
        lista.add(new HashMap<>(Map.of("nombre", "CEBOLLA", "activo", true)));

        ResponseEntity<Object> r = guardar(admin, lista);

        assertThat(r.getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
        assertThat((Map<String, Object>) r.getBody()).containsEntry("code", "INSUMO_DUPLICADO");
        assertThat(jdbc.queryForObject("SELECT count(*) FROM insumo", Integer.class)).isEqualTo(antes.size());
    }

    @Test
    void indiceSinMayusculas_V7() {
        assertThat(jdbc.queryForObject("SELECT count(*) FROM pg_indexes WHERE indexname = 'ux_insumo_nombre_ci'",
                Integer.class)).isEqualTo(1);
    }

    @Test
    void mozoNoGuardaLaLista_403() {
        assertThat(guardar(tokenDe("MOZO"), listaActual()).getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
    }
}
