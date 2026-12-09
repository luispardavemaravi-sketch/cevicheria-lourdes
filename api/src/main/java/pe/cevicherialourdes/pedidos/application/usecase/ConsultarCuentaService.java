package pe.cevicherialourdes.pedidos.application.usecase;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import pe.cevicherialourdes.pedidos.domain.model.Cuenta;
import pe.cevicherialourdes.pedidos.domain.port.in.ConsultarCuentaUseCase;
import pe.cevicherialourdes.pedidos.domain.port.out.CuentaRepositorio;
import pe.cevicherialourdes.pedidos.domain.port.out.PedidoRepositorio;
import pe.cevicherialourdes.shared.domain.exception.RecursoNoEncontradoException;

@Service
public class ConsultarCuentaService implements ConsultarCuentaUseCase {

    private final CuentaRepositorio cuentas;
    private final PedidoRepositorio pedidos;

    public ConsultarCuentaService(CuentaRepositorio cuentas, PedidoRepositorio pedidos) {
        this.cuentas = cuentas;
        this.pedidos = pedidos;
    }

    /** Una sola transaccion de lectura: el total de la cuenta y sus pedidos salen del mismo instante. */
    @Override
    @Transactional(readOnly = true)
    public CuentaDetalle detalle(Long cuentaId) {
        Cuenta cuenta = cuentas.buscarPorId(cuentaId).orElseThrow(() -> new RecursoNoEncontradoException(
                "CUENTA_NO_ENCONTRADA", "No existe la cuenta " + cuentaId));
        return new CuentaDetalle(cuenta, pedidos.deCuenta(cuentaId));
    }
}
