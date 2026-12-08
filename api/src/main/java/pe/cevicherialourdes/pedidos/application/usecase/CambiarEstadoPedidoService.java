package pe.cevicherialourdes.pedidos.application.usecase;

import java.time.Clock;
import java.time.Instant;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import pe.cevicherialourdes.pedidos.domain.model.AvisoPedidoListo;
import pe.cevicherialourdes.pedidos.domain.model.Cuenta;
import pe.cevicherialourdes.pedidos.domain.model.EstadoMesa;
import pe.cevicherialourdes.pedidos.domain.model.Pedido;
import pe.cevicherialourdes.pedidos.domain.port.in.CambiarEstadoPedidoUseCase;
import pe.cevicherialourdes.pedidos.domain.port.out.CuentaRepositorio;
import pe.cevicherialourdes.pedidos.domain.port.out.NotificadorMesas;
import pe.cevicherialourdes.pedidos.domain.port.out.NotificadorPedidosListos;
import pe.cevicherialourdes.pedidos.domain.port.out.PedidoRepositorio;
import pe.cevicherialourdes.pedidos.domain.port.out.TableroMesas;
import pe.cevicherialourdes.shared.domain.exception.ConflictoNegocioException;
import pe.cevicherialourdes.shared.domain.exception.RecursoNoEncontradoException;

/**
 * HU-15 y HU-16. Cada cambio avisa a los mozos en {@code /topic/pedidos-listos} y, si la mesa cambia de estado, en
 * {@code /topic/mesas}; las dos publicaciones salen despues del commit (regla 10): si el cambio pierde la carrera
 * (409), no se anuncia nada.
 */
@Service
public class CambiarEstadoPedidoService implements CambiarEstadoPedidoUseCase {

    private static final Logger log = LoggerFactory.getLogger(CambiarEstadoPedidoService.class);

    private final PedidoRepositorio pedidos;
    private final CuentaRepositorio cuentas;
    private final NotificadorPedidosListos listos;
    private final SeguimientoMesa mesas;
    private final Clock clock;

    public CambiarEstadoPedidoService(PedidoRepositorio pedidos, CuentaRepositorio cuentas,
                                      NotificadorPedidosListos listos, TableroMesas tablero,
                                      NotificadorMesas notificadorMesas, Clock clock) {
        this.pedidos = pedidos;
        this.cuentas = cuentas;
        this.listos = listos;
        this.mesas = new SeguimientoMesa(tablero, notificadorMesas);
        this.clock = clock;
    }

    /** RN-03: un para llevar sin pagar no esta en la cola, asi que cocina no puede marcarlo. */
    @Override
    @Transactional
    public Pedido marcarListo(Long pedidoId) {
        return cambiar(pedidoId, AvisoPedidoListo.Tipo.PEDIDO_LISTO, (cuenta, pedido, ahora) -> {
            if (!cuenta.estaEnCocina()) {
                throw new ConflictoNegocioException("PARA_LLEVAR_SIN_PAGAR",
                        "El pedido " + pedidoId + " es para llevar y aun no se paga: no esta en la cola (RN-03)");
            }
            pedido.marcarListo(ahora);
        });
    }

    /**
     * La ventana de 10 s se mide con el Clock del backend, no con la hora del cliente. Publica
     * PEDIDO_LISTO_DESHECHO para que el mozo no lleve un pedido que en realidad no esta listo.
     */
    @Override
    @Transactional
    public Pedido deshacerListo(Long pedidoId) {
        return cambiar(pedidoId, AvisoPedidoListo.Tipo.PEDIDO_LISTO_DESHECHO,
                (cuenta, pedido, ahora) -> pedido.deshacerListo(ahora));
    }

    @Override
    @Transactional
    public Pedido marcarEntregado(Long pedidoId) {
        return cambiar(pedidoId, AvisoPedidoListo.Tipo.PEDIDO_ENTREGADO,
                (cuenta, pedido, ahora) -> pedido.marcarEntregado(ahora));
    }

    private Pedido cambiar(Long pedidoId, AvisoPedidoListo.Tipo aviso, Cambio cambio) {
        Pedido pedido = pedidos.buscarPorId(pedidoId).orElseThrow(() -> new RecursoNoEncontradoException(
                "PEDIDO_NO_ENCONTRADO", "El pedido " + pedidoId + " no existe"));
        Cuenta cuenta = cuentas.buscarPorId(pedido.getCuentaId())
                .orElseThrow(() -> new IllegalStateException("Pedido " + pedidoId + " sin cuenta"));
        Instant ahora = clock.instant();
        cambio.aplicar(cuenta, pedido, ahora);

        EstadoMesa antes = cuenta.getMesa() == null ? null : mesas.estado(cuenta.getMesa());
        Pedido guardado = pedidos.actualizarEstado(pedido);
        listos.avisar(AvisoPedidoListo.de(aviso, guardado, cuenta, ahora));
        if (cuenta.getMesa() != null) {
            mesas.anunciarSiCambio(cuenta.getMesa(), antes);
        }
        log.info("Pedido {} {} (version {})", pedidoId, guardado.getEstado(), guardado.getVersion());
        return guardado;
    }

    @FunctionalInterface
    private interface Cambio {
        void aplicar(Cuenta cuenta, Pedido pedido, Instant ahora);
    }
}
