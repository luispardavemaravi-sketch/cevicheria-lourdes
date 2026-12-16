package pe.cevicherialourdes.pedidos.application.usecase;

import java.time.Clock;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import pe.cevicherialourdes.pedidos.domain.model.Cuenta;
import pe.cevicherialourdes.pedidos.domain.model.EstadoMesa;
import pe.cevicherialourdes.pedidos.domain.model.MesaDeCuentaCambiada;
import pe.cevicherialourdes.pedidos.domain.model.MesaEstadoCambiado;
import pe.cevicherialourdes.pedidos.domain.model.NumeroMesa;
import pe.cevicherialourdes.pedidos.domain.port.in.CambiarMesaUseCase;
import pe.cevicherialourdes.pedidos.domain.port.out.CuentaRepositorio;
import pe.cevicherialourdes.pedidos.domain.port.out.NotificadorCocina;
import pe.cevicherialourdes.pedidos.domain.port.out.NotificadorMesas;
import pe.cevicherialourdes.pedidos.domain.port.out.PedidoRepositorio;
import pe.cevicherialourdes.shared.domain.exception.ConflictoNegocioException;
import pe.cevicherialourdes.shared.domain.exception.RecursoNoEncontradoException;

/**
 * HU-34: cambia una cuenta ABIERTA de mesa a otra mesa libre en una transaccion.
 * Protegido contra carreras por chequeo previo + indice parcial {@code ux_cuenta_mesa_abierta} (409 MESA_OCUPADA)
 * y {@code @Version} en cuenta (409 CONFLICTO_CONCURRENTE). Publica eventos WebSocket solo AFTER_COMMIT.
 */
@Service
public class CambiarMesaService implements CambiarMesaUseCase {

    private static final Logger log = LoggerFactory.getLogger(CambiarMesaService.class);

    private final CuentaRepositorio cuentas;
    private final PedidoRepositorio pedidos;
    private final NotificadorMesas mesas;
    private final NotificadorCocina cocina;
    private final Clock clock;

    public CambiarMesaService(CuentaRepositorio cuentas, PedidoRepositorio pedidos, NotificadorMesas mesas,
                              NotificadorCocina cocina, Clock clock) {
        this.cuentas = cuentas;
        this.pedidos = pedidos;
        this.mesas = mesas;
        this.cocina = cocina;
        this.clock = clock;
    }

    @Override
    @Transactional
    public CuentaCambiadaDeMesa cambiar(Long cuentaId, NumeroMesa mesaDestino) {
        Cuenta cuenta = cuentas.buscarPorId(cuentaId).orElseThrow(() -> new RecursoNoEncontradoException(
                "CUENTA_NO_ENCONTRADA", "No existe la cuenta " + cuentaId));
        NumeroMesa origen = cuenta.cambiarMesa(mesaDestino);
        if (cuentas.existeAbiertaEnMesa(mesaDestino)) {
            throw new ConflictoNegocioException("MESA_OCUPADA",
                    "La mesa " + mesaDestino.valor() + " ya tiene una cuenta abierta");
        }
        Cuenta actualizada = cuentas.guardar(cuenta);

        EstadoMesa estadoDestino = pedidos.idsListosDeCuenta(cuentaId).isEmpty()
                ? EstadoMesa.OCUPADA
                : EstadoMesa.PEDIDO_LISTO;
        mesas.estadoCambiado(new MesaEstadoCambiado(origen.valor(), EstadoMesa.LIBRE));
        mesas.estadoCambiado(new MesaEstadoCambiado(mesaDestino.valor(), estadoDestino));

        if (!pedidos.pendientesDeCuenta(cuentaId).isEmpty()) {
            cocina.mesaCambiada(new MesaDeCuentaCambiada(cuentaId, origen.valor(), mesaDestino.valor(),
                    clock.instant()));
        }

        log.info("Cuenta {} trasladada de mesa {} a mesa {} (destino {})", cuentaId, origen.valor(),
                mesaDestino.valor(), estadoDestino);
        return new CuentaCambiadaDeMesa(actualizada, origen.valor(), mesaDestino.valor());
    }
}
