package pe.cevicherialourdes.shared.infrastructure.adapter.in.web;

import java.util.List;

import org.springframework.http.server.PathContainer;
import org.springframework.web.util.pattern.PathPattern;
import org.springframework.web.util.pattern.PathPatternParser;

/** Issue #14: los POST que exigen Idempotency-Key (crean pedidos o cobran). */
public final class RutasIdempotentes {

    public static final List<String> PLANTILLAS = List.of(
            "/api/v1/pedidos/mesa",
            "/api/v1/pedidos/para-llevar",
            "/api/v1/cuentas/{id}/pedidos",
            "/api/v1/cuentas/{id}/taper",
            "/api/v1/cuentas/{id}/pagos",
            "/api/v1/gastos");

    private static final List<PathPattern> PATRONES =
            PLANTILLAS.stream().map(PathPatternParser.defaultInstance::parse).toList();

    private RutasIdempotentes() {
    }

    public static boolean aplica(String metodo, String ruta) {
        if (!"POST".equals(metodo)) {
            return false;
        }
        PathContainer camino = PathContainer.parsePath(ruta);
        return PATRONES.stream().anyMatch(p -> p.matches(camino));
    }
}
