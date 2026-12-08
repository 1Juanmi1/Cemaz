function validarCantidadInventario(valor){
    if(valor === null || valor === undefined || typeof valor === "boolean"){
        return {valida:false, cantidad:null, mensaje:"La cantidad debe ser un entero mayor o igual a cero."};
    }

    if(typeof valor === "string"){
        const texto = valor.trim();
        if(texto === ""){
            return {valida:false, cantidad:null, mensaje:"La cantidad debe ser un entero mayor o igual a cero."};
        }
        if(!/^[-+]?\d+$/.test(texto)){
            return {valida:false, cantidad:null, mensaje:"La cantidad debe ser un entero mayor o igual a cero."};
        }
    }else if(typeof valor !== "number"){
        return {valida:false, cantidad:null, mensaje:"La cantidad debe ser un entero mayor o igual a cero."};
    }

    const cantidad = Number(valor);
    if(!Number.isFinite(cantidad) || !Number.isInteger(cantidad) || cantidad < 0){
        return {valida:false, cantidad:null, mensaje:"La cantidad debe ser un entero mayor o igual a cero."};
    }

    return {valida:true, cantidad, mensaje:""};
}

function calcularDescuentosPedido(solicitud, productos){
    const resultado = {descuentos:[], faltantes:[]};
    const itemsSolicitados = solicitud && Array.isArray(solicitud.productos)
        ? solicitud.productos
        : [];
    const catalogo = Array.isArray(productos) ? productos : [];
    const requeridos = new Map();

    catalogo.forEach(producto => {
        if(producto && producto.id !== undefined){
            if(!requeridos.has(producto.id)){
                requeridos.set(producto.id, null);
            }
        }
    });

    itemsSolicitados.forEach(item => {
        if(!item || (item.estado !== "Comprado" && item.estado !== "Comprado Más")){
            return;
        }

        const producto = catalogo.find(candidato =>
            candidato && String(candidato.id) === String(item.id)
        );
        if(!producto){
            return;
        }
        if(!validarCantidadInventario(producto.stock).valida){
            return;
        }

        const cantidad = Number(item.cantidad);
        if(!Number.isFinite(cantidad) || !Number.isInteger(cantidad) || cantidad <= 0){
            return;
        }

        const existente = requeridos.get(producto.id);
        if(existente){
            existente.cantidad += cantidad;
        }else{
            requeridos.set(producto.id, {
                id:producto.id,
                nombre:producto.nombre || item.nombre || "",
                cantidad,
                disponible:Number(producto.stock)
            });
        }
    });

    requeridos.forEach(requerido => {
        if(!requerido){
            return;
        }
        if(requerido.disponible < requerido.cantidad){
            resultado.faltantes.push({
                id:requerido.id,
                nombre:requerido.nombre,
                disponible:requerido.disponible,
                requerido:requerido.cantidad
            });
        }else{
            resultado.descuentos.push({
                id:requerido.id,
                nombre:requerido.nombre,
                cantidad:requerido.cantidad
            });
        }
    });

    return resultado;
}

function productosConStockBajo(productos){
    if(!Array.isArray(productos)){
        return [];
    }

    return productos.filter(producto => {
        if(!producto){
            return false;
        }
        return validarCantidadInventario(producto.stock).valida &&
            validarCantidadInventario(producto.stockMinimo).valida &&
            Number(producto.stock) <= Number(producto.stockMinimo);
    });
}

if(typeof module !== "undefined"){
    module.exports = {
        validarCantidadInventario,
        calcularDescuentosPedido,
        productosConStockBajo
    };
}
