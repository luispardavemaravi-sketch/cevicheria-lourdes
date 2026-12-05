package pe.cevicherialourdes.shared.domain.model;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.Instant;
import java.util.UUID;

import org.junit.jupiter.api.Test;

import pe.cevicherialourdes.shared.domain.exception.ReglaNegocioException;

class SolicitudIdempotenteTest {

    private static final Instant AHORA = Instant.parse("2026-12-06T15:30:00Z");
    private static final UUID CLAVE = UUID.fromString("0b5b3c1e-8a7d-4a51-9a52-2f1f0c4b9d11");
    private static final RespuestaGuardada CREADO = new RespuestaGuardada(201, "application/json", "{\"id\":1}");

    @Test
    void enProceso_venceA_las24h() {
        SolicitudIdempotente s = SolicitudIdempotente.enProceso(CLAVE, "h1", AHORA);

        assertThat(s.getExpiraEn()).isEqualTo(AHORA.plusSeconds(24 * 3600));
        assertThat(s.estaVencida(AHORA.plusSeconds(24 * 3600 - 1))).isFalse();
        assertThat(s.estaVencida(AHORA.plusSeconds(24 * 3600))).isTrue();
        assertThat(s.completada()).isEmpty();
    }

    @Test
    void repetir_mismaHuellaCompletada_devuelveLaRespuesta() {
        SolicitudIdempotente s = SolicitudIdempotente.reconstituir(CLAVE, "h1", CREADO, AHORA, AHORA.plusSeconds(60));

        assertThat(s.repetir("h1")).isEqualTo(CREADO);
    }

    @Test
    void repetir_otraHuella_422() {
        SolicitudIdempotente s = SolicitudIdempotente.reconstituir(CLAVE, "h1", CREADO, AHORA, AHORA.plusSeconds(60));

        assertThatThrownBy(() -> s.repetir("h2"))
                .isInstanceOf(ReglaNegocioException.class)
                .hasFieldOrPropertyWithValue("codigo", "IDEMPOTENCY_KEY_REUTILIZADA");
    }

    /** Ya no existe "clave bloqueada": una clave confirmada sin respuesta es imposible (misma transaccion). */
    @Test
    void confirmadaSinRespuesta_esUnEstadoImposible() {
        assertThatThrownBy(() -> SolicitudIdempotente.enProceso(CLAVE, "h1", AHORA).repetir("h1"))
                .isInstanceOf(IllegalStateException.class);
    }

    @Test
    void respuestaHttp_soloLas2xxSonExito() {
        assertThat(new RespuestaHttp(201, null, "").esExito()).isTrue();
        assertThat(new RespuestaHttp(409, null, "").esExito()).isFalse();
        assertThat(RespuestaGuardada.de(new RespuestaHttp(201, "application/json", "{}")).aHttp())
                .isEqualTo(new RespuestaHttp(201, "application/json", "{}"));
    }

    @Test
    void soloSeGuardanRespuestas2xx() {
        assertThatThrownBy(() -> new RespuestaGuardada(409, "application/problem+json", "{}"))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> new RespuestaGuardada(199, null, ""))
                .isInstanceOf(IllegalArgumentException.class);
    }
}
