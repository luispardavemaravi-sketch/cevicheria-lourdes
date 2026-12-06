package pe.cevicherialourdes.shared.infrastructure.adapter.in.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import java.nio.charset.StandardCharsets;
import java.util.UUID;

import jakarta.servlet.http.HttpServletResponse;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.mock.web.MockFilterChain;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.web.servlet.HandlerExceptionResolver;

import jakarta.servlet.http.HttpServlet;
import jakarta.servlet.http.HttpServletRequest;

import pe.cevicherialourdes.shared.domain.exception.ReglaNegocioException;
import pe.cevicherialourdes.shared.domain.model.RespuestaHttp;
import pe.cevicherialourdes.shared.domain.port.in.IdempotenciaUseCase;
import pe.cevicherialourdes.shared.domain.port.in.IdempotenciaUseCase.Ejecucion;
import pe.cevicherialourdes.shared.domain.port.in.IdempotenciaUseCase.RespuestaSinExito;

@ExtendWith(MockitoExtension.class)
class IdempotenciaFilterTest {

    private static final String CLAVE = "0b5b3c1e-8a7d-4a51-9a52-2f1f0c4b9d11";
    private static final String CUERPO = "{\"mesa\":5,\"items\":[{\"productoId\":1,\"cantidad\":1}]}";

    @Mock IdempotenciaUseCase idempotencia;
    @Mock HandlerExceptionResolver errores;

    private IdempotenciaFilter filtro() {
        return new IdempotenciaFilter(idempotencia, errores);
    }

    private static MockHttpServletRequest post(String ruta, String clave) {
        MockHttpServletRequest r = new MockHttpServletRequest("POST", ruta);
        r.setContentType("application/json");
        r.setContent(CUERPO.getBytes(StandardCharsets.UTF_8));
        if (clave != null) {
            r.addHeader(IdempotenciaFilter.ENCABEZADO, clave);
        }
        return r;
    }

    /** Un "controller" que lee el cuerpo y responde con el status dado. */
    private static MockFilterChain controller(int status, StringBuilder leido) {
        return new MockFilterChain(new HttpServlet() {
            @Override
            protected void service(HttpServletRequest req, HttpServletResponse res) throws java.io.IOException {
                leido.append(new String(req.getInputStream().readAllBytes(), StandardCharsets.UTF_8));
                res.setStatus(status);
                res.setContentType("application/json");
                res.getWriter().write("{\"cuentaId\":20}");
            }
        });
    }

    @Test
    void soloAplicaALosPostDeLasRutasProtegidas() {
        assertThat(RutasIdempotentes.aplica("POST", "/api/v1/pedidos/mesa")).isTrue();
        assertThat(RutasIdempotentes.aplica("POST", "/api/v1/pedidos/para-llevar")).isTrue();
        assertThat(RutasIdempotentes.aplica("POST", "/api/v1/cuentas/20/pedidos")).isTrue();
        assertThat(RutasIdempotentes.aplica("POST", "/api/v1/cuentas/20/pagos")).isTrue();
        assertThat(RutasIdempotentes.aplica("GET", "/api/v1/pedidos/mesa")).isFalse();
        assertThat(RutasIdempotentes.aplica("POST", "/api/v1/avisos")).isFalse();
        assertThat(RutasIdempotentes.aplica("POST", "/api/v1/cuentas/20/taper")).as("HU-13 crea un pedido").isTrue();
        assertThat(RutasIdempotentes.aplica("POST", "/api/v1/cuentas/20/anulacion")).isFalse();
        assertThat(RutasIdempotentes.aplica("POST", "/api/v1/gastos")).as("HU-22").isTrue();
        assertThat(RutasIdempotentes.aplica("POST", "/api/v1/auth/login")).isFalse();
    }

    /** Simula el caso de uso: ejecuta la operacion (la cadena) y, si es 2xx, la "confirma". */
    private void ejecutaLaCadena() {
        when(idempotencia.ejecutar(eq(UUID.fromString(CLAVE)), anyString(), any())).thenAnswer(i -> {
            RespuestaHttp r = i.<IdempotenciaUseCase.Operacion>getArgument(2).ejecutar();
            if (!r.esExito()) {
                throw new RespuestaSinExito(r);
            }
            return new Ejecucion(r, false);
        });
    }

    @Test
    void primeraVez_ejecutaDentroDelCasoDeUso_yEnviaLaRespuestaConfirmada() throws Exception {
        ejecutaLaCadena();
        StringBuilder leido = new StringBuilder();
        MockHttpServletResponse res = new MockHttpServletResponse();

        filtro().doFilter(post("/api/v1/pedidos/mesa", CLAVE), res, controller(201, leido));

        assertThat(leido).as("el controller lee el cuerpo").hasToString(CUERPO);
        assertThat(res.getStatus()).isEqualTo(201);
        assertThat(res.getContentAsString()).isEqualTo("{\"cuentaId\":20}");
        assertThat(res.getHeader(IdempotenciaFilter.REPETIDA)).isNull();
    }

    @Test
    void reintento_devuelveLaGuardada_sinEjecutar() throws Exception {
        when(idempotencia.ejecutar(any(), anyString(), any())).thenReturn(new Ejecucion(
                new RespuestaHttp(201, "application/json", "{\"cuentaId\":20}"), true));
        StringBuilder leido = new StringBuilder();
        MockHttpServletResponse res = new MockHttpServletResponse();

        filtro().doFilter(post("/api/v1/pedidos/mesa", CLAVE), res, controller(201, leido));

        assertThat(leido).as("no se ejecuta").isEmpty();
        assertThat(res.getStatus()).isEqualTo(201);
        assertThat(res.getHeader(IdempotenciaFilter.REPETIDA)).isEqualTo("true");
        assertThat(res.getContentAsString()).isEqualTo("{\"cuentaId\":20}");
    }

    @Test
    void respuestaDeError_seEnviaTalCual_yaRevertida() throws Exception {
        ejecutaLaCadena();
        MockHttpServletResponse res = new MockHttpServletResponse();

        filtro().doFilter(post("/api/v1/pedidos/mesa", CLAVE), res, controller(409, new StringBuilder()));

        assertThat(res.getStatus()).isEqualTo(409);
        assertThat(res.getContentAsString()).isEqualTo("{\"cuentaId\":20}");
        verifyNoInteractions(errores);
    }

    /** El 201 que armo el controller no se envia si guardar la respuesta (o el commit) fallo: se revirtio. */
    @Test
    void fallaAlConfirmar_noSeEnviaEl2xx_sinoElError() throws Exception {
        IllegalStateException falla = new IllegalStateException("no se pudo guardar la respuesta");
        when(idempotencia.ejecutar(any(), anyString(), any())).thenAnswer(i -> {
            i.<IdempotenciaUseCase.Operacion>getArgument(2).ejecutar();
            throw falla;
        });
        MockHttpServletRequest req = post("/api/v1/pedidos/mesa", CLAVE);
        MockHttpServletResponse res = new MockHttpServletResponse();

        filtro().doFilter(req, res, controller(201, new StringBuilder()));

        verify(errores).resolveException(eq(req), eq(res), isNull(), eq(falla));
        assertThat(res.getContentAsString()).as("el cuerpo del 201 no se envia").isEmpty();
        assertThat(res.getStatus()).isNotEqualTo(201);
    }

    @Test
    void sinHeader_400_porElHandler_sinReservar() throws Exception {
        MockHttpServletRequest req = post("/api/v1/pedidos/mesa", null);
        MockHttpServletResponse res = new MockHttpServletResponse();

        filtro().doFilter(req, res, controller(201, new StringBuilder()));

        ArgumentCaptor<Exception> error = ArgumentCaptor.forClass(Exception.class);
        verify(errores).resolveException(eq(req), eq(res), isNull(), error.capture());
        assertThat(error.getValue()).isInstanceOf(SolicitudInvalidaException.class)
                .hasFieldOrPropertyWithValue("codigo", "IDEMPOTENCY_KEY_REQUERIDA");
        verifyNoInteractions(idempotencia);
    }

    @Test
    void headerQueNoEsUuid_400() throws Exception {
        for (String invalida : new String[] {"abc", "1-1-1-1-1", "  "}) {
            MockHttpServletRequest req = post("/api/v1/pedidos/mesa", invalida);
            filtro().doFilter(req, new MockHttpServletResponse(), controller(201, new StringBuilder()));
        }
        ArgumentCaptor<Exception> error = ArgumentCaptor.forClass(Exception.class);
        verify(errores, org.mockito.Mockito.times(3)).resolveException(any(), any(), isNull(), error.capture());
        assertThat(error.getAllValues()).extracting("codigo")
                .containsExactly("IDEMPOTENCY_KEY_INVALIDA", "IDEMPOTENCY_KEY_INVALIDA", "IDEMPOTENCY_KEY_REQUERIDA");
        verifyNoInteractions(idempotencia);
    }

    @Test
    void cuerpoDistinto_422_porElHandler() throws Exception {
        ReglaNegocioException reutilizada = new ReglaNegocioException("IDEMPOTENCY_KEY_REUTILIZADA", "Otra");
        when(idempotencia.ejecutar(any(), anyString(), any())).thenThrow(reutilizada);
        StringBuilder leido = new StringBuilder();

        filtro().doFilter(post("/api/v1/pedidos/mesa", CLAVE), new MockHttpServletResponse(), controller(201, leido));

        verify(errores).resolveException(any(), any(), isNull(), eq(reutilizada));
        assertThat(leido).isEmpty();
    }

    @Test
    void cuerpoDeMasDe64KB_413() throws Exception {
        MockHttpServletRequest req = post("/api/v1/pedidos/mesa", CLAVE);
        req.setContent(new byte[IdempotenciaFilter.CUERPO_MAXIMO + 1]);

        filtro().doFilter(req, new MockHttpServletResponse(), controller(201, new StringBuilder()));

        ArgumentCaptor<Exception> error = ArgumentCaptor.forClass(Exception.class);
        verify(errores).resolveException(any(), any(), isNull(), error.capture());
        assertThat(error.getValue()).hasFieldOrPropertyWithValue("codigo", "CUERPO_DEMASIADO_GRANDE");
    }

    @Test
    void otraRuta_noExigeHeader() throws Exception {
        MockHttpServletRequest req = new MockHttpServletRequest("POST", "/api/v1/avisos");
        MockHttpServletResponse res = new MockHttpServletResponse();

        filtro().doFilter(req, res, controller(201, new StringBuilder()));

        assertThat(res.getStatus()).isEqualTo(201);
        verifyNoInteractions(idempotencia, errores);
    }

    @Test
    void huella_cambiaConCuerpoRutaYUsuario() {
        MockHttpServletRequest a = post("/api/v1/pedidos/mesa", CLAVE);
        String base = IdempotenciaFilter.huella(a, CUERPO.getBytes(StandardCharsets.UTF_8));

        assertThat(IdempotenciaFilter.huella(a, CUERPO.getBytes(StandardCharsets.UTF_8))).isEqualTo(base).hasSize(64);
        assertThat(IdempotenciaFilter.huella(a, "{}".getBytes(StandardCharsets.UTF_8))).isNotEqualTo(base);
        assertThat(IdempotenciaFilter.huella(post("/api/v1/pedidos/para-llevar", CLAVE),
                CUERPO.getBytes(StandardCharsets.UTF_8))).isNotEqualTo(base);
    }
}
