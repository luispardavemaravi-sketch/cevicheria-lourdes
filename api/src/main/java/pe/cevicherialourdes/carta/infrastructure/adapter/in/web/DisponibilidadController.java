package pe.cevicherialourdes.carta.infrastructure.adapter.in.web;

import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;

import pe.cevicherialourdes.carta.domain.port.in.CambiarDisponibilidadUseCase;

@RestController
@RequestMapping("/api/v1/productos")
@Tag(name = "Productos")
public class DisponibilidadController {

    private final CambiarDisponibilidadUseCase disponibilidad;
    private final ProductoWebMapper mapper;

    public DisponibilidadController(CambiarDisponibilidadUseCase disponibilidad, ProductoWebMapper mapper) {
        this.disponibilidad = disponibilidad;
        this.mapper = mapper;
    }

    @PatchMapping("/{id}/disponibilidad")
    @PreAuthorize("hasAnyRole('ADMIN', 'COCINA')")
    @Operation(summary = "Marcar producto agotado o disponible [HU-06]",
            description = "Rol: ADMIN, COCINA. disponible=false lo agota: un pedido que lo incluya responde 422 "
                    + "PRODUCTO_AGOTADO. Al cambiar se publica PRODUCTO_AGOTADO o PRODUCTO_DISPONIBLE en "
                    + "/topic/cocina despues del commit. Marcar lo que ya esta asi responde 200 sin publicar. Un "
                    + "producto dado de baja no se marca (409 PRODUCTO_INACTIVO).")
    @ApiResponse(responseCode = "200", description = "Producto con su disponibilidad")
    @ApiResponse(responseCode = "400", description = "VALIDACION_FALLIDA (disponible ausente), CUERPO_INVALIDO, "
            + "PARAMETRO_INVALIDO")
    @ApiResponse(responseCode = "401", description = "NO_AUTENTICADO")
    @ApiResponse(responseCode = "403", description = "ACCESO_DENEGADO (solo ADMIN o COCINA)")
    @ApiResponse(responseCode = "404", description = "PRODUCTO_NO_ENCONTRADO")
    @ApiResponse(responseCode = "409", description = "PRODUCTO_INACTIVO")
    public ProductoResponse cambiar(@PathVariable Long id, @Valid @RequestBody DisponibilidadRequest request) {
        return mapper.aResponse(disponibilidad.cambiar(id, request.disponible()));
    }
}
