package pe.cevicherialourdes.pedidos.application.usecase;

import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import pe.cevicherialourdes.pedidos.domain.model.Cuenta;
import pe.cevicherialourdes.pedidos.domain.model.EstadoCuenta;
import pe.cevicherialourdes.pedidos.domain.model.FiltroCuentas;
import pe.cevicherialourdes.pedidos.domain.model.PedidoListoDeCuenta;
import pe.cevicherialourdes.pedidos.domain.port.in.ListarCuentasUseCase;
import pe.cevicherialourdes.pedidos.domain.port.out.CuentaRepositorio;
import pe.cevicherialourdes.pedidos.domain.port.out.PedidoRepositorio;
import pe.cevicherialourdes.shared.domain.model.Pagina;
import pe.cevicherialourdes.shared.domain.model.Paginacion;

@Service
public class ListarCuentasService implements ListarCuentasUseCase {

    private final CuentaRepositorio cuentas;
    private final PedidoRepositorio pedidos;

    public ListarCuentasService(CuentaRepositorio cuentas, PedidoRepositorio pedidos) {
        this.cuentas = cuentas;
        this.pedidos = pedidos;
    }

    /**
     * La pagina de cuentas y, en una sola consulta mas, los pedidos LISTO por llevar de esas cuentas (sin N+1).
     * Una cuenta ANULADA puede conservar pedidos LISTO en la base (RN-20), pero no tiene nada por llevar.
     */
    @Override
    @Transactional(readOnly = true)
    public Pagina<CuentaResumen> listar(FiltroCuentas filtro, Paginacion paginacion) {
        Pagina<Cuenta> pagina = cuentas.buscar(filtro, paginacion);
        List<Long> ids = pagina.contenido().stream()
                .filter(c -> c.getEstado() != EstadoCuenta.ANULADA)
                .map(Cuenta::getId)
                .toList();
        Map<Long, List<PedidoListoDeCuenta>> listos = ids.isEmpty() ? Map.of()
                : pedidos.listosDeCuentas(ids).stream()
                        .collect(Collectors.groupingBy(PedidoListoDeCuenta::cuentaId));
        return pagina.mapear(c -> new CuentaResumen(c, listos.getOrDefault(c.getId(), List.of())));
    }
}
