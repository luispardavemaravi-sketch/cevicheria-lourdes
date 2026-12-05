package pe.cevicherialourdes.pedidos.application.usecase;

import java.time.Clock;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import pe.cevicherialourdes.pedidos.domain.model.Cuenta;
import pe.cevicherialourdes.pedidos.domain.model.Pedido;
import pe.cevicherialourdes.pedidos.domain.port.in.CambiarEstadoPedidoUseCase;
import pe.cevicherialourdes.pedidos.domain.port.out.CuentaRepositorio;
import pe.cevicherialourdes.pedidos.domain.port.out.PedidoRepositorio;
import pe.cevicherialourdes.shared.domain.exception.ConflictoNegocioException;
import pe.cevicherialourdes.shared.domain.exception.RecursoNoEncontradoException;

@Service
public class CambiarEstadoPedidoService implements CambiarEstadoPedidoUseCase {

    private static final Logger log = LoggerFactory.getLogger(CambiarEstadoPedidoService.class);

    private final PedidoRepositorio pedidos;
    private final CuentaRepositorio cuentas;
    private final Clock clock;

    public CambiarEstadoPedidoService(PedidoRepositorio pedidos, CuentaRepositorio cuentas, Clock clock) {
        this.pedidos = pedidos;
        this.cuentas = cuentas;
        this.clock = clock;
    }

    /** RN-03: un para llevar sin pagar no esta en la cola, asi que cocina no puede marcarlo. */
    @Override
    @Transactional
    public Pedido marcarListo(Long pedidoId) {
        Pedido pedido = buscar(pedidoId);
        Cuenta cuenta = cuentas.buscarPorId(pedido.getCuentaId())
                .orElseThrow(() -> new IllegalStateException("Pedido " + pedidoId + " sin cuenta"));
        if (!cuenta.estaEnCocina()) {
            throw new ConflictoNegocioException("PARA_LLEVAR_SIN_PAGAR",
                    "El pedido " + pedidoId + " es para llevar y aun no se paga: no esta en la cola (RN-03)");
        }
        pedido.marcarListo(clock.instant());
        Pedido guardado = pedidos.actualizarEstado(pedido);
        log.info("Pedido {} LISTO (version {})", pedidoId, guardado.getVersion());
        return guardado;
    }

    /** La ventana de 10 s se mide con el Clock del backend, no con la hora del cliente. */
    @Override
    @Transactional
    public Pedido deshacerListo(Long pedidoId) {
        Pedido pedido = buscar(pedidoId);
        pedido.deshacerListo(clock.instant());
        Pedido guardado = pedidos.actualizarEstado(pedido);
        log.info("Pedido {} vuelve a PENDIENTE (deshacer LISTO)", pedidoId);
        return guardado;
    }

    private Pedido buscar(Long pedidoId) {
        return pedidos.buscarPorId(pedidoId).orElseThrow(() -> new RecursoNoEncontradoException(
                "PEDIDO_NO_ENCONTRADO", "El pedido " + pedidoId + " no existe"));
    }
}
