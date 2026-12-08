package pe.cevicherialourdes.pedidos.application.usecase;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;

import pe.cevicherialourdes.pedidos.domain.model.AvisoPedidoListo;
import pe.cevicherialourdes.pedidos.domain.model.Cuenta;
import pe.cevicherialourdes.pedidos.domain.model.EstadoMesa;
import pe.cevicherialourdes.pedidos.domain.model.EstadoPedido;
import pe.cevicherialourdes.pedidos.domain.model.ItemDeComandaAnulado;
import pe.cevicherialourdes.pedidos.domain.model.Pedido;
import pe.cevicherialourdes.pedidos.domain.model.PedidoAnulado;
import pe.cevicherialourdes.pedidos.domain.port.in.AnularItemUseCase;
import pe.cevicherialourdes.pedidos.domain.port.out.CuentaRepositorio;
import pe.cevicherialourdes.pedidos.domain.port.out.NotificadorCocina;
import pe.cevicherialourdes.pedidos.domain.port.out.NotificadorMesas;
import pe.cevicherialourdes.pedidos.domain.port.out.NotificadorPedidosListos;
import pe.cevicherialourdes.pedidos.domain.port.out.PedidoRepositorio;
import pe.cevicherialourdes.pedidos.domain.port.out.TableroMesas;
import pe.cevicherialourdes.shared.domain.exception.ConflictoNegocioException;
import pe.cevicherialourdes.shared.domain.exception.RecursoNoEncontradoException;

/**
 * Una transaccion con dos barreras de concurrencia:
 * <ul>
 *   <li>el pedido se lee con bloqueo optimista forzado: su version sube al confirmar, asi que un MARCAR_LISTO
 *       simultaneo choca (409 CONFLICTO_CONCURRENTE) aunque la fila del pedido no cambie;</li>
 *   <li>la cuenta se guarda con su version (regla 11): un cobro o un pedido nuevo simultaneo tambien choca.</li>
 * </ul>
 * La cocina se entera por {@code /topic/cocina} despues del commit (regla 10): PEDIDO_ANULADO si el pedido sale de
 * la cola; ITEM_ANULADO si sigue en ella y se anulo un plato de su comanda. Si se anula el ultimo item de un pedido
 * LISTO, los mozos reciben PEDIDO_ANULADO en {@code /topic/pedidos-listos} para quitar el aviso de llevarlo.
 */
@Service
public class AnularItemService implements AnularItemUseCase {

    private static final Logger log = LoggerFactory.getLogger(AnularItemService.class);

    private final PedidoRepositorio pedidos;
    private final CuentaRepositorio cuentas;
    private final NotificadorCocina cocina;
    private final NotificadorPedidosListos listos;
    private final SeguimientoMesa mesas;
    private final Clock clock;

    public AnularItemService(PedidoRepositorio pedidos, CuentaRepositorio cuentas, NotificadorCocina cocina,
                             NotificadorPedidosListos listos, TableroMesas tablero, NotificadorMesas notificadorMesas,
                             Clock clock) {
        this.pedidos = pedidos;
        this.cuentas = cuentas;
        this.cocina = cocina;
        this.listos = listos;
        this.mesas = new SeguimientoMesa(tablero, notificadorMesas);
        this.clock = clock;
    }

    @Override
    @Transactional
    public ItemAnulado anular(Long pedidoId, Long itemId, String motivo, Long anuladoPor) {
        Pedido pedido = pedidos.buscarParaModificarItems(pedidoId).orElseThrow(() -> new RecursoNoEncontradoException(
                "PEDIDO_NO_ENCONTRADO", "El pedido " + pedidoId + " no existe"));
        Cuenta cuenta = cuentas.buscarPorId(pedido.getCuentaId())
                .orElseThrow(() -> new IllegalStateException("Pedido " + pedidoId + " sin cuenta"));
        cuenta.exigirModificable();
        if (!pedido.tieneItem(itemId) && pedidos.itemAnulado(pedidoId, itemId)) {
            throw new ConflictoNegocioException("ITEM_YA_ANULADO",
                    "El item " + itemId + " del pedido " + pedidoId + " ya esta anulado");
        }

        // HU-16: solo un pedido LISTO que queda ANULADO puede cambiar el estado de la mesa (PEDIDO_LISTO -> OCUPADA).
        boolean estabaListo = pedido.getEstado() == EstadoPedido.LISTO;
        EstadoMesa mesaAntes = estabaListo && cuenta.getMesa() != null ? mesas.estado(cuenta.getMesa()) : null;
        Pedido.ItemAnulado anulado = pedido.anularItem(itemId, motivo, anuladoPor, clock.instant());
        cuenta.quitarConsumo(anulado.importe());
        Cuenta actualizada = cuentas.guardar(cuenta);
        Pedido guardado = pedidos.registrarAnulacion(pedido, anulado);

        // RN-03: solo si la cocina lo tenia en pantalla (de mesa; un para llevar sin pagar nunca llego).
        if (actualizada.estaEnCocina()) {
            Integer mesa = actualizada.getMesa() == null ? null : actualizada.getMesa().valor();
            if (anulado.salioDeCocina()) {
                cocina.pedidoAnulado(new PedidoAnulado(guardado.getId(), actualizada.getId(), mesa));
            } else if (anulado.quitadoDeComanda()) {
                cocina.itemAnulado(new ItemDeComandaAnulado(guardado.getId(), anulado.detalleId(), mesa));
            }
        }
        if (estabaListo && guardado.getEstado() == EstadoPedido.ANULADO) {
            listos.avisar(AvisoPedidoListo.de(AvisoPedidoListo.Tipo.PEDIDO_ANULADO, guardado, actualizada,
                    anulado.en()));
        }
        if (mesaAntes != null) {
            mesas.anunciarSiCambio(cuenta.getMesa(), mesaAntes);
        }
        log.info("Item {} del pedido {} anulado por el usuario {}; pedido {}, cuenta {} total {}", itemId, pedidoId,
                anuladoPor, guardado.getEstado(), actualizada.getId(), actualizada.getTotal());
        return new ItemAnulado(guardado, actualizada, anulado);
    }
}
