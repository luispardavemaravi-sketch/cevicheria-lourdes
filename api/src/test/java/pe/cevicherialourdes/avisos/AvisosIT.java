package pe.cevicherialourdes.avisos;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import java.util.Map;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import org.hibernate.SessionFactory;
import org.hibernate.stat.Statistics;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;

import jakarta.persistence.EntityManagerFactory;
import pe.cevicherialourdes.avisos.domain.model.AvisoInsumo;
import pe.cevicherialourdes.avisos.domain.model.EstadoAviso;
import pe.cevicherialourdes.avisos.domain.port.in.ListarAvisosUseCase;
import pe.cevicherialourdes.avisos.domain.port.out.AvisoRepositorio;
import pe.cevicherialourdes.shared.domain.model.Paginacion;
import pe.cevicherialourdes.support.IntegracionBase;

/** HU-28 contra PostgreSQL real. Cada prueba usa un insumo propio y lo borra al final. */
@SuppressWarnings("rawtypes")
class AvisosIT extends IntegracionBase {

    @Autowired AvisoRepositorio repositorio;
    @Autowired ListarAvisosUseCase listar;
    @Autowired EntityManagerFactory emf;
    @Autowired TransactionTemplate tx;

    private ResponseEntity<Map> avisar(String token, long insumoId, String prioridad) {
        return llamar(HttpMethod.POST, "/api/v1/avisos", token, Map.of("insumoId", insumoId, "prioridad", prioridad),
                Map.class);
    }

    @Test
    void avisar_201_seGuardaPendiente() {
        String nombre = unico("Cebolla");
        long insumo = crearInsumo(nombre, true);

        ResponseEntity<Map> r = avisar(tokenDe("MOZO"), insumo, "URGENTE");

        assertThat(r.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        assertThat(r.getBody()).containsEntry("insumo", nombre).containsEntry("estado", "PENDIENTE")
                .containsEntry("prioridad", "URGENTE");
        long id = ((Number) r.getBody().get("id")).longValue();
        assertThat(jdbc.queryForMap("SELECT estado, prioridad, insumo_id FROM aviso_insumo WHERE id = ?", id))
                .containsEntry("estado", "PENDIENTE").containsEntry("prioridad", "URGENTE")
                .containsEntry("insumo_id", insumo);
        borrarInsumo(insumo);
    }

    @Test
    void segundoAvisoDelMismoInsumo_igualPrioridad409_mayorEscala_hastaQueEsteListo_rn15_rn19() {
        long insumo = crearInsumo(unico("Camote"), true);
        String mozo = tokenDe("MOZO");
        ResponseEntity<Map> primero = avisar(mozo, insumo, "NORMAL");
        long id = ((Number) primero.getBody().get("id")).longValue();

        ResponseEntity<Map> repetido = avisar(mozo, insumo, "NORMAL");
        assertThat(repetido.getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
        assertThat(repetido.getBody()).containsEntry("code", "AVISO_YA_PENDIENTE");

        jdbc.update("UPDATE aviso_insumo SET estado = 'PREPARANDO', preparando_en = now() WHERE id = ?", id);
        ResponseEntity<Map> escalado = avisar(mozo, insumo, "URGENTE");
        assertThat(escalado.getStatusCode()).as("RN-19: mayor prioridad escala").isEqualTo(HttpStatus.OK);
        assertThat(escalado.getBody()).containsEntry("id", (int) id).containsEntry("prioridad", "URGENTE")
                .containsEntry("estado", "PREPARANDO");
        assertThat(jdbc.queryForObject("SELECT count(*) FROM aviso_insumo WHERE insumo_id = ?", Integer.class,
                insumo)).as("no se crea otro").isEqualTo(1);
        assertThat(jdbc.queryForObject("SELECT prioridad FROM aviso_insumo WHERE id = ?", String.class, id))
                .isEqualTo("URGENTE");

        assertThat(avisar(mozo, insumo, "URGENTE").getBody()).containsEntry("code", "AVISO_YA_PENDIENTE");
        assertThat(avisar(mozo, insumo, "NORMAL").getBody()).as("menor tampoco")
                .containsEntry("code", "AVISO_YA_PENDIENTE");

        jdbc.update("UPDATE aviso_insumo SET estado = 'LISTO', listo_en = now() WHERE id = ?", id);
        assertThat(avisar(mozo, insumo, "NORMAL").getStatusCode()).isEqualTo(HttpStatus.CREATED);
        borrarInsumo(insumo);
    }

    /** RN-19 con dos mozos escalando a la vez: uno 200 y el otro 409 (nunca dos escalados). */
    @Test
    void dosMozosEscalanALaVez_uno200_otro409() throws Exception {
        String mozoA = tokenDe("MOZO");
        String mozoB = tokenDe("MOZO");
        ExecutorService hilos = Executors.newFixedThreadPool(2);
        try {
            for (int i = 0; i < 5; i++) {
                long insumo = crearInsumo(unico("Pota"), true);
                avisar(mozoA, insumo, "NORMAL");
                CountDownLatch largada = new CountDownLatch(1);
                Future<ResponseEntity<Map>> a = hilos.submit(() -> {
                    largada.await();
                    return avisar(mozoA, insumo, "URGENTE");
                });
                Future<ResponseEntity<Map>> b = hilos.submit(() -> {
                    largada.await();
                    return avisar(mozoB, insumo, "URGENTE");
                });
                largada.countDown();
                List<ResponseEntity<Map>> r = List.of(a.get(20, TimeUnit.SECONDS), b.get(20, TimeUnit.SECONDS));

                assertThat(r).extracting(ResponseEntity::getStatusCode)
                        .containsExactlyInAnyOrder(HttpStatus.OK, HttpStatus.CONFLICT);
                assertThat(r).filteredOn(x -> x.getStatusCode() == HttpStatus.CONFLICT).singleElement()
                        .satisfies(x -> assertThat(x.getBody().get("code"))
                                .isIn("AVISO_YA_PENDIENTE", "CONFLICTO_CONCURRENTE"));
                borrarInsumo(insumo);
            }
        } finally {
            hilos.shutdownNow();
        }
    }

    /** Dos mozos a la vez: el chequeo previo no basta; el indice ux_aviso_pendiente deja pasar solo a uno. */
    @Test
    void dosMozosAvisanALaVez_uno201_otro409() throws Exception {
        String mozoA = tokenDe("MOZO");
        String mozoB = tokenDe("MOZO");
        ExecutorService hilos = Executors.newFixedThreadPool(2);
        try {
            for (int i = 0; i < 5; i++) {
                long insumo = crearInsumo(unico("Lechuga"), true);
                CountDownLatch largada = new CountDownLatch(1);
                Future<ResponseEntity<Map>> a = hilos.submit(() -> {
                    largada.await();
                    return avisar(mozoA, insumo, "URGENTE");
                });
                Future<ResponseEntity<Map>> b = hilos.submit(() -> {
                    largada.await();
                    return avisar(mozoB, insumo, "URGENTE");
                });
                largada.countDown();
                List<ResponseEntity<Map>> r = List.of(a.get(20, TimeUnit.SECONDS), b.get(20, TimeUnit.SECONDS));

                assertThat(r).extracting(ResponseEntity::getStatusCode)
                        .containsExactlyInAnyOrder(HttpStatus.CREATED, HttpStatus.CONFLICT);
                assertThat(r).filteredOn(x -> x.getStatusCode() == HttpStatus.CONFLICT).singleElement()
                        .satisfies(x -> assertThat(x.getBody()).containsEntry("code", "AVISO_YA_PENDIENTE"));
                assertThat(jdbc.queryForObject("SELECT count(*) FROM aviso_insumo WHERE insumo_id = ?",
                        Integer.class, insumo)).isEqualTo(1);
                borrarInsumo(insumo);
            }
        } finally {
            hilos.shutdownNow();
        }
    }

    @Test
    void insumoDesactivado_422_eInexistente_422() {
        long insumo = crearInsumo(unico("Fideos"), false);
        String mozo = tokenDe("MOZO");

        assertThat(avisar(mozo, insumo, "NORMAL").getBody()).containsEntry("code", "INSUMO_INACTIVO");
        ResponseEntity<Map> inexistente = avisar(mozo, 987654321L, "NORMAL");
        assertThat(inexistente.getStatusCode()).isEqualTo(HttpStatus.UNPROCESSABLE_ENTITY);
        assertThat(inexistente.getBody()).containsEntry("code", "INSUMO_NO_ENCONTRADO");
        borrarInsumo(insumo);
    }

    @Test
    void cocinaNoEnviaAvisos_403() {
        assertThat(avisar(tokenDe("COCINA"), 1L, "NORMAL").getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
    }

    // ---- HU-29 ------------------------------------------------------------------------------

    private ResponseEntity<Map> atender(String token, long avisoId, String estado) {
        return llamar(HttpMethod.PATCH, "/api/v1/avisos/" + avisoId + "/estado", token, Map.of("estado", estado),
                Map.class);
    }

    private long avisoNuevo(long insumo) {
        return ((Number) avisar(tokenDe("MOZO"), insumo, "NORMAL").getBody().get("id")).longValue();
    }

    @Test
    void atender_pendientePreparandoListo_yLiberaElInsumo_rn15() {
        long insumo = crearInsumo(unico("Chaufa"), true);
        long aviso = avisoNuevo(insumo);
        String cocina = tokenDe("COCINA");

        ResponseEntity<Map> preparando = atender(cocina, aviso, "PREPARANDO");
        assertThat(preparando.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(preparando.getBody()).containsEntry("estado", "PREPARANDO").containsKey("preparandoEn");

        ResponseEntity<Map> listo = atender(cocina, aviso, "LISTO");
        assertThat(listo.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(listo.getBody()).containsEntry("estado", "LISTO").containsKeys("preparandoEn", "listoEn");
        assertThat(jdbc.queryForObject("SELECT estado FROM aviso_insumo WHERE id = ?", String.class, aviso))
                .isEqualTo("LISTO");

        assertThat(avisar(tokenDe("MOZO"), insumo, "URGENTE").getStatusCode()).as("RN-15: ya admite otro")
                .isEqualTo(HttpStatus.CREATED);
        borrarInsumo(insumo);
    }

    @Test
    void atender_saltarORetroceder_409() {
        long insumo = crearInsumo(unico("Chaufa"), true);
        long aviso = avisoNuevo(insumo);
        String cocina = tokenDe("COCINA");

        assertThat(atender(cocina, aviso, "LISTO").getBody()).containsEntry("code", "AVISO_TRANSICION_INVALIDA");
        atender(cocina, aviso, "PREPARANDO");
        assertThat(atender(cocina, aviso, "PENDIENTE").getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
        assertThat(jdbc.queryForObject("SELECT estado FROM aviso_insumo WHERE id = ?", String.class, aviso))
                .isEqualTo("PREPARANDO");
        borrarInsumo(insumo);
    }

    /** Dos pantallas de cocina pasan el mismo aviso a PREPARANDO a la vez: una 200, la otra 409. */
    @Test
    void dosCocinasALaVez_uno200_otro409() throws Exception {
        String cocinaA = tokenDe("COCINA");
        String cocinaB = tokenDe("COCINA");
        ExecutorService hilos = Executors.newFixedThreadPool(2);
        try {
            for (int i = 0; i < 5; i++) {
                long insumo = crearInsumo(unico("Parihuela"), true);
                long aviso = avisoNuevo(insumo);
                CountDownLatch largada = new CountDownLatch(1);
                Future<ResponseEntity<Map>> a = hilos.submit(() -> {
                    largada.await();
                    return atender(cocinaA, aviso, "PREPARANDO");
                });
                Future<ResponseEntity<Map>> b = hilos.submit(() -> {
                    largada.await();
                    return atender(cocinaB, aviso, "PREPARANDO");
                });
                largada.countDown();
                List<ResponseEntity<Map>> r = List.of(a.get(20, TimeUnit.SECONDS), b.get(20, TimeUnit.SECONDS));

                assertThat(r).extracting(ResponseEntity::getStatusCode)
                        .containsExactlyInAnyOrder(HttpStatus.OK, HttpStatus.CONFLICT);
                assertThat(r).filteredOn(x -> x.getStatusCode() == HttpStatus.CONFLICT).singleElement()
                        .satisfies(x -> assertThat(x.getBody().get("code"))
                                .isIn("CONFLICTO_CONCURRENTE", "AVISO_TRANSICION_INVALIDA"));
                borrarInsumo(insumo);
            }
        } finally {
            hilos.shutdownNow();
        }
    }

    @Test
    void atender_inexistente_404_yMozo_403() {
        assertThat(atender(tokenDe("COCINA"), 987654321L, "PREPARANDO").getBody())
                .containsEntry("code", "AVISO_NO_ENCONTRADO");
        assertThat(atender(tokenDe("MOZO"), 1L, "PREPARANDO").getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
    }

    /** Compare-and-set determinista: una copia leida antes de que otro avanzara el aviso no se guarda. */
    @Test
    void guardarUnaCopiaDesactualizada_noTocaLaFila() {
        long insumo = crearInsumo(unico("Arroz"), true);
        long id = avisoNuevo(insumo);
        AvisoInsumo leido = repositorio.buscarPorId(id).orElseThrow();
        assertThat(leido.getInsumoNombre()).startsWith("Arroz");
        jdbc.update("UPDATE aviso_insumo SET estado = 'PREPARANDO', preparando_en = now() WHERE id = ?", id);
        leido.avanzarA(EstadoAviso.PREPARANDO, java.time.Instant.now());

        // En produccion la transaccion la abre el caso de uso (@Transactional solo en application).
        Boolean guardado = tx.execute(t -> repositorio.actualizarEstado(leido, EstadoAviso.PENDIENTE));
        assertThat(guardado).isFalse();
        assertThat(jdbc.queryForObject("SELECT estado FROM aviso_insumo WHERE id = ?", String.class, id))
                .isEqualTo("PREPARANDO");
        borrarInsumo(insumo);
    }

    // ---- B-04: GET /avisos ------------------------------------------------------------------

    @Test
    @SuppressWarnings("unchecked")
    void listar_activosTrueExcluyeListo_yActivosFalseIncluyeTodos_b04() {
        long insPendiente = crearInsumo(unico("Limon"), true);
        long insPreparando = crearInsumo(unico("Cancha"), true);
        long insListo = crearInsumo(unico("Camote"), true);
        String mozo = tokenDe("MOZO");
        String cocina = tokenDe("COCINA");
        try {
            long idPendiente = ((Number) avisar(mozo, insPendiente, "URGENTE").getBody().get("id")).longValue();
            long idPreparando = ((Number) avisar(mozo, insPreparando, "NORMAL").getBody().get("id")).longValue();
            atender(cocina, idPreparando, "PREPARANDO");
            long idListo = ((Number) avisar(mozo, insListo, "NORMAL").getBody().get("id")).longValue();
            atender(cocina, idListo, "PREPARANDO");
            atender(cocina, idListo, "LISTO");

            ResponseEntity<Map> activos = llamar(HttpMethod.GET, "/api/v1/avisos?activos=true&size=100", mozo, null,
                    Map.class);
            assertThat(activos.getStatusCode()).isEqualTo(HttpStatus.OK);
            List<Map<String, Object>> listaActivos = (List<Map<String, Object>>) activos.getBody().get("contenido");
            List<Long> idsActivos = listaActivos.stream().map(a -> ((Number) a.get("id")).longValue()).toList();
            assertThat(idsActivos).contains(idPendiente, idPreparando).doesNotContain(idListo);
            Map<String, Object> primero = listaActivos.stream()
                    .filter(a -> ((Number) a.get("id")).longValue() == idPendiente).findFirst().orElseThrow();
            assertThat(primero).containsEntry("estado", "PENDIENTE").containsEntry("prioridad", "URGENTE")
                    .containsKey("insumo");

            ResponseEntity<Map> todos = llamar(HttpMethod.GET, "/api/v1/avisos?activos=false&size=100", cocina, null,
                    Map.class);
            assertThat(todos.getStatusCode()).isEqualTo(HttpStatus.OK);
            List<Long> idsTodos = ((List<Map<String, Object>>) todos.getBody().get("contenido")).stream()
                    .map(a -> ((Number) a.get("id")).longValue()).toList();
            assertThat(idsTodos).contains(idPendiente, idPreparando, idListo);

            assertThat(llamar(HttpMethod.GET, "/api/v1/avisos", tokenAdmin(), null, Map.class).getStatusCode())
                    .isEqualTo(HttpStatus.OK);
            assertThat(llamar(HttpMethod.GET, "/api/v1/avisos", null, null, Map.class).getStatusCode())
                    .isEqualTo(HttpStatus.UNAUTHORIZED);
        } finally {
            borrarInsumo(insPendiente);
            borrarInsumo(insPreparando);
            borrarInsumo(insListo);
        }
    }

    @Test
    void listar_consultasFijas_sinNMasUno_b04() {
        List<Long> insumos = List.of(crearInsumo(unico("N1"), true), crearInsumo(unico("N2"), true),
                crearInsumo(unico("N3"), true), crearInsumo(unico("N4"), true));
        String mozo = tokenDe("MOZO");
        try {
            insumos.forEach(i -> avisar(mozo, i, "NORMAL"));
            Statistics stats = emf.unwrap(SessionFactory.class).getStatistics();

            stats.clear();
            assertThat(listar.listar(true, new Paginacion(0, 1)).contenido()).hasSize(1);
            long conUno = stats.getPrepareStatementCount();

            stats.clear();
            assertThat(listar.listar(true, new Paginacion(0, 4)).contenido()).hasSize(4);
            long conCuatro = stats.getPrepareStatementCount();

            assertThat(conCuatro).as("pagina + count + findAllById(insumos), sin N+1")
                    .isEqualTo(conUno)
                    .isLessThanOrEqualTo(3);
        } finally {
            insumos.forEach(this::borrarInsumo);
        }
    }
}
