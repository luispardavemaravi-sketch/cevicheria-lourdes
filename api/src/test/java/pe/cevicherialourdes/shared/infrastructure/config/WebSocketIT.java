package pe.cevicherialourdes.shared.infrastructure.config;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.net.URI;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.TimeUnit;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.web.socket.TextMessage;
import org.springframework.web.socket.WebSocketHttpHeaders;
import org.springframework.web.socket.WebSocketSession;
import org.springframework.web.socket.client.standard.StandardWebSocketClient;
import org.springframework.web.socket.handler.TextWebSocketHandler;

import pe.cevicherialourdes.support.IntegracionBase;
import pe.cevicherialourdes.support.TokensDePrueba;

/**
 * WebSocket de punta a punta, con frames STOMP escritos a mano: asi se puede probar tambien lo que un
 * cliente STOMP "bien portado" nunca haria (SUBSCRIBE sin CONNECT).
 */
class WebSocketIT extends IntegracionBase {

    private static final long ESPERA_MS = 5000;

    @LocalServerPort int puerto;
    @Autowired JwtEncoder encoder;

    private WebSocketSession sesion;
    private final BlockingQueue<String> recibidos = new LinkedBlockingQueue<>();

    @AfterEach
    void cerrar() throws Exception {
        if (sesion != null && sesion.isOpen()) {
            sesion.close();
        }
    }

    private void abrir(String origen) throws Exception {
        WebSocketHttpHeaders headers = new WebSocketHttpHeaders();
        if (origen != null) {
            headers.setOrigin(origen);
        }
        sesion = new StandardWebSocketClient().execute(new TextWebSocketHandler() {
            @Override
            protected void handleTextMessage(WebSocketSession s, TextMessage message) {
                recibidos.add(message.getPayload());
            }
        }, headers, URI.create("ws://localhost:" + puerto + "/ws")).get(ESPERA_MS, TimeUnit.MILLISECONDS);
    }

    private void enviar(String comando, Map<String, String> encabezados) throws Exception {
        StringBuilder frame = new StringBuilder(comando).append('\n');
        encabezados.forEach((k, v) -> frame.append(k).append(':').append(v).append('\n'));
        frame.append('\n').append('\0');
        sesion.sendMessage(new TextMessage(frame.toString()));
    }

    private void connect(String token) throws Exception {
        enviar("CONNECT", token == null
                ? Map.of("accept-version", "1.2", "host", "localhost")
                : Map.of("accept-version", "1.2", "host", "localhost", "Authorization", "Bearer " + token));
    }

    private void subscribe(String destino) throws Exception {
        subscribe(destino, "sub-0");
    }

    private void subscribe(String destino, String id) throws Exception {
        enviar("SUBSCRIBE", Map.of("id", id, "destination", destino));
    }

    /** Los proximos {@code n} frames, en el orden en que llegaron (dos topicos no garantizan orden entre si). */
    private List<String> siguientes(int n) throws InterruptedException {
        List<String> frames = new java.util.ArrayList<>();
        for (int i = 0; i < n; i++) {
            frames.add(siguiente());
        }
        return frames;
    }

    private String siguiente() throws InterruptedException {
        String frame = recibidos.poll(ESPERA_MS, TimeUnit.MILLISECONDS);
        assertThat(frame).as("el servidor deberia responder").isNotNull();
        return frame;
    }

    /** Si en este tiempo no llega un ERROR, la suscripcion fue aceptada. */
    private void sinRespuesta(long ms) throws InterruptedException {
        assertThat(recibidos.poll(ms, TimeUnit.MILLISECONDS)).isNull();
    }

    // ---- Los 4 rechazos -------------------------------------------------------------------

    @Test
    void rechazo1_connectSinToken_error() throws Exception {
        abrir(null);
        connect(null);

        assertThat(siguiente()).startsWith("ERROR");
    }

    @Test
    void rechazo2_connectConTokenInvalido_error() throws Exception {
        abrir(null);
        connect("esto.no.es-un-jwt");

        assertThat(siguiente()).startsWith("ERROR");
    }

    @Test
    void rechazo3_connectConTokenExpirado_error() throws Exception {
        Instant hace9Horas = Instant.now().minus(Duration.ofHours(9));
        String expirado = TokensDePrueba.emitir(encoder, 1L, "COCINA", hace9Horas, hace9Horas.plus(Duration.ofHours(8)));
        abrir(null);
        connect(expirado);

        assertThat(siguiente()).startsWith("ERROR");
    }

    /** HU-02 / issue #10: token emitido, usuario desactivado, el mismo token ya no conecta. */
    @Test
    void connectConTokenDeUsuarioDesactivado_error_hu02() throws Exception {
        String token = tokenDe("COCINA");
        abrir(null);
        connect(token);
        assertThat(siguiente()).as("antes de desactivar conecta").startsWith("CONNECTED");
        sesion.close();

        assertThat(llamar(HttpMethod.PATCH, "/api/v1/usuarios/" + usuarioDe(token), tokenAdmin(),
                Map.of("activo", false), Map.class).getStatusCode()).isEqualTo(HttpStatus.OK);

        abrir(null);
        connect(token);
        // Codigo estable: el cliente cierra sesion igual que con un 401 de REST (F-06).
        assertThat(siguiente()).startsWith("ERROR").contains("message:CREDENCIALES_INVALIDAS");
    }

    /** F-06: el servidor late cada 10 s; el cliente detecta un socket muerto sin esperar al TCP. */
    @Test
    void connectAceptado_negociaHeartbeatsDe10s() throws Exception {
        abrir(null);
        enviar("CONNECT", Map.of("accept-version", "1.2", "host", "localhost", "heart-beat", "10000,10000",
                "Authorization", "Bearer " + tokenDe("COCINA")));

        assertThat(siguiente()).startsWith("CONNECTED").contains("heart-beat:10000,10000");
    }

    /** Cambiar el PIN tambien revoca: el token anterior no conecta y el del nuevo login si. */
    @Test
    void connectTrasCambiarPin_tokenViejoError_tokenNuevoConecta_hu02() throws Exception {
        String viejo = tokenDe("COCINA");
        long id = usuarioDe(viejo);
        String username = jdbc.queryForObject("SELECT username FROM usuario WHERE id = ?", String.class, id);
        llamar(HttpMethod.PATCH, "/api/v1/usuarios/" + id, tokenAdmin(), Map.of("pin", "8642"), Map.class);

        abrir(null);
        connect(viejo);
        assertThat(siguiente()).startsWith("ERROR");
        sesion.close();

        abrir(null);
        connect(token(username, "8642"));
        assertThat(siguiente()).startsWith("CONNECTED");
    }

    @Test
    void rechazo4_subscribeSinConnectAutenticado_error() throws Exception {
        abrir(null);
        subscribe("/topic/cocina");

        assertThat(siguiente()).startsWith("ERROR");
    }

    // ---- Autorizacion por destino y origen ------------------------------------------------

    @Test
    void mozoNoPuedeSuscribirseALaCocina_error() throws Exception {
        abrir(null);
        connect(tokenDe("MOZO"));
        assertThat(siguiente()).startsWith("CONNECTED");

        subscribe("/topic/cocina");

        assertThat(siguiente()).startsWith("ERROR");
    }

    @Test
    void handshakeDesdeOrigenNoPermitido_rechazado() {
        assertThatThrownBy(() -> abrir("https://sitio-ajeno.example")).isNotNull();
    }

    @Test
    void handshakeDesdeOrigenPermitido_aceptado() throws Exception {
        abrir("http://localhost:4200");

        assertThat(sesion.isOpen()).isTrue();
    }

    // ---- HU-07: la comanda llega a cocina despues del commit ------------------------------

    @Test
    void cocinaRecibeLaComanda_soloConLosPlatos_hu07() throws Exception {
        liberarMesa(14);
        abrir(null);
        connect(tokenDe("COCINA"));
        assertThat(siguiente()).startsWith("CONNECTED");
        subscribe("/topic/cocina");
        sinRespuesta(500);

        var r = llamar(HttpMethod.POST, "/api/v1/pedidos/mesa", tokenDe("MOZO"), Map.of("mesa", 14, "items", List.of(
                Map.of("productoId", productoId("Ceviche de pescado"), "cantidad", 2, "nota", "bien picante",
                        "sinAcompanamientos", List.of(acompanamientoId("Cebolla"))),
                Map.of("productoId", productoId("Coca-Cola"), "presentacionId",
                        presentacionId("Coca-Cola", "Personal"), "cantidad", 1))), Map.class);
        assertThat(r.getStatusCode()).isEqualTo(HttpStatus.CREATED);

        String mensaje = siguiente();
        assertThat(mensaje).startsWith("MESSAGE").contains("destination:/topic/cocina")
                .contains("\"mesa\":14").contains("Ceviche de pescado").contains("\"cantidad\":2")
                .contains("\"nota\":\"bien picante\"").contains("\"sin\":[\"Cebolla\"]")
                .doesNotContain("Coca-Cola");
        liberarMesa(14);
    }

    @Test
    void pedidoSoloDeBebidas_noLlegaACocina_rn17() throws Exception {
        liberarMesa(13);
        abrir(null);
        connect(tokenDe("ADMIN"));
        assertThat(siguiente()).startsWith("CONNECTED");
        subscribe("/topic/cocina");
        sinRespuesta(500);

        var r = llamar(HttpMethod.POST, "/api/v1/pedidos/mesa", tokenDe("MOZO"), Map.of("mesa", 13, "items", List.of(
                Map.of("productoId", productoId("Inca Kola"), "presentacionId",
                        presentacionId("Inca Kola", "Gordita"), "cantidad", 3))), Map.class);
        assertThat(r.getStatusCode()).isEqualTo(HttpStatus.CREATED);

        sinRespuesta(1500);
        liberarMesa(13);
    }

    // ---- HU-28: el aviso de insumo llega a cocina despues del commit -----------------------

    @Test
    void cocinaRecibeElAvisoDeInsumo_hu28() throws Exception {
        String nombre = unico("Cancha");
        long insumo = crearInsumo(nombre, true);
        abrir(null);
        connect(tokenDe("COCINA"));
        assertThat(siguiente()).startsWith("CONNECTED");
        subscribe("/topic/avisos");
        sinRespuesta(500);

        var r = llamar(HttpMethod.POST, "/api/v1/avisos", tokenDe("MOZO"),
                Map.of("insumoId", insumo, "prioridad", "URGENTE"), Map.class);
        assertThat(r.getStatusCode()).isEqualTo(HttpStatus.CREATED);

        assertThat(siguiente()).startsWith("MESSAGE").contains("destination:/topic/avisos")
                .contains("\"insumo\":\"" + nombre + "\"").contains("\"prioridad\":\"URGENTE\"")
                .contains("\"estado\":\"PENDIENTE\"");
        borrarInsumo(insumo);
    }

    @Test
    void avisoEscalado_seRepublica_rn19() throws Exception {
        long insumo = crearInsumo(unico("Cancha"), true);
        String mozo = tokenDe("MOZO");
        var primero = llamar(HttpMethod.POST, "/api/v1/avisos", mozo,
                Map.of("insumoId", insumo, "prioridad", "NORMAL"), Map.class);
        long avisoId = ((Number) primero.getBody().get("id")).longValue();
        abrir(null);
        connect(tokenDe("COCINA"));
        assertThat(siguiente()).startsWith("CONNECTED");
        subscribe("/topic/avisos");
        sinRespuesta(500);

        var r = llamar(HttpMethod.POST, "/api/v1/avisos", mozo, Map.of("insumoId", insumo, "prioridad", "URGENTE"),
                Map.class);
        assertThat(r.getStatusCode()).isEqualTo(HttpStatus.OK);

        assertThat(siguiente()).startsWith("MESSAGE").contains("\"id\":" + avisoId)
                .contains("\"prioridad\":\"URGENTE\"");
        borrarInsumo(insumo);
    }

    @Test
    void avisoRechazado_noSePublica_hu28() throws Exception {
        long insumo = crearInsumo(unico("Cancha"), false);
        abrir(null);
        connect(tokenDe("ADMIN"));
        assertThat(siguiente()).startsWith("CONNECTED");
        subscribe("/topic/avisos");
        sinRespuesta(500);

        var r = llamar(HttpMethod.POST, "/api/v1/avisos", tokenDe("MOZO"),
                Map.of("insumoId", insumo, "prioridad", "NORMAL"), Map.class);
        assertThat(r.getStatusCode()).isEqualTo(HttpStatus.UNPROCESSABLE_ENTITY);

        sinRespuesta(1500);
        borrarInsumo(insumo);
    }

    @Test
    void cambioDeEstadoDelAviso_llegaACocina_hu29() throws Exception {
        long insumo = crearInsumo(unico("Cancha"), true);
        var aviso = llamar(HttpMethod.POST, "/api/v1/avisos", tokenDe("MOZO"),
                Map.of("insumoId", insumo, "prioridad", "NORMAL"), Map.class);
        long avisoId = ((Number) aviso.getBody().get("id")).longValue();
        String cocina = tokenDe("COCINA");
        abrir(null);
        connect(cocina);
        assertThat(siguiente()).startsWith("CONNECTED");
        subscribe("/topic/avisos");
        sinRespuesta(500);

        var r = llamar(HttpMethod.PATCH, "/api/v1/avisos/" + avisoId + "/estado", cocina,
                Map.of("estado", "PREPARANDO"), Map.class);
        assertThat(r.getStatusCode()).isEqualTo(HttpStatus.OK);

        assertThat(siguiente()).startsWith("MESSAGE").contains("\"id\":" + avisoId)
                .contains("\"estado\":\"PREPARANDO\"");
        borrarInsumo(insumo);
    }

    // ---- HU-08: para llevar no va a cocina hasta pagarse (RN-03) --------------------------

    private void cocinaEscuchando() throws Exception {
        abrir(null);
        connect(tokenDe("COCINA"));
        assertThat(siguiente()).startsWith("CONNECTED");
        subscribe("/topic/cocina");
        sinRespuesta(500);
    }

    /** HU-19: cobrar una mesa la libera y se anuncia en /topic/mesas (MESA_ESTADO_CAMBIADO, HU-16) tras el commit. */
    @Test
    void cobrarMesa_publicaMesaLibre_hu19_hu16() throws Exception {
        liberarMesa(5);
        abrirCajaDeHoy();
        var pedido = llamar(HttpMethod.POST, "/api/v1/pedidos/mesa", tokenDe("MOZO"), Map.of("mesa", 5,
                "items", List.of(Map.of("productoId", productoId("Ceviche de pescado"), "cantidad", 1))), Map.class);
        Number cuentaId = (Number) pedido.getBody().get("cuentaId");
        abrir(null);
        connect(tokenDe("MOZO"));
        assertThat(siguiente()).startsWith("CONNECTED");
        subscribe("/topic/mesas");
        sinRespuesta(500);

        var corto = llamar(HttpMethod.POST, "/api/v1/cuentas/" + cuentaId + "/pagos", tokenAdmin(),
                Map.of("metodo", "EFECTIVO", "recibido", 10), Map.class);
        assertThat(corto.getStatusCode()).isEqualTo(HttpStatus.UNPROCESSABLE_ENTITY);
        sinRespuesta(1000);

        var pago = llamar(HttpMethod.POST, "/api/v1/cuentas/" + cuentaId + "/pagos", tokenAdmin(),
                Map.of("metodo", "YAPE"), Map.class);
        assertThat(pago.getStatusCode()).isEqualTo(HttpStatus.CREATED);

        assertThat(siguiente()).startsWith("MESSAGE").contains("destination:/topic/mesas")
                .contains("\"tipo\":\"MESA_ESTADO_CAMBIADO\"").contains("\"mesa\":5")
                .contains("\"estado\":\"LIBRE\"");
        liberarMesa(5);
    }

    @Test
    void anularMesa_publicaMesaLibre_hu31_hu16() throws Exception {
        liberarMesa(5);
        var pedido = llamar(HttpMethod.POST, "/api/v1/pedidos/mesa", tokenDe("MOZO"), Map.of("mesa", 5,
                "items", List.of(Map.of("productoId", productoId("Ceviche de pescado"), "cantidad", 1))), Map.class);
        Number cuentaId = (Number) pedido.getBody().get("cuentaId");
        abrir(null);
        connect(tokenDe("MOZO"));
        assertThat(siguiente()).startsWith("CONNECTED");
        subscribe("/topic/mesas");
        sinRespuesta(500);

        var sinMotivo = llamar(HttpMethod.POST, "/api/v1/cuentas/" + cuentaId + "/anulacion", tokenAdmin(),
                Map.of("motivo", " "), Map.class);
        assertThat(sinMotivo.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        sinRespuesta(1000);

        var anulada = llamar(HttpMethod.POST, "/api/v1/cuentas/" + cuentaId + "/anulacion", tokenAdmin(),
                Map.of("motivo", "Prueba"), Map.class);
        assertThat(anulada.getStatusCode()).isEqualTo(HttpStatus.OK);

        assertThat(siguiente()).startsWith("MESSAGE").contains("destination:/topic/mesas")
                .contains("\"tipo\":\"MESA_ESTADO_CAMBIADO\"").contains("\"mesa\":5")
                .contains("\"estado\":\"LIBRE\"");
        liberarMesa(5);
    }

    /** HU-31: por cada pedido PENDIENTE de la mesa anulada, PEDIDO_ANULADO en /topic/cocina tras el commit. */
    @Test
    @SuppressWarnings("rawtypes")
    void anularMesa_publicaPedidoAnuladoEnCocina_soloLosPendientes_hu31() throws Exception {
        liberarMesa(5);
        String mozo = tokenDe("MOZO");
        ResponseEntity<Map> primero = llamar(HttpMethod.POST, "/api/v1/pedidos/mesa", mozo, Map.of("mesa", 5,
                "items", List.of(Map.of("productoId", productoId("Ceviche de pescado"), "cantidad", 1))), Map.class);
        Number cuentaId = (Number) primero.getBody().get("cuentaId");
        Number pendiente = (Number) ((Map) primero.getBody().get("pedido")).get("id");
        ResponseEntity<Map> bebida = llamar(HttpMethod.POST, "/api/v1/cuentas/" + cuentaId + "/pedidos", mozo,
                Map.of("items", List.of(Map.of("productoId", productoId("Inca Kola"), "presentacionId",
                        presentacionId("Inca Kola", "Personal"), "cantidad", 1))), Map.class);
        assertThat(((Map) bebida.getBody().get("pedido")).get("estado")).as("RN-17").isEqualTo("ENTREGADO");
        cocinaEscuchando();

        var anulada = llamar(HttpMethod.POST, "/api/v1/cuentas/" + cuentaId + "/anulacion", tokenAdmin(),
                Map.of("motivo", "Prueba"), Map.class);
        assertThat(anulada.getStatusCode()).isEqualTo(HttpStatus.OK);

        assertThat(siguiente()).startsWith("MESSAGE").contains("destination:/topic/cocina")
                .contains("\"tipo\":\"PEDIDO_ANULADO\"").contains("\"pedidoId\":" + pendiente)
                .contains("\"cuentaId\":" + cuentaId).contains("\"mesa\":5");
        sinRespuesta(1000);
        liberarMesa(5);
    }

    /**
     * HU-12: anular un plato de un pedido que conserva otro publica ITEM_ANULADO (se tacha de la comanda); anular la
     * bebida no publica nada (RN-06, nunca estuvo en la comanda); anular el ultimo plato
     * retira el pedido de la cola con PEDIDO_ANULADO (y no ademas ITEM_ANULADO). Todo en /topic/cocina tras el
     * commit.
     */
    @Test
    @SuppressWarnings({"rawtypes", "unchecked"})
    void anularPlatos_publicaItemAnuladoYLuegoPedidoAnuladoEnCocina_hu12() throws Exception {
        liberarMesa(5);
        ResponseEntity<Map> r = llamar(HttpMethod.POST, "/api/v1/pedidos/mesa", tokenDe("MOZO"), Map.of("mesa", 5,
                "items", List.of(Map.of("productoId", productoId("Ceviche de pescado"), "cantidad", 1),
                        Map.of("productoId", productoId("Chaufa de mariscos"), "cantidad", 1),
                        Map.of("productoId", productoId("Inca Kola"), "presentacionId",
                                presentacionId("Inca Kola", "Personal"), "cantidad", 1))), Map.class);
        Number cuentaId = (Number) r.getBody().get("cuentaId");
        Map pedido = (Map) r.getBody().get("pedido");
        Number pedidoId = (Number) pedido.get("id");
        List<Map> items = (List<Map>) pedido.get("items");
        cocinaEscuchando();
        String url = "/api/v1/pedidos/" + pedidoId + "/items/";

        assertThat(llamar(HttpMethod.DELETE, url + items.get(0).get("id"), tokenAdmin(), Map.of("motivo", "Prueba"),
                Map.class).getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(siguiente()).startsWith("MESSAGE").contains("destination:/topic/cocina")
                .contains("\"tipo\":\"ITEM_ANULADO\"").contains("\"pedidoId\":" + pedidoId)
                .contains("\"itemId\":" + items.get(0).get("id")).contains("\"mesa\":5");
        sinRespuesta(500);

        assertThat(llamar(HttpMethod.DELETE, url + items.get(2).get("id"), tokenAdmin(), Map.of("motivo", "Prueba"),
                Map.class).getStatusCode()).isEqualTo(HttpStatus.OK);
        sinRespuesta(1000);

        assertThat(llamar(HttpMethod.DELETE, url + items.get(1).get("id"), tokenAdmin(), Map.of("motivo", "Prueba"),
                Map.class).getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(siguiente()).startsWith("MESSAGE").contains("destination:/topic/cocina")
                .contains("\"tipo\":\"PEDIDO_ANULADO\"").contains("\"pedidoId\":" + pedidoId)
                .contains("\"cuentaId\":" + cuentaId).contains("\"mesa\":5");
        sinRespuesta(1000);
        liberarMesa(5);
    }

    // ---- HU-16: avisos al mozo en /topic/pedidos-listos y estado de mesa en /topic/mesas ----

    private static boolean hay(List<String> frames, String destino, String... partes) {
        return frames.stream().anyMatch(f -> f.startsWith("MESSAGE") && f.contains("destination:" + destino)
                && java.util.Arrays.stream(partes).allMatch(f::contains));
    }

    /**
     * Abrir la mesa -> OCUPADA; LISTO -> PEDIDO_LISTO + mesa PEDIDO_LISTO; DESHACER -> PEDIDO_LISTO_DESHECHO + mesa
     * OCUPADA; LISTO otra vez; ENTREGADO -> PEDIDO_ENTREGADO + mesa OCUPADA. Un 409 no publica nada.
     */
    @Test
    @SuppressWarnings("rawtypes")
    void cicloListoDeshacerEntregar_avisaAlMozoYCambiaLaMesa_hu16() throws Exception {
        liberarMesa(5);
        String mozo = tokenDe("MOZO");
        String cocina = tokenDe("COCINA");
        abrir(null);
        connect(mozo);
        assertThat(siguiente()).startsWith("CONNECTED");
        subscribe("/topic/mesas", "sub-mesas");
        subscribe("/topic/pedidos-listos", "sub-listos");
        sinRespuesta(500);

        ResponseEntity<Map> r = llamar(HttpMethod.POST, "/api/v1/pedidos/mesa", mozo, Map.of("mesa", 5,
                "items", List.of(Map.of("productoId", productoId("Ceviche de pescado"), "cantidad", 1))), Map.class);
        Number pedidoId = (Number) ((Map) r.getBody().get("pedido")).get("id");
        Number cuentaId = (Number) r.getBody().get("cuentaId");
        assertThat(siguiente()).startsWith("MESSAGE").contains("destination:/topic/mesas")
                .contains("\"tipo\":\"MESA_ESTADO_CAMBIADO\"").contains("\"mesa\":5")
                .contains("\"estado\":\"OCUPADA\"");
        String url = "/api/v1/pedidos/" + pedidoId + "/estado";

        assertThat(llamar(HttpMethod.PATCH, url, mozo, Map.of("accion", "MARCAR_ENTREGADO"), Map.class)
                .getStatusCode()).as("aun no esta listo").isEqualTo(HttpStatus.CONFLICT);
        sinRespuesta(1000);

        llamar(HttpMethod.PATCH, url, cocina, Map.of("accion", "MARCAR_LISTO"), Map.class);
        List<String> listo = siguientes(2);
        assertThat(hay(listo, "/topic/pedidos-listos", "\"tipo\":\"PEDIDO_LISTO\"", "\"pedidoId\":" + pedidoId,
                "\"cuentaId\":" + cuentaId, "\"mesa\":5")).as(listo.toString()).isTrue();
        assertThat(hay(listo, "/topic/mesas", "\"estado\":\"PEDIDO_LISTO\"")).as(listo.toString()).isTrue();

        llamar(HttpMethod.PATCH, url, cocina, Map.of("accion", "DESHACER_LISTO"), Map.class);
        List<String> deshecho = siguientes(2);
        assertThat(hay(deshecho, "/topic/pedidos-listos", "\"tipo\":\"PEDIDO_LISTO_DESHECHO\"",
                "\"pedidoId\":" + pedidoId)).as(deshecho.toString()).isTrue();
        assertThat(hay(deshecho, "/topic/mesas", "\"estado\":\"OCUPADA\"")).as(deshecho.toString()).isTrue();

        llamar(HttpMethod.PATCH, url, cocina, Map.of("accion", "MARCAR_LISTO"), Map.class);
        siguientes(2);
        assertThat(llamar(HttpMethod.PATCH, url, mozo, Map.of("accion", "MARCAR_ENTREGADO"), Map.class)
                .getStatusCode()).isEqualTo(HttpStatus.OK);
        List<String> entregado = siguientes(2);
        assertThat(hay(entregado, "/topic/pedidos-listos", "\"tipo\":\"PEDIDO_ENTREGADO\"",
                "\"pedidoId\":" + pedidoId)).as(entregado.toString()).isTrue();
        assertThat(hay(entregado, "/topic/mesas", "\"estado\":\"OCUPADA\"")).as(entregado.toString()).isTrue();
        sinRespuesta(1000);
        liberarMesa(5);
    }

    /**
     * fix/errores-entrada: anular el ultimo item de un pedido LISTO lo deja ANULADO; el mozo recibe PEDIDO_ANULADO en
     * /topic/pedidos-listos (quita el aviso de llevarlo) y la mesa vuelve a OCUPADA.
     */
    @Test
    @SuppressWarnings({"rawtypes", "unchecked"})
    void anularUltimoItemDeUnPedidoListo_avisaAlMozoPedidoAnulado_hu12_hu16() throws Exception {
        liberarMesa(5);
        String mozo = tokenDe("MOZO");
        ResponseEntity<Map> r = llamar(HttpMethod.POST, "/api/v1/pedidos/mesa", mozo, Map.of("mesa", 5,
                "items", List.of(Map.of("productoId", productoId("Ceviche de pescado"), "cantidad", 1))), Map.class);
        Number cuentaId = (Number) r.getBody().get("cuentaId");
        Map pedido = (Map) r.getBody().get("pedido");
        Number pedidoId = (Number) pedido.get("id");
        Object itemId = ((List<Map>) pedido.get("items")).get(0).get("id");
        llamar(HttpMethod.PATCH, "/api/v1/pedidos/" + pedidoId + "/estado", tokenDe("COCINA"),
                Map.of("accion", "MARCAR_LISTO"), Map.class);
        abrir(null);
        connect(mozo);
        assertThat(siguiente()).startsWith("CONNECTED");
        subscribe("/topic/mesas", "sub-mesas");
        subscribe("/topic/pedidos-listos", "sub-listos");
        sinRespuesta(500);

        assertThat(llamar(HttpMethod.DELETE, "/api/v1/pedidos/" + pedidoId + "/items/" + itemId, tokenAdmin(),
                Map.of("motivo", "Llego frio"), Map.class).getStatusCode()).isEqualTo(HttpStatus.OK);

        List<String> anulado = siguientes(2);
        assertThat(hay(anulado, "/topic/pedidos-listos", "\"tipo\":\"PEDIDO_ANULADO\"", "\"pedidoId\":" + pedidoId,
                "\"cuentaId\":" + cuentaId, "\"mesa\":5", "\"en\":")).as(anulado.toString()).isTrue();
        assertThat(hay(anulado, "/topic/pedidos-listos", "\"cliente\"")).as("campo nulo omitido").isFalse();
        assertThat(hay(anulado, "/topic/mesas", "\"estado\":\"OCUPADA\"")).as(anulado.toString()).isTrue();
        sinRespuesta(1000);
        liberarMesa(5);
    }

    /**
     * fix/aviso-anulacion-cuenta: anular una cuenta (HU-31) no revierte lo LISTO (RN-20), pero por cada pedido LISTO el
     * mozo recibe PEDIDO_ANULADO en /topic/pedidos-listos tras el commit. El PENDIENTE sale de la cola (solo cocina) y
     * la mesa queda LIBRE.
     */
    @Test
    @SuppressWarnings("rawtypes")
    void anularCuentaConPedidosListos_avisaAlMozoPedidoAnuladoPorCadaUno_hu31() throws Exception {
        liberarMesa(5);
        String mozo = tokenDe("MOZO");
        String cocina = tokenDe("COCINA");
        Map<String, Object> ceviche = Map.of("productoId", productoId("Ceviche de pescado"), "cantidad", 1);
        ResponseEntity<Map> r = llamar(HttpMethod.POST, "/api/v1/pedidos/mesa", mozo,
                Map.of("mesa", 5, "items", List.of(ceviche)), Map.class);
        Number cuentaId = (Number) r.getBody().get("cuentaId");
        Number listo1 = (Number) ((Map) r.getBody().get("pedido")).get("id");
        Number listo2 = (Number) ((Map) llamar(HttpMethod.POST, "/api/v1/cuentas/" + cuentaId + "/pedidos", mozo,
                Map.of("items", List.of(ceviche)), Map.class).getBody().get("pedido")).get("id");
        Number pendiente = (Number) ((Map) llamar(HttpMethod.POST, "/api/v1/cuentas/" + cuentaId + "/pedidos", mozo,
                Map.of("items", List.of(ceviche)), Map.class).getBody().get("pedido")).get("id");
        for (Number listo : List.of(listo1, listo2)) {
            llamar(HttpMethod.PATCH, "/api/v1/pedidos/" + listo + "/estado", cocina, Map.of("accion", "MARCAR_LISTO"),
                    Map.class);
        }
        abrir(null);
        connect(mozo);
        assertThat(siguiente()).startsWith("CONNECTED");
        subscribe("/topic/mesas", "sub-mesas");
        subscribe("/topic/pedidos-listos", "sub-listos");
        sinRespuesta(500);

        assertThat(llamar(HttpMethod.POST, "/api/v1/cuentas/" + cuentaId + "/anulacion", tokenAdmin(),
                Map.of("motivo", "Se fueron"), Map.class).getStatusCode()).isEqualTo(HttpStatus.OK);

        List<String> frames = siguientes(3);
        for (Number listo : List.of(listo1, listo2)) {
            assertThat(hay(frames, "/topic/pedidos-listos", "\"tipo\":\"PEDIDO_ANULADO\"", "\"pedidoId\":" + listo,
                    "\"cuentaId\":" + cuentaId, "\"mesa\":5", "\"en\":")).as(frames.toString()).isTrue();
        }
        assertThat(hay(frames, "/topic/pedidos-listos", "\"pedidoId\":" + pendiente)).as("el PENDIENTE no tenia aviso")
                .isFalse();
        assertThat(hay(frames, "/topic/mesas", "\"estado\":\"LIBRE\"")).as(frames.toString()).isTrue();
        sinRespuesta(1000);
        liberarMesa(5);
    }

    /** Con otro pedido de la misma mesa ya listo, marcar el segundo avisa al mozo pero la mesa no cambia de estado. */
    @Test
    @SuppressWarnings("rawtypes")
    void segundoPedidoListo_mesaSinCambio_noSePublicaEnMesas_hu16() throws Exception {
        liberarMesa(5);
        String mozo = tokenDe("MOZO");
        String cocina = tokenDe("COCINA");
        Map<String, Object> ceviche = Map.of("productoId", productoId("Ceviche de pescado"), "cantidad", 1);
        ResponseEntity<Map> r = llamar(HttpMethod.POST, "/api/v1/pedidos/mesa", mozo,
                Map.of("mesa", 5, "items", List.of(ceviche)), Map.class);
        Number cuentaId = (Number) r.getBody().get("cuentaId");
        Number primero = (Number) ((Map) r.getBody().get("pedido")).get("id");
        Number segundo = (Number) ((Map) llamar(HttpMethod.POST, "/api/v1/cuentas/" + cuentaId + "/pedidos", mozo,
                Map.of("items", List.of(ceviche)), Map.class).getBody().get("pedido")).get("id");
        llamar(HttpMethod.PATCH, "/api/v1/pedidos/" + primero + "/estado", cocina, Map.of("accion", "MARCAR_LISTO"),
                Map.class);
        abrir(null);
        connect(mozo);
        assertThat(siguiente()).startsWith("CONNECTED");
        subscribe("/topic/mesas", "sub-mesas");
        subscribe("/topic/pedidos-listos", "sub-listos");
        sinRespuesta(500);

        llamar(HttpMethod.PATCH, "/api/v1/pedidos/" + segundo + "/estado", cocina, Map.of("accion", "MARCAR_LISTO"),
                Map.class);

        assertThat(siguiente()).startsWith("MESSAGE").contains("destination:/topic/pedidos-listos")
                .contains("\"pedidoId\":" + segundo);
        sinRespuesta(1000);
        liberarMesa(5);
    }

    /** Los avisos al mozo no le llegan a cocina: /topic/pedidos-listos es solo MOZO y ADMIN. */
    @Test
    void cocinaNoPuedeSuscribirseAPedidosListos_error() throws Exception {
        abrir(null);
        connect(tokenDe("COCINA"));
        assertThat(siguiente()).startsWith("CONNECTED");
        subscribe("/topic/pedidos-listos");
        assertThat(siguiente()).startsWith("ERROR");
    }

    /** B-04: MOZO puede suscribirse a /topic/avisos para ver en vivo cuando cocina prepara o termina un insumo. */
    @Test
    @SuppressWarnings("rawtypes")
    void cambioDeEstadoDelAviso_llegaAMozo_b04() throws Exception {
        String nombre = unico("Ceviche");
        long insumo = crearInsumo(nombre, true);
        String mozo = tokenDe("MOZO");
        var aviso = llamar(HttpMethod.POST, "/api/v1/avisos", mozo,
                Map.of("insumoId", insumo, "prioridad", "NORMAL"), Map.class);
        long avisoId = ((Number) aviso.getBody().get("id")).longValue();
        try {
            abrir(null);
            connect(mozo);
            assertThat(siguiente()).startsWith("CONNECTED");
            subscribe("/topic/avisos");
            sinRespuesta(500);

            var r = llamar(HttpMethod.PATCH, "/api/v1/avisos/" + avisoId + "/estado", tokenDe("COCINA"),
                    Map.of("estado", "PREPARANDO"), Map.class);
            assertThat(r.getStatusCode()).isEqualTo(HttpStatus.OK);

            assertThat(siguiente()).startsWith("MESSAGE").contains("destination:/topic/avisos")
                    .contains("\"id\":" + avisoId).contains("\"insumo\":\"" + nombre + "\"")
                    .contains("\"estado\":\"PREPARANDO\"");
        } finally {
            borrarInsumo(insumo);
        }
    }

    /** HU-06: agotar un plato avisa a cocina tras el commit; marcarlo igual otra vez no publica nada. */
    @Test
    @SuppressWarnings("rawtypes")
    void agotarProducto_publicaEnCocina_hu06() throws Exception {
        String nombre = unico("Causa");
        Number id = (Number) llamar(HttpMethod.POST, "/api/v1/productos", tokenAdmin(),
                Map.of("nombre", nombre, "categoria", "PLATO", "precio", 9), Map.class).getBody().get("id");
        cocinaEscuchando();

        assertThat(llamar(HttpMethod.PATCH, "/api/v1/productos/" + id + "/disponibilidad", tokenDe("COCINA"),
                Map.of("disponible", false), Map.class).getStatusCode()).isEqualTo(HttpStatus.OK);

        assertThat(siguiente()).startsWith("MESSAGE").contains("destination:/topic/cocina")
                .contains("\"tipo\":\"PRODUCTO_AGOTADO\"").contains("\"productoId\":" + id)
                .contains("\"nombre\":\"" + nombre + "\"");

        llamar(HttpMethod.PATCH, "/api/v1/productos/" + id + "/disponibilidad", tokenDe("COCINA"),
                Map.of("disponible", false), Map.class);
        sinRespuesta(1000);
    }

    /** Un para llevar sin pagar nunca llego a cocina (RN-03): anularlo no le dice nada. */
    @Test
    void anularParaLlevarSinPagar_noPublicaEnCocina_hu31() throws Exception {
        String cliente = unico("Rosa");
        Number cuentaId = (Number) pedirParaLlevar(cliente).get("cuentaId");
        cocinaEscuchando();

        assertThat(llamar(HttpMethod.POST, "/api/v1/cuentas/" + cuentaId + "/anulacion", tokenAdmin(),
                Map.of("motivo", "No volvio"), Map.class).getStatusCode()).isEqualTo(HttpStatus.OK);

        sinRespuesta(1000);
        borrarCuentasDeCliente(cliente);
    }

    @SuppressWarnings("rawtypes")
    private Map pedirParaLlevar(String cliente) {
        var r = llamar(HttpMethod.POST, "/api/v1/pedidos/para-llevar", tokenDe("MOZO"), Map.of("cliente", cliente,
                "items", List.of(Map.of("productoId", productoId("Ceviche de pescado"), "cantidad", 1))), Map.class);
        assertThat(r.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        return r.getBody();
    }

    @Test
    void pedidoParaLlevar_sinPagar_noLlegaACocina_rn03() throws Exception {
        String cliente = unico("Rosa");
        cocinaEscuchando();

        pedirParaLlevar(cliente);

        sinRespuesta(1500);
        borrarCuentasDeCliente(cliente);
    }

    /** RN-03 (brecha de HU-08 cerrada en HU-19): al pagar la cuenta para llevar, el pedido llega a cocina. */
    @Test
    void pedidoParaLlevar_alPagarse_llegaACocina_rn03() throws Exception {
        String cliente = unico("Rosa");
        abrirCajaDeHoy();
        cocinaEscuchando();
        Number cuentaId = (Number) pedirParaLlevar(cliente).get("cuentaId");

        var pago = llamar(HttpMethod.POST, "/api/v1/cuentas/" + cuentaId + "/pagos", tokenAdmin(),
                Map.of("metodo", "EFECTIVO", "recibido", 20), Map.class);
        assertThat(pago.getStatusCode()).isEqualTo(HttpStatus.CREATED);

        assertThat(siguiente()).startsWith("MESSAGE").contains("destination:/topic/cocina")
                .contains(cliente).contains("Ceviche de pescado");
        borrarCuentasDeCliente(cliente);
    }
}
