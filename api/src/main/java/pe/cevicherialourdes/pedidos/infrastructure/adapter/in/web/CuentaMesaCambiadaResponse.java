package pe.cevicherialourdes.pedidos.infrastructure.adapter.in.web;

import java.math.BigDecimal;

import pe.cevicherialourdes.pedidos.domain.port.in.CambiarMesaUseCase;

public record CuentaMesaCambiadaResponse(Long cuentaId, int mesaOrigen, int mesaDestino, String estado,
                                         BigDecimal total) {

    static CuentaMesaCambiadaResponse de(CambiarMesaUseCase.CuentaCambiadaDeMesa resultado) {
        return new CuentaMesaCambiadaResponse(resultado.cuenta().getId(), resultado.mesaOrigen(),
                resultado.mesaDestino(), resultado.cuenta().getEstado().name(),
                resultado.cuenta().getTotal().monto());
    }
}
