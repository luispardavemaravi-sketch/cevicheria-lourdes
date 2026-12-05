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
import pe.cevicherialourdes.pedidos.domain.model.NumeroMesa;
import pe.cevicherialourdes.pedidos.domain.model.Pedido;
import pe.cevicherialourdes.pedidos.domain.model.ProductoVendible;
import pe.cevicherialourdes.pedidos.domain.port.in.RegistrarPedidoUseCase;
import pe.cevicherialourdes.pedidos.domain.port.out.CatalogoProductos;
import pe.cevicherialourdes.pedidos.domain.port.out.CuentaRepositorio;
import pe.cevicherialourdes.pedidos.domain.port.out.NotificadorCocina;
import pe.cevicherialourdes.pedidos.domain.port.out.PedidoRepositorio;
import pe.cevicherialourdes.shared.domain.exception.ConflictoNegocioException;
import pe.cevicherialourdes.shared.domain.exception.ReglaNegocioException;

@Service
public class RegistrarPedidoService implements RegistrarPedidoUseCase {

    private static final Logger log = LoggerFactory.getLogger(RegistrarPedidoService.class);

    private final CuentaRepositorio cuentas;
    private final PedidoRepositorio pedidos;
    private final CatalogoProductos catalogo;
    private final NotificadorCocina cocina;
    private final Clock clock;

    public RegistrarPedidoService(CuentaRepositorio cuentas, PedidoRepositorio pedidos, CatalogoProductos catalogo,
                                  NotificadorCocina cocina, Clock clock) {
        this.cuentas = cuentas;
        this.pedidos = pedidos;
        this.catalogo = catalogo;
        this.cocina = cocina;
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

        Cuenta cuenta = cuentas.guardar(Cuenta.abrirEnMesa(mesa, ahora));
        Pedido pedido = cuenta.registrarPedido(creadoPor, detalles, ahora);
        Cuenta actualizada = cuentas.guardar(cuenta);
        Pedido guardado = pedidos.guardar(pedido);

        if (guardado.vaACocina()) {
            cocina.comandaRegistrada(ComandaRegistrada.de(actualizada, guardado));
        }
        log.info("Pedido {} registrado: cuenta {} mesa {} ({} items, {})", guardado.getId(), actualizada.getId(),
                mesa, detalles.size(), guardado.getEstado());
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
            detalles.add(DetallePedido.nuevo(producto, linea.cantidad()));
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
