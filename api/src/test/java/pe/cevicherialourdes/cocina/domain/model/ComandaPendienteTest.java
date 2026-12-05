package pe.cevicherialourdes.cocina.domain.model;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import java.util.List;

import org.junit.jupiter.api.Test;

class ComandaPendienteTest {

    private static final Instant LLEGO = Instant.parse("2026-12-06T15:00:00Z");

    private static ComandaPendiente comanda() {
        return new ComandaPendiente(1L, 2L, 5, null, LLEGO, List.of(
                new ComandaPendiente.Item(10L, "Ceviche de pescado", 2, null, null)));
    }

    @Test
    void minutosEsperando_cuentaMinutosCompletos() {
        assertThat(comanda().minutosEsperando(LLEGO.plusSeconds(12 * 60 + 59))).isEqualTo(12);
        assertThat(comanda().minutosEsperando(LLEGO.plusSeconds(59))).isZero();
    }

    @Test
    void minutosEsperando_nuncaNegativo() {
        assertThat(comanda().minutosEsperando(LLEGO.minusSeconds(120))).isZero();
    }

    @Test
    void item_sinNulo_esListaVacia() {
        assertThat(comanda().items().get(0).sin()).isEmpty();
    }
}
