package pe.cevicherialourdes.pedidos.infrastructure.adapter.in.web;

import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.tags.Tag;
import pe.cevicherialourdes.pedidos.domain.model.EstadoCuenta;
import pe.cevicherialourdes.pedidos.domain.model.FiltroCuentas;
import pe.cevicherialourdes.pedidos.domain.model.TipoCuenta;
import pe.cevicherialourdes.pedidos.domain.port.in.ConsultarCuentaUseCase;
import pe.cevicherialourdes.pedidos.domain.port.in.ListarCuentasUseCase;
import pe.cevicherialourdes.shared.domain.model.Paginacion;
import pe.cevicherialourdes.shared.infrastructure.adapter.in.web.PaginaResponse;

@RestController
@RequestMapping("/api/v1/cuentas")
@Tag(name = "Pedidos")
public class ConsultaCuentaController {

    private final ConsultarCuentaUseCase consultar;
    private final ListarCuentasUseCase listar;
    private final PedidoWebMapper mapper;

    public ConsultaCuentaController(ConsultarCuentaUseCase consultar, ListarCuentasUseCase listar,
                                    PedidoWebMapper mapper) {
        this.consultar = consultar;
        this.listar = listar;
        this.mapper = mapper;
    }

    @GetMapping
    @PreAuthorize("hasRole('MOZO')")
    @Operation(summary = "Listar cuentas paginadas con filtros opcionales [B-02]",
            description = "Rol: MOZO (ADMIN tambien, RN-16). Ordenadas de la mas antigua a la mas reciente "
                    + "(abierta_en, id); maximo 100 por pagina. Cada cuenta incluye sus pedidos LISTO por llevar. "
                    + "Con conPedidoListo=true se excluyen cuentas ANULADA (RN-20).")
    @ApiResponse(responseCode = "200", description = "Pagina de cuentas")
    @ApiResponse(responseCode = "400", description = "PARAMETRO_INVALIDO (estado, tipo o paginacion invalidos)")
    @ApiResponse(responseCode = "401", description = "NO_AUTENTICADO")
    @ApiResponse(responseCode = "403", description = "ACCESO_DENEGADO (solo MOZO o ADMIN)")
    public PaginaResponse<CuentaResumenResponse> listar(
            @Parameter(description = "Filtrar por estado: ABIERTA, PAGADA o ANULADA")
            @RequestParam(required = false) EstadoCuenta estado,
            @Parameter(description = "Filtrar por tipo: MESA o PARA_LLEVAR")
            @RequestParam(required = false) TipoCuenta tipo,
            @Parameter(description = "true = solo cuentas no anuladas con al menos un pedido LISTO por llevar")
            @RequestParam(defaultValue = "false") boolean conPedidoListo,
            @Parameter(description = "Pagina, base 0") @RequestParam(defaultValue = "0") int page,
            @Parameter(description = "Tamano de pagina, maximo 100") @RequestParam(defaultValue = "50") int size) {
        var pagina = listar.listar(new FiltroCuentas(estado, tipo, conPedidoListo), new Paginacion(page, size));
        return PaginaResponse.de(pagina, mapper::aResponse);
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasRole('MOZO')")
    @Operation(summary = "Detalle de una cuenta con sus pedidos e items [B-01]",
            description = "Rol: MOZO (ADMIN tambien, RN-16). Cualquier tipo y estado. El total lo calcula el "
                    + "backend; los items anulados (RN-10) no aparecen ni suman. Pedidos en orden de llegada.")
    @ApiResponse(responseCode = "200", description = "Cuenta con sus pedidos")
    @ApiResponse(responseCode = "400", description = "PARAMETRO_INVALIDO (id no numerico)")
    @ApiResponse(responseCode = "401", description = "NO_AUTENTICADO")
    @ApiResponse(responseCode = "403", description = "ACCESO_DENEGADO (solo MOZO o ADMIN)")
    @ApiResponse(responseCode = "404", description = "CUENTA_NO_ENCONTRADA")
    public CuentaDetalleResponse detalle(@PathVariable Long id) {
        return mapper.aResponse(consultar.detalle(id));
    }
}
