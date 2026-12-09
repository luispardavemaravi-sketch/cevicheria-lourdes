package pe.cevicherialourdes.pedidos.infrastructure.adapter.in.web;

import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.tags.Tag;
import pe.cevicherialourdes.pedidos.domain.port.in.ConsultarCuentaUseCase;

@RestController
@RequestMapping("/api/v1/cuentas")
@Tag(name = "Pedidos")
public class ConsultaCuentaController {

    private final ConsultarCuentaUseCase consultar;
    private final PedidoWebMapper mapper;

    public ConsultaCuentaController(ConsultarCuentaUseCase consultar, PedidoWebMapper mapper) {
        this.consultar = consultar;
        this.mapper = mapper;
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
