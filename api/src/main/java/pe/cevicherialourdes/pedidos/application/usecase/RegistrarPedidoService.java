package pe.cevicherialourdes.pedidos.application.usecase;

import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import pe.cevicherialourdes.pedidos.domain.model.ComandaRegistrada;
import pe.cevicherialourdes.pedidos.domain.model.Cuenta;
import pe.cevicherialourdes.pedidos.domain.model.DetallePedido;
import pe.cevicherialourdes.pedidos.domain.model.EstadoMesa;
import pe.cevicherialourdes.pedidos.domain.model.MesaEstadoCambiado;
import pe.cevicherialourdes.pedidos.domain.model.NumeroMesa;
import pe.cevicherialourdes.pedidos.domain.model.Pedido;
import pe.cevicherialourdes.pedidos.domain.model.ProductoVendible;
import pe.cevicherialourdes.pedidos.domain.port.in.RegistrarPedidoUseCase;
import pe.cevicherialourdes.pedidos.domain.port.out.CatalogoProductos;
import pe.cevicherialourdes.pedidos.domain.port.out.CuentaRepositorio;
import pe.cevicherialourdes.pedidos.domain.port.out.NotificadorCocina;
import pe.cevicherialourdes.pedidos.domain.port.out.NotificadorMesas;
import pe.cevicherialourdes.pedidos.domain.port.out.PedidoRepositorio;
import pe.cevicherialourdes.shared.domain.exception.ConflictoNegocioException;
import pe.cevicherialourdes.shared.domain.exception.RecursoNoEncontradoException;
import pe.cevicherialourdes.shared.domain.exception.ReglaNegocioException;

@Service
public class RegistrarPedidoService implements RegistrarPedidoUseCase {

    private static final Logger log = LoggerFactory.getLogger(RegistrarPedidoService.class);

    private final CuentaRepositorio cuentas;
    private final PedidoRepositorio pedidos;
    private final CatalogoProductos catalogo;
    private final NotificadorCocina cocina;
    private final NotificadorMesas mesas;
    private final Clock clock;

    public RegistrarPedidoService(CuentaRepositorio cuentas, PedidoRepositorio pedidos, CatalogoProductos catalogo,
                                  NotificadorCocina cocina, NotificadorMesas mesas, Clock clock) {
        this.cuentas = cuentas;
        this.pedidos = pedidos;
        this.catalogo = catalogo;
        this.cocina = cocina;
        this.mesas = mesas;
        this.clock = clock;
    }

    /**
     * Todo o nada: si una linea falla (producto agotado, presentacion invalida...) no queda la cuenta abierta.
     * La comanda se publica despues del commit (el notificador usa AFTER_COMMIT).
     */
    @Override
    @Transactional
    public PedidoRegistrado enMesa(int numeroMesa, Long creadoPor, List<LineaSolicitada> lineas) {
        NumeroMesa mesa = new NumeroMesa(numeroMesa);
        if (cuentas.existeAbiertaEnMesa(mesa)) {
            throw new ConflictoNegocioException("MESA_OCUPADA", "La mesa " + mesa + " ya tiene una cuenta abierta");
        }
        List<DetallePedido> detalles = detalles(lineas);
        Instant ahora = clock.instant();
        PedidoRegistrado registrado = registrar(Cuenta.abrirEnMesa(mesa, ahora), creadoPor, detalles, ahora);
        // HU-16: estaba LIBRE (se verifico arriba y lo garantiza el indice unico); un pedido recien creado no esta
        // LISTO, asi que la mesa pasa a OCUPADA. Se publica despues del commit.
        mesas.estadoCambiado(new MesaEstadoCambiado(mesa.valor(), EstadoMesa.OCUPADA));
        return registrado;
    }

    /**
     * HU-08. El nombre se valida antes de consultar la carta. La comanda NO se publica: para llevar se cobra
     * antes de cocinar (RN-03); la publicacion al pagar llega con HU-19 (brecha conocida, docs/decisiones.md).
     */
    @Override
    @Transactional
    public PedidoRegistrado paraLlevar(String cliente, Long creadoPor, List<LineaSolicitada> lineas) {
        Instant ahora = clock.instant();
        Cuenta nueva = Cuenta.abrirParaLlevar(cliente, ahora);
        return registrar(nueva, creadoPor, detalles(lineas), ahora);
    }

    /**
     * HU-10. La cuenta se valida (existe, es de mesa, esta abierta) antes de consultar la carta. Al guardar,
     * la version de la cuenta protege contra un cobro o pedido simultaneo (regla 11).
     */
    @Override
    @Transactional
    public PedidoRegistrado agregarACuenta(Long cuentaId, Long creadoPor, List<LineaSolicitada> lineas) {
        Cuenta cuenta = cuentas.buscarPorId(cuentaId)
                .orElseThrow(() -> new RecursoNoEncontradoException("CUENTA_NO_ENCONTRADA",
                        "La cuenta " + cuentaId + " no existe"));
        cuenta.exigirQueAdmitaNuevosPedidos();
        List<DetallePedido> detalles = detalles(lineas);
        Instant ahora = clock.instant();

        Pedido pedido = cuenta.agregarPedido(creadoPor, detalles, ahora);
        return guardarYNotificar(cuenta, pedido, detalles.size());
    }

    @Override
    @Transactional
    public PedidoRegistrado agregarTaper(Long cuentaId, Long creadoPor, int cantidad) {
        Cuenta cuenta = cuentas.buscarPorId(cuentaId)
                .orElseThrow(() -> new RecursoNoEncontradoException("CUENTA_NO_ENCONTRADA",
                        "La cuenta " + cuentaId + " no existe"));
        cuenta.exigirQueAdmitaTaper();
        ProductoVendible taper = catalogo.taper().orElseThrow(() -> new ReglaNegocioException("TAPER_NO_DISPONIBLE",
                "La carta no tiene un taper activo"));
        Pedido pedido = cuenta.agregarTaper(creadoPor, DetallePedido.nuevo(taper, cantidad), clock.instant());
        return guardarYNotificar(cuenta, pedido, 1);
    }

    private PedidoRegistrado registrar(Cuenta nueva, Long creadoPor, List<DetallePedido> detalles, Instant ahora) {
        Cuenta cuenta = cuentas.guardar(nueva);
        Pedido pedido = cuenta.registrarPedido(creadoPor, detalles, ahora);
        return guardarYNotificar(cuenta, pedido, detalles.size());
    }

    private PedidoRegistrado guardarYNotificar(Cuenta cuenta, Pedido pedido, int items) {
        Cuenta actualizada = cuentas.guardar(cuenta);
        Pedido guardado = pedidos.guardar(pedido);

        if (guardado.vaACocina() && actualizada.admiteCocinaSinPago()) {
            cocina.comandaRegistrada(ComandaRegistrada.de(actualizada, guardado));
        }
        // Sin el nombre del cliente: es un dato personal (regla 12).
        log.info("Pedido {} registrado: cuenta {} {} ({} items, {})", guardado.getId(), actualizada.getId(),
                actualizada.getTipo(), items, guardado.getEstado());
        return new PedidoRegistrado(actualizada, guardado);
    }

    private List<DetallePedido> detalles(List<LineaSolicitada> lineas) {
        if (lineas == null || lineas.isEmpty()) {
            throw new ReglaNegocioException("PEDIDO_VACIO", "El pedido debe tener al menos un item");
        }
        if (lineas.size() > Pedido.MAX_LINEAS) {
            throw new ReglaNegocioException("PEDIDO_DEMASIADO_GRANDE",
                    "Un pedido admite como maximo " + Pedido.MAX_LINEAS + " items");
        }
        List<Optional<ProductoVendible>> productos = catalogo.cotizar(lineas);
        List<DetallePedido> detalles = new ArrayList<>(lineas.size());
        for (int i = 0; i < lineas.size(); i++) {
            LineaSolicitada linea = lineas.get(i);
            ProductoVendible producto = productos.get(i).orElseThrow(() -> productoNoEncontrado(linea));
            detalles.add(DetallePedido.nuevo(producto, linea.cantidad(), linea.nota(), linea.sinAcompanamientos()));
        }
        return detalles;
    }

    /**
     * 422 y no 404: el producto viene en el cuerpo, no en la URL. El recurso pedido (la mesa) existe; lo que
     * falla es una referencia dentro de los datos enviados.
     */
    private static ReglaNegocioException productoNoEncontrado(LineaSolicitada linea) {
        return new ReglaNegocioException("PRODUCTO_NO_ENCONTRADO",
                "El producto " + linea.productoId() + " no existe en la carta");
    }
}
