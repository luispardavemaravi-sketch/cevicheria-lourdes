package pe.cevicherialourdes.support;

import java.util.Map;
import java.util.UUID;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.testcontainers.containers.PostgreSQLContainer;

/**
 * Base de las pruebas *IT: un unico PostgreSQL 17 para toda la corrida (se arranca una vez y lo
 * reutilizan todas las clases que heredan) y un unico contexto de Spring (mismas propiedades).
 * Cada prueba debe usar datos propios (nombres unicos) o limpiar lo que crea.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = {
        "app.admin.username=" + IntegracionBase.ADMIN_USERNAME,
        "app.admin.pin=" + IntegracionBase.ADMIN_PIN
})
public abstract class IntegracionBase {

    protected static final String ADMIN_USERNAME = "mama";
    protected static final String ADMIN_PIN = "2468";

    @ServiceConnection
    protected static final PostgreSQLContainer<?> POSTGRES = new PostgreSQLContainer<>("postgres:17-alpine");

    static {
        POSTGRES.start();
    }

    @Autowired protected TestRestTemplate http;
    @Autowired protected JdbcTemplate jdbc;
    @Autowired protected PasswordEncoder pinEncoder;

    /** Sufijo aleatorio corto para que los datos de una prueba no choquen con los de otra. */
    protected static String unico(String base) {
        return base + " " + UUID.randomUUID().toString().substring(0, 8);
    }

    protected String tokenAdmin() {
        return token(ADMIN_USERNAME, ADMIN_PIN);
    }

    /** Crea un usuario activo del rol indicado y devuelve su token. */
    protected String tokenDe(String rol) {
        String username = "u" + UUID.randomUUID().toString().replace("-", "").substring(0, 12);
        jdbc.update("INSERT INTO usuario (nombre, username, pin_hash, rol) VALUES (?, ?, ?, ?)",
                "Prueba " + rol, username, pinEncoder.encode("1357"), rol);
        return token(username, "1357");
    }

    @SuppressWarnings("rawtypes")
    protected String token(String username, String pin) {
        ResponseEntity<Map> r = http.postForEntity("/api/v1/auth/login",
                Map.of("username", username, "pin", pin), Map.class);
        return (String) r.getBody().get("token");
    }

    /** Las mesas son 14 y la base es compartida: cada prueba que abre una mesa la libera antes. */
    protected void liberarMesa(int mesa) {
        jdbc.update("""
                DELETE FROM detalle_sin_acompanamiento WHERE detalle_id IN
                  (SELECT d.id FROM detalle_pedido d JOIN pedido p ON p.id = d.pedido_id
                   JOIN cuenta c ON c.id = p.cuenta_id WHERE c.mesa_numero = ?)""", mesa);
        jdbc.update("""
                DELETE FROM detalle_pedido WHERE pedido_id IN
                  (SELECT p.id FROM pedido p JOIN cuenta c ON c.id = p.cuenta_id WHERE c.mesa_numero = ?)""", mesa);
        jdbc.update("DELETE FROM pedido WHERE cuenta_id IN (SELECT id FROM cuenta WHERE mesa_numero = ?)", mesa);
        jdbc.update("DELETE FROM pago WHERE cuenta_id IN (SELECT id FROM cuenta WHERE mesa_numero = ?)", mesa);
        jdbc.update("DELETE FROM cuenta WHERE mesa_numero = ?", mesa);
    }

    /** RN-14: el dia operativo de hoy en Lima. */
    protected static java.time.LocalDate hoyEnLima() {
        return java.time.LocalDate.now(java.time.ZoneId.of("America/Lima"));
    }

    /** RN-11: deja abierta la caja de hoy (la crea o la reabre directo en la base) para poder cobrar. */
    protected long abrirCajaDeHoy() {
        return jdbc.queryForObject("""
                INSERT INTO caja (fecha, monto_inicial, estado, abierta_en, abierta_por)
                VALUES (?, 0, 'ABIERTA', now(), ?)
                ON CONFLICT (fecha) DO UPDATE SET estado = 'ABIERTA', cerrada_en = NULL, cerrada_por = NULL,
                  efectivo_contado = NULL, diferencia = NULL, observacion = NULL
                RETURNING id""", Long.class, hoyEnLima(), idAdmin());
    }

    /** Id del usuario de un token ("sub"). Solo lee el token: la firma ya la valido la API al emitirlo. */
    protected static long usuarioDe(String token) {
        try {
            return Long.parseLong(com.nimbusds.jwt.SignedJWT.parse(token).getJWTClaimsSet().getSubject());
        } catch (java.text.ParseException ex) {
            throw new IllegalArgumentException("token ilegible", ex);
        }
    }

    /** Id del ADMIN inicial (el de {@link #tokenAdmin()}). */
    protected long idAdmin() {
        return jdbc.queryForObject("SELECT id FROM usuario WHERE username = ?", Long.class, ADMIN_USERNAME);
    }

    /** Borra la caja de hoy (y sus pagos) para que una prueba pueda abrirla. */
    protected void borrarCajaDeHoy() {
        jdbc.update("DELETE FROM pago WHERE caja_id IN (SELECT id FROM caja WHERE fecha = ?)", hoyEnLima());
        jdbc.update("DELETE FROM caja WHERE fecha = ?", hoyEnLima());
    }

    /** Borra las cuentas para llevar (y sus pedidos) de un cliente; las pruebas usan nombres unicos. */
    protected void borrarCuentasDeCliente(String cliente) {
        jdbc.update("""
                DELETE FROM detalle_sin_acompanamiento WHERE detalle_id IN
                  (SELECT d.id FROM detalle_pedido d JOIN pedido p ON p.id = d.pedido_id
                   JOIN cuenta c ON c.id = p.cuenta_id WHERE c.cliente_nombre = ?)""", cliente);
        jdbc.update("""
                DELETE FROM detalle_pedido WHERE pedido_id IN
                  (SELECT p.id FROM pedido p JOIN cuenta c ON c.id = p.cuenta_id WHERE c.cliente_nombre = ?)""",
                cliente);
        jdbc.update("DELETE FROM pedido WHERE cuenta_id IN (SELECT id FROM cuenta WHERE cliente_nombre = ?)", cliente);
        jdbc.update("DELETE FROM pago WHERE cuenta_id IN (SELECT id FROM cuenta WHERE cliente_nombre = ?)", cliente);
        jdbc.update("DELETE FROM cuenta WHERE cliente_nombre = ?", cliente);
    }

    /** Insumo propio de la prueba (nombre unico), para no chocar con RN-15 en los de la semilla. */
    protected long crearInsumo(String nombre, boolean activo) {
        return jdbc.queryForObject("INSERT INTO insumo (nombre, orden, activo) VALUES (?, 99, ?) RETURNING id",
                Long.class, nombre, activo);
    }

    protected void borrarInsumo(long insumoId) {
        jdbc.update("DELETE FROM aviso_insumo WHERE insumo_id = ?", insumoId);
        jdbc.update("DELETE FROM insumo WHERE id = ?", insumoId);
    }

    /** Id de un producto de la carta inicial (V2). */
    protected long productoId(String nombre) {
        return jdbc.queryForObject("SELECT id FROM producto WHERE nombre = ?", Long.class, nombre);
    }

    /** Id de un acompanamiento de la carta inicial (V2). */
    protected long acompanamientoId(String nombre) {
        return jdbc.queryForObject("SELECT id FROM acompanamiento WHERE nombre = ?", Long.class, nombre);
    }

    protected long presentacionId(String producto, String presentacion) {
        return jdbc.queryForObject("""
                SELECT pr.id FROM presentacion pr JOIN producto p ON p.id = pr.producto_id
                WHERE p.nombre = ? AND pr.nombre = ?""", Long.class, producto, presentacion);
    }

    /** Todo POST lleva un Idempotency-Key nuevo, como lo hara el frontend (issue #14). */
    protected <T> ResponseEntity<T> llamar(HttpMethod metodo, String url, String token, Object cuerpo,
                                           Class<T> tipo) {
        return llamar(metodo, url, token, cuerpo, tipo,
                HttpMethod.POST.equals(metodo) ? java.util.UUID.randomUUID().toString() : null);
    }

    /** @param idempotencyKey null = sin el header */
    protected <T> ResponseEntity<T> llamar(HttpMethod metodo, String url, String token, Object cuerpo,
                                           Class<T> tipo, String idempotencyKey) {
        HttpHeaders headers = new HttpHeaders();
        if (token != null) {
            headers.setBearerAuth(token);
        }
        if (idempotencyKey != null) {
            headers.set("Idempotency-Key", idempotencyKey);
        }
        return http.exchange(url, metodo, new HttpEntity<>(cuerpo, headers), tipo);
    }
}
