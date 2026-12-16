package pe.cevicherialourdes.gastos.infrastructure.adapter.in.web;

import java.time.YearMonth;

import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;

import pe.cevicherialourdes.gastos.domain.model.TipoGasto;
import pe.cevicherialourdes.gastos.domain.port.in.AnularGastoUseCase;
import pe.cevicherialourdes.gastos.domain.port.in.ListarGastosUseCase;
import pe.cevicherialourdes.gastos.domain.port.in.RegistrarGastoUseCase;
import pe.cevicherialourdes.shared.domain.model.Dinero;
import pe.cevicherialourdes.shared.domain.model.Paginacion;
import pe.cevicherialourdes.shared.infrastructure.adapter.in.web.PaginaResponse;

@RestController
@RequestMapping("/api/v1/gastos")
@Tag(name = "Gastos")
public class GastoController {

    private final RegistrarGastoUseCase registrar;
    private final ListarGastosUseCase listar;
    private final AnularGastoUseCase anular;

    public GastoController(RegistrarGastoUseCase registrar, ListarGastosUseCase listar, AnularGastoUseCase anular) {
        this.registrar = registrar;
        this.listar = listar;
        this.anular = anular;
    }

    @GetMapping
    @PreAuthorize("hasRole('ADMIN')")
    @Operation(summary = "Listar historial de gastos [HU-33]",
            description = "Rol: ADMIN. Paginado, ordenado del mas reciente al mas antiguo. Filtra por mes operativo "
                    + "(YYYY-MM, por defecto el mes actual en Lima), tipo opcional (DIARIO o FIJO) e incluirAnulados "
                    + "(false por defecto).")
    @ApiResponse(responseCode = "200", description = "Pagina de gastos")
    @ApiResponse(responseCode = "400", description = "PARAMETRO_INVALIDO")
    @ApiResponse(responseCode = "401", description = "NO_AUTENTICADO")
    @ApiResponse(responseCode = "403", description = "ACCESO_DENEGADO (solo ADMIN)")
    public PaginaResponse<GastoResponse> listar(
            @Parameter(description = "Mes (YYYY-MM); por defecto, el mes actual en Lima", example = "2026-12")
            @RequestParam(required = false) @DateTimeFormat(pattern = "yyyy-MM") YearMonth mes,
            @Parameter(description = "Tipo de gasto opcional (DIARIO o FIJO)")
            @RequestParam(required = false) TipoGasto tipo,
            @Parameter(description = "Incluir gastos anulados (por defecto false)")
            @RequestParam(defaultValue = "false") boolean incluirAnulados,
            @Parameter(description = "Pagina, base 0") @RequestParam(defaultValue = "0") int page,
            @Parameter(description = "Tamano de pagina, maximo 100") @RequestParam(defaultValue = "20") int size) {
        return PaginaResponse.de(listar.listar(mes, tipo, incluirAnulados, new Paginacion(page, size)),
                GastoResponse::de);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasRole('ADMIN')")
    @Operation(summary = "Registrar un gasto diario o fijo [HU-22, HU-23]",
            description = "Rol: ADMIN. El tipo lo decide la categoria. Diario (PESCADO_MARISCOS, POTA, VERDURAS, "
                    + "ABARROTES, BEBIDAS, OTROS): del dia operativo de Lima (RN-14). Fijo mensual (LOCAL, LUZ, AGUA, "
                    + "GAS, OTROS_FIJOS): del mes en curso en Lima, sin fecha. La fecha y el mes los pone el backend. "
                    + "Monto en soles, mayor que 0. "
                    + "Queda registrado quien lo registro (del token, nunca del cuerpo). Exige Idempotency-Key: un "
                    + "doble toque no registra el gasto dos veces.")
    @ApiResponse(responseCode = "201", description = "Gasto registrado")
    @ApiResponse(responseCode = "400", description = "VALIDACION_FALLIDA (categoria o monto ausentes, monto no "
            + "positivo o con mas de 2 decimales, nota de mas de 120), CUERPO_INVALIDO (categoria desconocida), "
            + "IDEMPOTENCY_KEY_REQUERIDA, IDEMPOTENCY_KEY_INVALIDA")
    @ApiResponse(responseCode = "401", description = "NO_AUTENTICADO")
    @ApiResponse(responseCode = "403", description = "ACCESO_DENEGADO (solo ADMIN)")
    @ApiResponse(responseCode = "422", description = "MONTO_INVALIDO, NOTA_INVALIDA, IDEMPOTENCY_KEY_REUTILIZADA")
    public GastoResponse registrar(@Valid @RequestBody RegistrarGastoRequest request,
                                   @Parameter(hidden = true) @AuthenticationPrincipal Jwt usuario) {
        return GastoResponse.de(registrar.registrar(request.categoria(), Dinero.de(request.monto()), request.nota(),
                Long.valueOf(usuario.getSubject())));
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    @Operation(summary = "Anular logicamente un gasto del mes actual [HU-33]",
            description = "Rol: ADMIN. Marca el gasto como anulado con auditoria (motivo, usuario del JWT y hora del "
                    + "Clock) para excluirlo de la ganancia del mes. Solo aplica a gastos del mes operativo actual en "
                    + "Lima; meses cerrados responden 409 GASTO_MES_CERRADO.")
    @ApiResponse(responseCode = "200", description = "Gasto anulado")
    @ApiResponse(responseCode = "400", description = "VALIDACION_FALLIDA (motivo vacio o mayor a 120)")
    @ApiResponse(responseCode = "401", description = "NO_AUTENTICADO")
    @ApiResponse(responseCode = "403", description = "ACCESO_DENEGADO (solo ADMIN)")
    @ApiResponse(responseCode = "404", description = "GASTO_NO_ENCONTRADO")
    @ApiResponse(responseCode = "409", description = "GASTO_YA_ANULADO, GASTO_MES_CERRADO")
    @ApiResponse(responseCode = "422", description = "MOTIVO_REQUERIDO, MOTIVO_INVALIDO")
    public GastoResponse anular(@PathVariable Long id,
                                @Valid @RequestBody AnularGastoRequest request,
                                @Parameter(hidden = true) @AuthenticationPrincipal Jwt usuario) {
        return GastoResponse.de(anular.anular(id, request.motivo(), Long.valueOf(usuario.getSubject())));
    }
}
