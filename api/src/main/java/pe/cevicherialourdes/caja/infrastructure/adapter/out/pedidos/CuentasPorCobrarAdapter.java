package pe.cevicherialourdes.caja.infrastructure.adapter.out.pedidos;

import java.time.Instant;

import org.springframework.stereotype.Component;

import pe.cevicherialourdes.caja.domain.model.CuentaPorCobrar;
import pe.cevicherialourdes.caja.domain.model.CuentasSinCobrar;
import pe.cevicherialourdes.caja.domain.port.out.CuentasPorCobrar;
import pe.cevicherialourdes.pedidos.domain.port.in.LiquidarCuentaUseCase;
import pe.cevicherialourdes.shared.domain.model.Paginacion;

/** Puente al contexto {@code pedidos} por su puerto de entrada (nunca por sus repositorios). */
@Component
class CuentasPorCobrarAdapter implements CuentasPorCobrar {

    private final LiquidarCuentaUseCase liquidar;

    CuentasPorCobrarAdapter(LiquidarCuentaUseCase liquidar) {
        this.liquidar = liquidar;
    }

    @Override
    public CuentaPorCobrar buscar(Long cuentaId) {
        var c = liquidar.porCobrar(cuentaId);
        return new CuentaPorCobrar(c.id(), c.mesa(), c.cliente(), c.total(), c.version());
    }

    @Override
    public void marcarPagada(CuentaPorCobrar cuenta, Instant ahora) {
        liquidar.marcarPagada(cuenta.id(), cuenta.version(), ahora);
    }

    @Override
    public CuentasSinCobrar sinCobrar() {
        var pagina = liquidar.abiertas(new Paginacion(0, CuentasSinCobrar.LIMITE));
        return new CuentasSinCobrar(pagina.totalElementos(), pagina.contenido().stream()
                .map(c -> new CuentasSinCobrar.CuentaSinCobrar(c.id(), c.tipo().name(), c.mesa(), c.cliente(),
                        c.total().monto(), c.abiertaEn()))
                .toList());
    }
}
