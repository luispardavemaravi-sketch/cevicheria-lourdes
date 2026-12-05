package pe.cevicherialourdes.shared;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;

import pe.cevicherialourdes.shared.domain.port.in.IdempotenciaUseCase;
import pe.cevicherialourdes.support.IntegracionBase;

/** Issue #14 contra PostgreSQL real: Idempotency-Key en los POST que crean pedidos. */
@SuppressWarnings({"rawtypes", "unchecked"})
class IdempotenciaIT extends IntegracionBase {

    private static final int MESA = 3;
    private static final int OTRA_MESA = 4;

    @Autowired IdempotenciaUseCase idempotencia;

    @BeforeEach
    @AfterEach
    void limpiar() {
        liberarMesa(MESA);
        liberarMesa(OTRA_MESA);
    }

    private Map<String, Object> pedidoMesa(int mesa, int cantidad) {
        return Map.of("mesa", mesa, "items",
                List.of(Map.of("productoId", productoId("Ceviche de pescado"), "cantidad", cantidad)));
    }

    private ResponseEntity<Map> postMesa(String token, Object cuerpo, String clave) {
        return llamar(HttpMethod.POST, "/api/v1/pedidos/mesa", token, cuerpo, Map.class, clave);
    }

    private int cuentasEnMesa(int mesa) {
        return jdbc.queryForObject("SELECT count(*) FROM cuenta WHERE mesa_numero = ?", Integer.class, mesa);
    }

    private int pedidosEnMesa(int mesa) {
        return jdbc.queryForObject("""
                SELECT count(*) FROM pedido p JOIN cuenta c ON c.id = p.cuenta_id WHERE c.mesa_numero = ?""",
                Integer.class, mesa);
    }

    private int reservas(String clave) {
        return jdbc.queryForObject("SELECT count(*) FROM solicitud_idempotente WHERE clave = ?::uuid",
                Integer.class, clave);
    }

    @Test
    void dosPostConLaMismaClave_unSoloRegistro_yLaMismaRespuesta() {
        String mozo = tokenDe("MOZO");
        String clave = UUID.randomUUID().toString();

        ResponseEntity<Map> primero = postMesa(mozo, pedidoMesa(MESA, 2), clave);
        ResponseEntity<Map> reintento = postMesa(mozo, pedidoMesa(MESA, 2), clave);

        assertThat(primero.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        assertThat(reintento.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        assertThat(reintento.getBody()).isEqualTo(primero.getBody());
        assertThat(reintento.getHeaders().getFirst("Idempotency-Replayed")).isEqualTo("true");
        assertThat(primero.getHeaders().getFirst("Idempotency-Replayed")).isNull();
        assertThat(cuentasEnMesa(MESA)).isEqualTo(1);
        assertThat(pedidosEnMesa(MESA)).as("un solo pedido").isEqualTo(1);
        assertThat(jdbc.queryForObject("SELECT estado FROM solicitud_idempotente WHERE clave = ?::uuid",
                String.class, clave)).isEqualTo("COMPLETADA");
    }

    @Test
    void mismaClaveOtroCuerpo_422_sinCrearNada() {
        String mozo = tokenDe("MOZO");
        String clave = UUID.randomUUID().toString();
        postMesa(mozo, pedidoMesa(MESA, 2), clave);

        ResponseEntity<Map> r = postMesa(mozo, pedidoMesa(OTRA_MESA, 2), clave);

        assertThat(r.getStatusCode()).isEqualTo(HttpStatus.UNPROCESSABLE_ENTITY);
        assertThat(r.getBody()).containsEntry("code", "IDEMPOTENCY_KEY_REUTILIZADA");
        assertThat(cuentasEnMesa(OTRA_MESA)).isZero();
    }

    @Test
    void mismaClaveOtroUsuario_422() {
        String clave = UUID.randomUUID().toString();
        postMesa(tokenDe("MOZO"), pedidoMesa(MESA, 1), clave);

        ResponseEntity<Map> r = postMesa(tokenDe("MOZO"), pedidoMesa(MESA, 1), clave);

        assertThat(r.getBody()).containsEntry("code", "IDEMPOTENCY_KEY_REUTILIZADA");
        assertThat(pedidosEnMesa(MESA)).isEqualTo(1);
    }

    @Test
    void sinHeader_oNoUuid_400_sinCrearNada() {
        String mozo = tokenDe("MOZO");

        ResponseEntity<Map> sin = postMesa(mozo, pedidoMesa(MESA, 1), null);
        ResponseEntity<Map> invalida = postMesa(mozo, pedidoMesa(MESA, 1), "no-es-uuid");

        assertThat(sin.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(sin.getBody()).containsEntry("code", "IDEMPOTENCY_KEY_REQUERIDA");
        assertThat(sin.getHeaders().getContentType()).hasToString("application/problem+json");
        assertThat(invalida.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(invalida.getBody()).containsEntry("code", "IDEMPOTENCY_KEY_INVALIDA");
        assertThat(cuentasEnMesa(MESA)).isZero();
    }

    @Test
    void sinToken_401_yNoConsumeLaClave() {
        String clave = UUID.randomUUID().toString();

        assertThat(postMesa(null, pedidoMesa(MESA, 1), clave).getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
        assertThat(reservas(clave)).isZero();
    }

    @Test
    void unErrorNoSeGuarda_elReintentoConLaMismaClaveSeVuelveAEjecutar() {
        String mozo = tokenDe("MOZO");
        postMesa(mozo, pedidoMesa(MESA, 1), UUID.randomUUID().toString());
        String clave = UUID.randomUUID().toString();

        ResponseEntity<Map> ocupada = postMesa(mozo, pedidoMesa(MESA, 3), clave);
        assertThat(ocupada.getBody()).containsEntry("code", "MESA_OCUPADA");
        assertThat(reservas(clave)).as("se libera la clave").isZero();

        liberarMesa(MESA);
        ResponseEntity<Map> reintento = postMesa(mozo, pedidoMesa(MESA, 3), clave);
        assertThat(reintento.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        assertThat(pedidosEnMesa(MESA)).isEqualTo(1);
    }

    @Test
    void cocina_403_yNoConsumeLaClave() {
        String clave = UUID.randomUUID().toString();

        assertThat(postMesa(tokenDe("COCINA"), pedidoMesa(MESA, 1), clave).getStatusCode())
                .isEqualTo(HttpStatus.FORBIDDEN);
        assertThat(reservas(clave)).isZero();
    }

    @Test
    void paraLlevar_yAgregarACuenta_tambienSonIdempotentes() {
        String mozo = tokenDe("MOZO");
        String cliente = unico("Rosa");
        Map<String, Object> llevar = Map.of("cliente", cliente, "items",
                List.of(Map.of("productoId", productoId("Ceviche de pescado"), "cantidad", 1)));
        String claveLlevar = UUID.randomUUID().toString();
        llamar(HttpMethod.POST, "/api/v1/pedidos/para-llevar", mozo, llevar, Map.class, claveLlevar);
        ResponseEntity<Map> otraVez =
                llamar(HttpMethod.POST, "/api/v1/pedidos/para-llevar", mozo, llevar, Map.class, claveLlevar);
        assertThat(otraVez.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM cuenta WHERE cliente_nombre = ?", Integer.class, cliente))
                .isEqualTo(1);
        borrarCuentasDeCliente(cliente);

        long cuentaId = ((Number) postMesa(mozo, pedidoMesa(MESA, 1), UUID.randomUUID().toString()).getBody()
                .get("cuentaId")).longValue();
        String claveAgregar = UUID.randomUUID().toString();
        Map<String, Object> mas = Map.of("items",
                List.of(Map.of("productoId", productoId("Ceviche de pescado"), "cantidad", 1)));
        for (int i = 0; i < 3; i++) {
            assertThat(llamar(HttpMethod.POST, "/api/v1/cuentas/" + cuentaId + "/pedidos", mozo, mas, Map.class,
                    claveAgregar).getStatusCode()).isEqualTo(HttpStatus.CREATED);
        }
        assertThat(pedidosEnMesa(MESA)).as("1 al abrir + 1 agregado, no 4").isEqualTo(2);
    }

    /** Doble toque: la misma clave a la vez nunca crea dos; la otra recibe 409 o la respuesta guardada. */
    @Test
    void mismaClaveALaVez_unSoloRegistro() throws Exception {
        String mozo = tokenDe("MOZO");
        ExecutorService hilos = Executors.newFixedThreadPool(2);
        try {
            for (int ronda = 0; ronda < 5; ronda++) {
                liberarMesa(MESA);
                String clave = UUID.randomUUID().toString();
                CountDownLatch largada = new CountDownLatch(1);
                List<Future<ResponseEntity<Map>>> envios = new ArrayList<>();
                for (int i = 0; i < 2; i++) {
                    envios.add(hilos.submit(() -> {
                        largada.await();
                        return postMesa(mozo, pedidoMesa(MESA, 2), clave);
                    }));
                }
                largada.countDown();
                List<ResponseEntity<Map>> r = new ArrayList<>();
                for (Future<ResponseEntity<Map>> e : envios) {
                    r.add(e.get(20, TimeUnit.SECONDS));
                }

                // Sin clave bloqueada: la segunda espera el commit de la primera y repite su respuesta.
                assertThat(r).extracting(ResponseEntity::getStatusCode).as("ronda %d", ronda)
                        .containsOnly(HttpStatus.CREATED);
                assertThat(r).filteredOn(x -> "true".equals(x.getHeaders().getFirst("Idempotency-Replayed")))
                        .as("ronda %d: una ejecuta, la otra repite", ronda).hasSize(1);
                assertThat(r.get(0).getBody()).isEqualTo(r.get(1).getBody());
                assertThat(pedidosEnMesa(MESA)).as("ronda %d", ronda).isEqualTo(1);
            }
        } finally {
            hilos.shutdownNow();
        }
    }

    @Test
    void vencida_laClaveSeVuelveAUsar_yLaLimpiezaLaBorra() {
        String mozo = tokenDe("MOZO");
        String clave = UUID.randomUUID().toString();
        postMesa(mozo, pedidoMesa(MESA, 1), clave);
        jdbc.update("""
                UPDATE solicitud_idempotente SET creada_en = now() - interval '25 hours',
                expira_en = now() - interval '1 hour' WHERE clave = ?::uuid""", clave);

        ResponseEntity<Map> r = postMesa(mozo, pedidoMesa(OTRA_MESA, 1), clave);
        assertThat(r.getStatusCode()).as("vencida: otra operacion con la misma clave").isEqualTo(HttpStatus.CREATED);
        assertThat(cuentasEnMesa(OTRA_MESA)).isEqualTo(1);

        jdbc.update("""
                UPDATE solicitud_idempotente SET creada_en = now() - interval '25 hours',
                expira_en = now() - interval '1 hour' WHERE clave = ?::uuid""", clave);
        assertThat(idempotencia.purgarVencidas()).isGreaterThanOrEqualTo(1);
        assertThat(reservas(clave)).isZero();
    }

    @Test
    void otrosPostNoExigenElHeader() {
        ResponseEntity<Map> login = llamar(HttpMethod.POST, "/api/v1/auth/login", null,
                Map.of("username", ADMIN_USERNAME, "pin", ADMIN_PIN), Map.class, null);
        assertThat(login.getStatusCode()).isEqualTo(HttpStatus.OK);
    }
}
