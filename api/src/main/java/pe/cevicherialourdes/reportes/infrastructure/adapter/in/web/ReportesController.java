package pe.cevicherialourdes.reportes.infrastructure.adapter.in.web;

import java.time.LocalDate;
import java.time.YearMonth;

import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.tags.Tag;

import pe.cevicherialourdes.reportes.domain.port.in.ConsultarGananciaMesUseCase;
import pe.cevicherialourdes.reportes.domain.port.in.ConsultarRankingUseCase;
import pe.cevicherialourdes.reportes.domain.port.in.ConsultarVentasDiaUseCase;
import pe.cevicherialourdes.shared.domain.model.Paginacion;

@RestController
@RequestMapping("/api/v1/reportes")
@Tag(name = "Reportes")
public class ReportesController {

    private final ConsultarVentasDiaUseCase ventasDia;
    private final ConsultarGananciaMesUseCase gananciaMes;
    private final ConsultarRankingUseCase ranking;

    public ReportesController(ConsultarVentasDiaUseCase ventasDia, ConsultarGananciaMesUseCase gananciaMes,
                              ConsultarRankingUseCase ranking) {
        this.ventasDia = ventasDia;
        this.gananciaMes = gananciaMes;
        this.ranking = ranking;
    }

    @GetMapping("/ventas-dia")
    @PreAuthorize("hasRole('ADMIN')")
    @Operation(summary = "Ventas del dia [HU-24]",
            description = "Rol: ADMIN. Solo cuentas PAGADA (RN-09): las abiertas y las ANULADA no suman. El dia es "
                    + "el operativo de Lima (RN-14) y una cuenta cuenta el dia en que se pago. Trae el total, lo "
                    + "cobrado por metodo (EFECTIVO, YAPE), cuentas y pedidos de mesa y para llevar, y lo vendido "
                    + "por producto (la suma de los importes es el total).")
    @ApiResponse(responseCode = "200", description = "Ventas del dia")
    @ApiResponse(responseCode = "400", description = "PARAMETRO_INVALIDO (fecha que no es YYYY-MM-DD)")
    @ApiResponse(responseCode = "401", description = "NO_AUTENTICADO")
    @ApiResponse(responseCode = "403", description = "ACCESO_DENEGADO (solo ADMIN)")
    @ApiResponse(responseCode = "422", description = "FECHA_FUTURA")
    public VentasDiaResponse ventasDia(
            @Parameter(description = "Dia (YYYY-MM-DD); por defecto, hoy en Lima", example = "2026-12-06")
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate fecha) {
        return VentasDiaResponse.de(ventasDia.ventasDelDia(fecha));
    }

    @GetMapping("/ganancia-mes")
    @PreAuthorize("hasRole('ADMIN')")
    @Operation(summary = "Ganancia del mes [HU-25]",
            description = "Rol: ADMIN. RN-12: ganancia = ventas pagadas del mes - gastos diarios del mes - gastos "
                    + "fijos del mes (puede ser negativa). Solo cuentas PAGADA (RN-09): las ANULADA no suman. El mes "
                    + "va del dia 1 al ultimo en Lima (RN-14), segun el dia del pago. Lista los dias con ventas y "
                    + "sin ningun gasto diario registrado, para revisar olvidos.")
    @ApiResponse(responseCode = "200", description = "Ganancia del mes")
    @ApiResponse(responseCode = "400", description = "PARAMETRO_INVALIDO (mes que no es YYYY-MM)")
    @ApiResponse(responseCode = "401", description = "NO_AUTENTICADO")
    @ApiResponse(responseCode = "403", description = "ACCESO_DENEGADO (solo ADMIN)")
    @ApiResponse(responseCode = "422", description = "MES_FUTURO")
    public GananciaMesResponse gananciaMes(
            @Parameter(description = "Mes (YYYY-MM); por defecto, el mes en curso en Lima", example = "2026-12")
            @RequestParam(required = false) @DateTimeFormat(pattern = "yyyy-MM") YearMonth mes) {
        return GananciaMesResponse.de(gananciaMes.gananciaDelMes(mes));
    }

    @GetMapping("/ranking")
    @PreAuthorize("hasRole('ADMIN')")
    @Operation(summary = "Ranking de platos por rango de fechas [HU-26]",
            description = "Rol: ADMIN. Platos (no bebidas ni taper) ordenados por porciones vendidas, luego por "
                    + "importe y nombre. Solo cuentas PAGADA (RN-09), sin items ni pedidos anulados; una cuenta "
                    + "cuenta el dia en que se pago (dias de Lima, RN-14). desde y hasta se incluyen; por defecto, "
                    + "del 1 del mes en curso a hoy. Rango maximo: menos de un ano. Paginado.")
    @ApiResponse(responseCode = "200", description = "Ranking con el rango aplicado")
    @ApiResponse(responseCode = "400",
            description = "PARAMETRO_INVALIDO (fecha que no es YYYY-MM-DD, pagina no numerica)")
    @ApiResponse(responseCode = "401", description = "NO_AUTENTICADO")
    @ApiResponse(responseCode = "403", description = "ACCESO_DENEGADO (solo ADMIN)")
    @ApiResponse(responseCode = "422", description = "FECHA_FUTURA, RANGO_INVALIDO (desde despues de hasta), "
            + "RANGO_DEMASIADO_GRANDE (un ano o mas)")
    public RankingResponse ranking(
            @Parameter(description = "Primer dia, incluido (YYYY-MM-DD); por defecto, el 1 del mes de hasta",
                    example = "2026-12-01")
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate desde,
            @Parameter(description = "Ultimo dia, incluido (YYYY-MM-DD); por defecto, hoy en Lima",
                    example = "2026-12-07")
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate hasta,
            @Parameter(description = "Pagina, base 0") @RequestParam(defaultValue = "0") int page,
            @Parameter(description = "Tamano de pagina, maximo 100") @RequestParam(defaultValue = "20") int size) {
        return RankingResponse.de(ranking.ranking(desde, hasta, new Paginacion(page, size)));
    }
}
