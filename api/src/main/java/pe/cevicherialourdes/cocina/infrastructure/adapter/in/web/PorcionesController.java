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

import pe.cevicherialourdes.cocina.domain.port.in.ConsultarPorcionesUseCase;
import pe.cevicherialourdes.shared.domain.model.Paginacion;

@RestController
@RequestMapping("/api/v1/cocina")
@Tag(name = "Cocina")
public class PorcionesController {

    private final ConsultarPorcionesUseCase porciones;

    public PorcionesController(ConsultarPorcionesUseCase porciones) {
        this.porciones = porciones;
    }

    @GetMapping("/porciones")
    @PreAuthorize("hasRole('COCINA')")
    @Operation(summary = "Porciones vendidas y pendientes del dia por plato [HU-17]",
            description = "Rol: COCINA (ADMIN tambien, RN-16). "
                    + "Dia operativo de hoy en Lima (RN-14). Cuenta lo que llego a cocina hoy: de "
                    + "mesa al pedirse, para llevar al pagarse (RN-03). Solo platos (RN-06); sin lineas ni pedidos "
                    + "anulados ni cuentas anuladas. vendidas = preparadas + pendientes. Platos con mas pendientes "
                    + "primero; los totales son de todo el dia.")
    @ApiResponse(responseCode = "200", description = "Porciones del dia")
    @ApiResponse(responseCode = "400", description = "PARAMETRO_INVALIDO")
    @ApiResponse(responseCode = "401", description = "NO_AUTENTICADO")
    @ApiResponse(responseCode = "403", description = "ACCESO_DENEGADO (solo COCINA o ADMIN)")
    public PorcionesResponse porciones(
            @Parameter(description = "Pagina, base 0") @RequestParam(defaultValue = "0") int page,
            @Parameter(description = "Tamano de pagina, maximo 100") @RequestParam(defaultValue = "50") int size) {
        return PorcionesResponse.de(porciones.delDia(new Paginacion(page, size)));
    }
}
