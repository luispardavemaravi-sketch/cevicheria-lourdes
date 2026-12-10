package pe.cevicherialourdes.caja.infrastructure.adapter.in.web;

import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;

import pe.cevicherialourdes.caja.domain.port.in.AbrirCajaUseCase;
import pe.cevicherialourdes.caja.domain.port.in.CerrarCajaUseCase;
import pe.cevicherialourdes.caja.domain.port.in.ConsultarCajaActualUseCase;
import pe.cevicherialourdes.shared.domain.model.Dinero;

@RestController
@RequestMapping("/api/v1/cajas")
@Tag(name = "Caja")
public class CajaController {

    private final AbrirCajaUseCase abrir;
    private final CerrarCajaUseCase cerrar;
    private final ConsultarCajaActualUseCase consultarActual;

    public CajaController(AbrirCajaUseCase abrir, CerrarCajaUseCase cerrar,
                          ConsultarCajaActualUseCase consultarActual) {
        this.abrir = abrir;
        this.cerrar = cerrar;
        this.consultarActual = consultarActual;
    }

    @GetMapping("/actual")
    @PreAuthorize("hasRole('ADMIN')")
    @Operation(summary = "Consultar la caja abierta del dia [B-03]",
            description = "Rol: ADMIN. Devuelve el detalle de la caja abierta del dia operativo de Lima (RN-14), "
                    + "sus ventas acumuladas por metodo y el efectivo esperado. Si no hay caja abierta hoy (ni "
                    + "cuando ya se cerro), responde 404 CAJA_NO_ABIERTA.")
    @ApiResponse(responseCode = "200", description = "Caja abierta actual")
    @ApiResponse(responseCode = "401", description = "NO_AUTENTICADO")
    @ApiResponse(responseCode = "403", description = "ACCESO_DENEGADO (solo ADMIN)")
    @ApiResponse(responseCode = "404", description = "CAJA_NO_ABIERTA")
    public CajaActualResponse actual() {
        return CajaActualResponse.de(consultarActual.actual());
    }

    @PostMapping("/apertura")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasRole('ADMIN')")
    @Operation(summary = "Abrir la caja del dia con el sencillo inicial [HU-18]",
            description = "Rol: ADMIN. Una caja por dia operativo de Lima (RN-11, RN-14): la fecha la pone el "
                    + "backend. Si ya se abrio hoy, 409 CAJA_YA_ABIERTA; si hoy ya se cerro, 409 CAJA_YA_CERRADA "
                    + "(no se reabre). Sin caja abierta no se puede cobrar. Queda registrado quien la abrio (del "
                    + "token, nunca del cuerpo).")
    @ApiResponse(responseCode = "201", description = "Caja abierta")
    @ApiResponse(responseCode = "400", description = "VALIDACION_FALLIDA (monto ausente, negativo o con mas de 2 "
            + "decimales), CUERPO_INVALIDO")
    @ApiResponse(responseCode = "401", description = "NO_AUTENTICADO")
    @ApiResponse(responseCode = "403", description = "ACCESO_DENEGADO (solo ADMIN)")
    @ApiResponse(responseCode = "409", description = "CAJA_YA_ABIERTA, CAJA_YA_CERRADA")
    @ApiResponse(responseCode = "422", description = "MONTO_INICIAL_INVALIDO")
    public CajaResponse abrir(@Valid @RequestBody AbrirCajaRequest request,
                              @Parameter(hidden = true) @AuthenticationPrincipal Jwt usuario) {
        return CajaResponse.de(abrir.abrir(Dinero.de(request.montoInicial()), Long.valueOf(usuario.getSubject())));
    }

    @PostMapping("/{id}/cierre")
    @PreAuthorize("hasRole('ADMIN')")
    @Operation(summary = "Cerrar la caja con el arqueo [HU-21]",
            description = "Rol: ADMIN. Calcula las ventas por metodo de los cobros de esta caja, el efectivo "
                    + "esperado (sencillo inicial + cobros en efectivo) y la diferencia (contado - esperado; "
                    + "negativa = falta). Si la diferencia no es cero, la observacion es obligatoria (422). No se "
                    + "cierra con cuentas sin cobrar (409 CUENTAS_ABIERTAS) ni dos veces (409 CAJA_YA_CERRADA: no "
                    + "se reabre, RN-11). Queda registrado quien la cerro (del token, nunca del cuerpo).")
    @ApiResponse(responseCode = "200", description = "Caja cerrada con su arqueo")
    @ApiResponse(responseCode = "400", description = "VALIDACION_FALLIDA (efectivoContado ausente, negativo o con "
            + "mas de 2 decimales; observacion de mas de 200), CUERPO_INVALIDO, PARAMETRO_INVALIDO")
    @ApiResponse(responseCode = "401", description = "NO_AUTENTICADO")
    @ApiResponse(responseCode = "403", description = "ACCESO_DENEGADO (solo ADMIN)")
    @ApiResponse(responseCode = "404", description = "CAJA_NO_ENCONTRADA")
    @ApiResponse(responseCode = "409", description = "CAJA_YA_CERRADA, CUENTAS_ABIERTAS")
    @ApiResponse(responseCode = "422", description = "OBSERVACION_REQUERIDA (hay diferencia), "
            + "OBSERVACION_INVALIDA, EFECTIVO_CONTADO_INVALIDO")
    public CierreCajaResponse cerrar(@PathVariable Long id, @Valid @RequestBody CerrarCajaRequest request,
                                     @Parameter(hidden = true) @AuthenticationPrincipal Jwt usuario) {
        return CierreCajaResponse.de(cerrar.cerrar(id, Dinero.de(request.efectivoContado()), request.observacion(),
                Long.valueOf(usuario.getSubject())));
    }
}
