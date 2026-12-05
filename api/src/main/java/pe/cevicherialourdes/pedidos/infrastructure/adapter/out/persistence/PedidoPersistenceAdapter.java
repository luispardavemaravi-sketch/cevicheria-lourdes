package pe.cevicherialourdes.pedidos.infrastructure.adapter.out.persistence;

import org.springframework.stereotype.Component;

import pe.cevicherialourdes.pedidos.domain.model.Pedido;
import pe.cevicherialourdes.pedidos.domain.port.out.PedidoRepositorio;

@Component
class PedidoPersistenceAdapter implements PedidoRepositorio {

    private final PedidoJpaRepository jpa;

    PedidoPersistenceAdapter(PedidoJpaRepository jpa) {
        this.jpa = jpa;
    }

    @Override
    public Pedido guardar(Pedido pedido) {
        return jpa.saveAndFlush(PedidoEntity.desde(pedido)).aDominio(pedido);
    }
}
