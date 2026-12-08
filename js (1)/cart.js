let carrito = [];
let observacionesSolicitud = "";
let solicitudUrgente = false;
let solicitudEnviando = false;
let mensajeSolicitud = "";

function puedeSolicitarProducto(producto){
    if(!producto || !usuarioActual){
        return false;
    }

    return usuarioActual.rol === "admin" && usuarioActual.activo === true ||
        producto.categoria === usuarioActual.categoria;
}

function agregarProducto(id){

    const producto =
    productos.find(
        p => String(p.id) === String(id)
    );

    if(!puedeSolicitarProducto(producto)){
        return;
    }

    mensajeSolicitud = "";

    let item =
    carrito.find(
        p => String(p.id) === String(id)
    );

    if(item){

        item.cantidad++;

    }else{

        carrito.push({
            id:producto.id,
            nombre:producto.nombre,
            unidad:producto.unidad,
            cantidad:1
        });

    }

    actualizarCantidadesCatalogo();
    actualizarCarrito();

}

function quitarProducto(id){

    let item =
    carrito.find(
        p => String(p.id) === String(id)
    );

    if(!item) return;

    mensajeSolicitud = "";

    item.cantidad--;

    if(item.cantidad <= 0){

        carrito =
        carrito.filter(
            p => String(p.id) !== String(id)
        );

    }

actualizarCarrito();

actualizarCantidadesCatalogo();

}

function obtenerCantidad(id){

    let item =
    carrito.find(
        p => String(p.id) === String(id)
    );

    return item ? item.cantidad : 0;
}

function establecerCantidadProducto(id, valor){
    const cantidad = Number(valor);

    if(!Number.isInteger(cantidad) || cantidad < 0){
        alert("Ingresa una cantidad entera igual o mayor que cero.");
        actualizarCantidadesCatalogo();
        return;
    }

    const item = carrito.find(producto => String(producto.id) === String(id));
    mensajeSolicitud = "";

    if(cantidad === 0){
        carrito = carrito.filter(producto => String(producto.id) !== String(id));
    }else if(item){
        item.cantidad = cantidad;
    }else{
        const producto = productos.find(producto => String(producto.id) === String(id));

        if(!puedeSolicitarProducto(producto)){
            return;
        }

        carrito.push({
            id:producto.id,
            nombre:producto.nombre,
            unidad:producto.unidad,
            cantidad
        });
    }

    actualizarCarrito();
    actualizarCantidadesCatalogo();
}

function actualizarCarrito(){

    let html = "";

    if(carrito.length === 0){
        html = `<p class="empty-state">Tu solicitud todavía está vacía.</p>`;
    }

    carrito.forEach(item=>{

        html += `
        <div class="cart-item">
            <span>${escaparHTML(item.nombre)}${item.unidad ? ` (${escaparHTML(item.unidad)})` : ""}</span>
            <strong>${item.cantidad}</strong>
        </div>
        `;
    });

    html += `
    <label class="urgent-option">
        <input type="checkbox" ${solicitudUrgente ? "checked" : ""}
            onchange="solicitudUrgente=this.checked">
        <span>🚨 Marcar esta compra como urgente</span>
    </label>
    <label for="observacionesSolicitud">Observaciones o producto faltante/nuevo</label>
    <textarea id="observacionesSolicitud" rows="3"
        placeholder="Escribe aquí si falta un producto o necesitas solicitar uno nuevo..."
        oninput="observacionesSolicitud=this.value; document.getElementById('enviarSolicitudBtn').disabled=solicitudEnviando || (carrito.length===0 && !this.value.trim())">${escaparHTML(observacionesSolicitud)}</textarea>
    <p class="solicitud-status" data-error="${mensajeSolicitud.includes("rechazó") ? "true" : "false"}"
        role="status" aria-live="polite">${escaparHTML(mensajeSolicitud)}</p>
    <button id="enviarSolicitudBtn" onclick="enviarSolicitud()" ${solicitudEnviando || (carrito.length === 0 && !observacionesSolicitud.trim()) ? "disabled" : ""}>
        ${solicitudEnviando ? "Enviando..." : "Enviar solicitud"}
    </button>
    `;

    const contenedor = document.getElementById("carrito");

    if(contenedor){
        contenedor.innerHTML = html;
    }
}

async function enviarSolicitud(){

    if(solicitudEnviando){
        return;
    }

    const observaciones = observacionesSolicitud.trim();
    const pedidoAdministrativo =
        usuarioActual?.rol === "admin" && usuarioActual.activo === true;

    if(carrito.length === 0 && !observaciones){

        mensajeSolicitud = "Agrega productos o escribe una observación antes de enviar.";
        actualizarCarrito();
        return;
    }

    const nuevaSolicitud = {

        id:`${Date.now()}-${Math.random().toString(36).slice(2)}`,
        uid:usuarioActual.uid || "",
        usuario:
        usuarioActual.usuario,

        categoria:
        pedidoAdministrativo ? "Administración" : usuarioActual.categoria,

        ...(pedidoAdministrativo ? {pedidoAdministrativo:true} : {}),

        fecha:
        new Date().toISOString(),

        creadoEn:Date.now(),

        productos:
        carrito.map(producto => ({...producto})),

        urgente:solicitudUrgente,

        observaciones,

        estado:
        "Pendiente",

        completada:false

    };

    solicitudes.push(nuevaSolicitud);
    solicitudEnviando = true;
    mensajeSolicitud = "Enviando solicitud...";
    actualizarCarrito();

    let guardado = false;
    try{
        guardado = await guardarSolicitudes(nuevaSolicitud, false);
    }catch(error){
        console.error("No se pudo enviar la solicitud:", error);
    }finally{
        solicitudEnviando = false;
    }

    if(!guardado){
        solicitudes = solicitudes.filter(solicitud => solicitud.id !== nuevaSolicitud.id);
        guardarEnLocalStorage("solicitudes", solicitudes);
        if(mensajeSolicitud === "Enviando solicitud..."){
            mensajeSolicitud = "No se pudo enviar la solicitud. Tus productos y observaciones siguen aquí; inténtalo de nuevo.";
        }
        actualizarCarrito();
        return;
    }

    carrito = [];
    observacionesSolicitud = "";
    solicitudUrgente = false;
    mensajeSolicitud = "Solicitud enviada correctamente. Puedes seguir usando la aplicación.";

    actualizarCarrito();

    actualizarCantidadesCatalogo();

}
