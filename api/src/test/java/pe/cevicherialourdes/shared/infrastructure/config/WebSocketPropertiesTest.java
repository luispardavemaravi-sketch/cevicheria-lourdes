package pe.cevicherialourdes.shared.infrastructure.config;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.List;

import org.junit.jupiter.api.Test;

class WebSocketPropertiesTest {

    @Test
    void sinOrigenes_laAppNoArranca() {
        assertThatThrownBy(() -> new WebSocketProperties(null)).isInstanceOf(IllegalStateException.class);
        assertThatThrownBy(() -> new WebSocketProperties(List.of(" "))).isInstanceOf(IllegalStateException.class);
    }

    @Test
    void comodin_rechazado() {
        assertThatThrownBy(() -> new WebSocketProperties(List.of("*"))).isInstanceOf(IllegalStateException.class);
        assertThatThrownBy(() -> new WebSocketProperties(List.of("https://*.cevicheria.pe")))
                .isInstanceOf(IllegalStateException.class);
    }

    @Test
    void origenesExactos_seLimpian() {
        assertThat(new WebSocketProperties(List.of(" http://localhost:4200 ", "https://caja.local")).origenesPermitidos())
                .containsExactly("http://localhost:4200", "https://caja.local");
    }
}
