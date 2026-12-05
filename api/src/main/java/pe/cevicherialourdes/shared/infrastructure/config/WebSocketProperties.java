package pe.cevicherialourdes.shared.infrastructure.config;

import java.util.List;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Origenes desde los que se acepta el handshake de /ws (WS_ALLOWED_ORIGINS, separados por coma).
 * Obligatoria y nunca "*": sin ella la aplicacion no arranca.
 */
@ConfigurationProperties(prefix = "app.ws")
public record WebSocketProperties(List<String> origenesPermitidos) {

    public WebSocketProperties {
        List<String> limpios = origenesPermitidos == null ? List.of()
                : origenesPermitidos.stream().map(String::strip).filter(o -> !o.isEmpty()).toList();
        if (limpios.isEmpty()) {
            throw new IllegalStateException("WS_ALLOWED_ORIGINS es obligatoria (ej. http://localhost:4200)");
        }
        if (limpios.stream().anyMatch(o -> o.contains("*"))) {
            throw new IllegalStateException("WS_ALLOWED_ORIGINS no admite comodines (*): lista los origenes exactos");
        }
        origenesPermitidos = limpios;
    }
}
