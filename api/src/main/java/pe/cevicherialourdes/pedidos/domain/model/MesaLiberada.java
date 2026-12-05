package pe.cevicherialourdes.pedidos.domain.model;

import java.time.Instant;

/** Evento (HU-19): se pago la cuenta de la mesa y queda libre para otra (RN-04, RN-13). */
public record MesaLiberada(int mesa, Long cuentaId, Instant liberadaEn) {
}
