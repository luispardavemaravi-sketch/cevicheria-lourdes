package pe.cevicherialourdes.pedidos.application.usecase;

import java.time.Instant;
import java.util.Objects;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import pe.cevicherialourdes.pedidos.domain.model.ComandaRegistrada;
import pe.cevicherialourdes.pedidos.domain.model.Cuenta;
import pe.cevicherialourdes.pedidos.domain.model.EstadoMesa;
import pe.cevicherialourdes.pedidos.domain.model.MesaEstadoCambiado;
import pe.cevicherialourdes.pedidos.domain.model.Pedido;
import pe.cevicherialourdes.pedidos.domain.model.TipoCuenta;
import pe.cevicherialourdes.pedidos.domain.port.in.LiquidarCuentaUseCase;
import pe.cevicherialourdes.pedidos.domain.port.out.CuentaRepositorio;
import pe.cevicherialourdes.pedidos.domain.port.out.NotificadorCocina;
import pe.cevicherialourdes.pedidos.domain.port.out.NotificadorMesas;
import pe.cevicherialourdes.pedidos.domain.port.out.PedidoRepositorio;
import pe.cevicherialourdes.shared.domain.exception.ConflictoNegocioException;
import pe.cevicherialourdes.shared.domain.exception.RecursoNoEncontradoException;
import pe.cevicherialourdes.shared.domain.model.Pagina;
import pe.cevicherialourdes.shared.domain.model.Paginacion;

/** Se une a la transaccion del cobro (propagacion REQUIRED): si el pago no se guarda, la cuenta no queda pagada. */
@Service
public class LiquidarCuentaService implements LiquidarCuentaUseCase {

    private static final Logger log = LoggerFactory.getLogger(LiquidarCuentaService.class);

    private final CuentaRepositorio cuentas;
    private final PedidoRepositorio pedidos;
    private final NotificadorCocina cocina;
    private final NotificadorMesas mesas;

    public LiquidarCuentaService(CuentaRepositorio cuentas, PedidoRepositorio pedidos, NotificadorCocina cocina,
                                 NotificadorMesas mesas) {
        this.cuentas = cuentas;
        this.pedidos = pedidos;
        this.cocina = cocina;
        this.mesas = mesas;
    }

    @Override
    @Transactional
    public CuentaPorCobrar porCobrar(Long cuentaId) {
        Cuenta cuenta = buscar(cuentaId);
        cuenta.exigirPorCobrar();
        return new CuentaPorCobrar(cuenta.getId(), cuenta.getTipo(),
                cuenta.getMesa() == null ? null : cuenta.getMesa().valor(), cuenta.getClienteNombre(),
                cuenta.getTotal(), cuenta.getVersion());
    }

    @Override
    @Transactional(readOnly = true)
    public Pagina<CuentaAbierta> abiertas(Paginacion paginacion) {
        return cuentas.abiertas(paginacion).mapear(c -> new CuentaAbierta(c.getId(), c.getTipo(),
                c.getMesa() == null ? null : c.getMesa().valor(), c.getClienteNombre(), c.getTotal(),
                c.getAbiertaEn()));
    }

    @Override
    @Transactional
    public void marcarPagada(Long cuentaId, Long version, Instant ahora) {
        Cuenta cuenta = buscar(cuentaId);
        if (!Objects.equals(cuenta.getVersion(), version)) {
            throw new ConflictoNegocioException("CONFLICTO_CONCURRENTE",
                    "La cuenta " + cuentaId + " cambio mientras se cobraba. Vuelve a cargarla e intenta de nuevo");
        }
        cuenta.pagar(ahora);
        // Regla 11: si otro cobro (o un pedido nuevo) se confirmo despues de la lectura, el UPDATE ... WHERE
        // version = ? no toca filas -> 409 CONFLICTO_CONCURRENTE y se revierte todo el cobro.
        Cuenta pagada = cuentas.guardar(cuenta);
        if (pagada.getTipo() == TipoCuenta.MESA) {
            // HU-16: pagada, la mesa queda LIBRE (RN-13) sin importar como estaba.
            mesas.estadoCambiado(new MesaEstadoCambiado(pagada.getMesa().valor(), EstadoMesa.LIBRE));
        } else {
            for (Pedido pedido : pedidos.pendientesDeCuenta(pagada.getId())) {
                cocina.comandaRegistrada(ComandaRegistrada.alPagarse(pagada, pedido));
            }
        }
        log.info("Cuenta {} ({}) pagada", pagada.getId(), pagada.getTipo());
    }

    private Cuenta buscar(Long cuentaId) {
        return cuentas.buscarPorId(cuentaId).orElseThrow(() -> new RecursoNoEncontradoException(
                "CUENTA_NO_ENCONTRADA", "No existe la cuenta " + cuentaId));
    }
}
