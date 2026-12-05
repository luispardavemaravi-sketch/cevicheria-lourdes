package pe.cevicherialourdes.shared.infrastructure.adapter.in.web;

import java.io.BufferedReader;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.nio.charset.Charset;
import java.nio.charset.StandardCharsets;

import jakarta.servlet.ReadListener;
import jakarta.servlet.ServletInputStream;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletRequestWrapper;

import org.springframework.http.HttpStatus;

/** La solicitud con el cuerpo ya leido (para calcular la huella) y que el controller puede volver a leer. */
final class CuerpoReleible extends HttpServletRequestWrapper {

    private final byte[] cuerpo;

    private CuerpoReleible(HttpServletRequest solicitud, byte[] cuerpo) {
        super(solicitud);
        this.cuerpo = cuerpo;
    }

    static CuerpoReleible de(HttpServletRequest solicitud, int maximo) throws IOException {
        try (InputStream entrada = solicitud.getInputStream()) {
            byte[] leido = entrada.readNBytes(maximo + 1);
            if (leido.length > maximo) {
                throw new SolicitudInvalidaException(HttpStatus.PAYLOAD_TOO_LARGE, "CUERPO_DEMASIADO_GRANDE",
                        "El cuerpo de la solicitud supera " + maximo / 1024 + " KB");
            }
            return new CuerpoReleible(solicitud, leido);
        }
    }

    byte[] cuerpo() {
        return cuerpo.clone();
    }

    @Override
    public ServletInputStream getInputStream() {
        ByteArrayInputStream datos = new ByteArrayInputStream(cuerpo);
        return new ServletInputStream() {
            @Override
            public int read() {
                return datos.read();
            }

            @Override
            public int read(byte[] b, int off, int len) {
                return datos.read(b, off, len);
            }

            @Override
            public boolean isFinished() {
                return datos.available() == 0;
            }

            @Override
            public boolean isReady() {
                return true;
            }

            @Override
            public void setReadListener(ReadListener listener) {
                throw new UnsupportedOperationException("Lectura asincrona no soportada");
            }
        };
    }

    @Override
    public BufferedReader getReader() {
        String codificacion = getCharacterEncoding();
        Charset charset = codificacion == null ? StandardCharsets.UTF_8 : Charset.forName(codificacion);
        return new BufferedReader(new InputStreamReader(getInputStream(), charset));
    }

    @Override
    public int getContentLength() {
        return cuerpo.length;
    }

    @Override
    public long getContentLengthLong() {
        return cuerpo.length;
    }
}
