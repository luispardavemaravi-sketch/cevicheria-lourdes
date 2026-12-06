package pe.cevicherialourdes.cocina.infrastructure.adapter.in.web;

import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.tags.Tag;
import pe.cevicherialourdes.cocina.domain.port.in.ConsultarColaCocinaUseCase;
import pe.cevicherialourdes.shared.domain.model.Paginacion;
import pe.cevicherialourdes.shared.infrastructure.adapter.in.web.PaginaResponse;

@RestController
@RequestMapping("/api/v1/cocina")
@Tag(name = "Cocina")
public class CocinaController {

    private final ConsultarColaCocinaUseCase cola;

    public CocinaController(ConsultarColaCocinaUseCase cola) {
        this.cola = cola;
    }

    @GetMapping("/cola")
    @PreAuthorize("hasRole('COCINA')")
    @Operation(summary = "Cola de cocina: pedidos PENDIENTE en orden de llegada [HU-14]",
            description = "Rol: COCINA (ADMIN tambien, RN-16). "
                    + "Solo lineas que se cocinan y no anuladas (RN-06), con nota y acompanamientos "
                    + "quitados (HU-09). Los para llevar aparecen recien cuando se pagan (RN-03). minutosEspera se "
                    + "calcula en el backend con la hora de Lima.")
    @ApiResponse(responseCode = "200", description = "Pagina de la cola, la mas antigua primero")
    @ApiResponse(responseCode = "400", description = "PARAMETRO_INVALIDO")
    @ApiResponse(responseCode = "401", description = "NO_AUTENTICADO")
    @ApiResponse(responseCode = "403", description = "ACCESO_DENEGADO (solo COCINA o ADMIN)")
    public PaginaResponse<ComandaEnColaResponse> cola(
            @Parameter(description = "Pagina, base 0") @RequestParam(defaultValue = "0") int page,
            @Parameter(description = "Tamano de pagina, maximo 100") @RequestParam(defaultValue = "50") int size) {
        return PaginaResponse.de(cola.cola(new Paginacion(page, size)), ComandaEnColaResponse::de);
    }
}
