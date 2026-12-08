package pe.cevicherialourdes.pedidos.infrastructure.adapter.in.web;

import java.util.List;

import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.tags.Tag;
import pe.cevicherialourdes.pedidos.domain.port.in.ConsultarMesasUseCase;

@RestController
@RequestMapping("/api/v1/mesas")
@Tag(name = "Mesas")
public class MesaController {

    private final ConsultarMesasUseCase consultar;

    public MesaController(ConsultarMesasUseCase consultar) {
        this.consultar = consultar;
    }

    @GetMapping
    @PreAuthorize("hasRole('MOZO')")
    @Operation(summary = "Estado de las 14 mesas [HU-11]",
            description = "Rol: MOZO (ADMIN tambien, RN-16). Devuelve siempre las 14 mesas, de la 1 a la 14, sin "
                    + "paginar. LIBRE: sin cuenta abierta. OCUPADA: con cuenta abierta. PEDIDO_LISTO: con cuenta "
                    + "abierta y al menos un pedido LISTO sin entregar (pedidosListos dice cuantos). Una cuenta "
                    + "pagada o anulada deja la mesa LIBRE.")
    @ApiResponse(responseCode = "200", description = "Las 14 mesas, ordenadas por numero")
    @ApiResponse(responseCode = "401", description = "NO_AUTENTICADO")
    @ApiResponse(responseCode = "403", description = "ACCESO_DENEGADO (solo MOZO o ADMIN)")
    public List<MesaResponse> mesas() {
        return consultar.mesas().stream().map(MesaResponse::de).toList();
    }
}
