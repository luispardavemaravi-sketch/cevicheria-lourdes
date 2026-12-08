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
import pe.cevicherialourdes.pedidos.domain.model.MesaEstadoCambiado;
import pe.cevicherialourdes.pedidos.domain.model.PedidoAnulado;
import pe.cevicherialourdes.pedidos.domain.model.Pedido;
import pe.cevicherialourdes.pedidos.domain.model.TipoCuenta;
import pe.cevicherialourdes.pedidos.domain.port.in.AnularCuentaUseCase;
import pe.cevicherialourdes.pedidos.domain.port.out.CuentaRepositorio;
import pe.cevicherialourdes.pedidos.domain.port.out.NotificadorCocina;
import pe.cevicherialourdes.pedidos.domain.port.out.NotificadorMesas;
import pe.cevicherialourdes.pedidos.domain.port.out.NotificadorPedidosListos;
import pe.cevicherialourdes.pedidos.domain.port.out.PedidoRepositorio;
import pe.cevicherialourdes.shared.domain.exception.RecursoNoEncontradoException;

/**
 * Una transaccion: la cuenta queda ANULADA con la version leida (regla 11: un cobro o un pedido simultaneo ->
 * 409 CONFLICTO_CONCURRENTE), sus pedidos PENDIENTE salen de la cola y, si es de mesa, la mesa se libera
 * ({@code /topic/mesas} despues del commit). Los pedidos LISTO no se revierten (RN-20), pero ya no hay que llevarlos:
 * los mozos reciben PEDIDO_ANULADO por cada uno en {@code /topic/pedidos-listos}, tambien despues del commit.
 */
@Service
public class AnularCuentaService implements AnularCuentaUseCase {

    private static final Logger log = LoggerFactory.getLogger(AnularCuentaService.class);

    private final CuentaRepositorio cuentas;
    private final PedidoRepositorio pedidos;
    private final NotificadorMesas mesas;
    private final NotificadorCocina cocina;
    private final NotificadorPedidosListos listos;
    private final Clock clock;

    public AnularCuentaService(CuentaRepositorio cuentas, PedidoRepositorio pedidos, NotificadorMesas mesas,
                               NotificadorCocina cocina, NotificadorPedidosListos listos, Clock clock) {
        this.cuentas = cuentas;
        this.pedidos = pedidos;
        this.mesas = mesas;
        this.cocina = cocina;
        this.listos = listos;
        this.clock = clock;
    }

    @Override
    @Transactional
    public CuentaAnulada anular(Long cuentaId, String motivo, Long anuladaPor) {
        Instant ahora = clock.instant();
        Cuenta cuenta = cuentas.buscarPorId(cuentaId).orElseThrow(() -> new RecursoNoEncontradoException(
                "CUENTA_NO_ENCONTRADA", "No existe la cuenta " + cuentaId));
        cuenta.anular(motivo, anuladaPor, ahora);
        Cuenta anulada = cuentas.guardar(cuenta);
        int retirados = 0;
        for (Pedido pedido : pedidos.pendientesDeCuenta(cuentaId)) {
            if (pedido.anularSiPendiente()) {
                pedidos.actualizarEstado(pedido);
                retirados++;
                // Solo los que la cocina tenia en pantalla: un para llevar ABIERTA nunca llego (RN-03).
                if (anulada.admiteCocinaSinPago()) {
                    cocina.pedidoAnulado(new PedidoAnulado(pedido.getId(), anulada.getId(),
                            anulada.getMesa().valor()));
                }
            }
        }
        Integer mesa = anulada.getMesa() == null ? null : anulada.getMesa().valor();
        for (Long listo : pedidos.idsListosDeCuenta(cuentaId)) {
            listos.avisar(new AvisoPedidoListo(AvisoPedidoListo.Tipo.PEDIDO_ANULADO, listo, anulada.getId(), mesa,
                    anulada.getClienteNombre(), ahora));
        }
        if (anulada.getTipo() == TipoCuenta.MESA) {
            mesas.estadoCambiado(new MesaEstadoCambiado(anulada.getMesa().valor(), EstadoMesa.LIBRE));
        }
        log.info("Cuenta {} ({}) anulada por el usuario {}; {} pedido(s) retirados de la cola", cuentaId,
                anulada.getTipo(), anuladaPor, retirados);
        return new CuentaAnulada(anulada, retirados);
    }
}
