let filtrosSolicitudesActuales = {};
let seccionSolicitudesAdmin = "pendientes";
let productosAdminCompactos = localStorage.getItem("productosAdminCompactos") !== "false";
let filtrosProductosAdmin = {
    texto:"",
    categoria:"",
    subcategoria:""
};
let paginaProductosAdmin = 1;
const productosPorPaginaAdmin = 30;
let busquedaInventarioAdmin = "";

function mostrarPedidoAdmin(){
    if(usuarioActual?.rol !== "admin" || usuarioActual.activo !== true){
        alert("Solo un administrador activo puede realizar pedidos combinados.");
        return;
    }

    const contenedor = document.getElementById("listaProductos");
    if(!contenedor){
        return;
    }

    contenedor.innerHTML = `
        <div class="layout admin-order-layout">
            <section id="catalogoPedidoAdmin" aria-label="Catálogo completo"></section>
            <section class="panelCarrito">
                <h2>🛒 Pedido administrativo</h2>
                <div id="carrito"></div>
            </section>
        </div>
    `;
    contenedorCatalogoActual = "catalogoPedidoAdmin";
    gruposCatalogoAbiertos.clear();
    catalogoUsuarioInicializado = false;
    renderCatalogoUsuario();
    actualizarCarrito();
}

function mostrarInventario(){
    const catalogo = [...productos].sort((a, b) =>
        String(a.nombre || "").localeCompare(String(b.nombre || ""), "es")
    );
    const busqueda = busquedaInventarioAdmin.trim().toLocaleLowerCase();
    const productosFiltrados = catalogo.filter(producto =>
        [producto.nombre, producto.categoria, producto.unidad]
            .some(valor => String(valor || "").toLocaleLowerCase().includes(busqueda))
    );
    const productosBajos = new Set(
        productosConStockBajo(productos).map(producto => String(producto.id))
    );
    const filas = productosFiltrados.length
        ? productosFiltrados.map(producto => {
            const id = escaparHTML(JSON.stringify(producto.id));
            const stockControlado = validarCantidadInventario(producto.stock).valida;
            const minimoValido = validarCantidadInventario(producto.stockMinimo).valida;
            const stockBajo = productosBajos.has(String(producto.id));
            const minimo = minimoValido ? Number(producto.stockMinimo) : 0;

            return `
                <tr class="${stockBajo ? "inventory-low-stock" : ""}">
                    <th scope="row">${escaparHTML(producto.nombre || "Sin nombre")}</th>
                    <td>${escaparHTML(producto.categoria || "Sin categoría")}</td>
                    <td>${escaparHTML(producto.unidad || "—")}</td>
                    <td>${stockControlado ? Number(producto.stock) : "Sin control"}</td>
                    <td>
                        <label class="inventory-minimum-label">
                            <span class="inventory-sr-only">Stock mínimo de ${escaparHTML(producto.nombre || "")}</span>
                            <input type="number" min="0" step="1" value="${minimo}"
                                onchange="guardarStockMinimo(${id}, this.value)">
                        </label>
                    </td>
                    <td><span class="inventory-status ${stockBajo ? "inventory-status-low" : ""}">
                        ${stockBajo ? "Stock bajo" : stockControlado ? "Disponible" : "Sin control"}
                    </span></td>
                </tr>
            `;
        }).join("")
        : `<tr><td class="inventory-empty" colspan="6">No hay productos que coincidan con la búsqueda.</td></tr>`;

    const opcionesProductos = catalogo.map(producto =>
        `<option value="${escaparHTML(String(producto.id))}">${escaparHTML(producto.nombre || "Sin nombre")}</option>`
    ).join("");

    document.getElementById("listaProductos").innerHTML = `
        <section class="inventory-panel">
            <header class="admin-section-heading">
                <div>
                    <p class="admin-eyebrow">ADMINISTRACIÓN</p>
                    <h2>Inventario</h2>
                    <p class="muted">Consulta existencias, niveles mínimos y registra movimientos.</p>
                </div>
                <button type="button" class="button-secondary" onclick="mostrarPanelProductos()">← Productos</button>
            </header>

            <label class="inventory-search">
                <span>Buscar por nombre, categoría o unidad</span>
                <input type="search" value="${escaparHTML(busquedaInventarioAdmin)}"
                    oninput="filtrarInventario(this.value)" aria-label="Buscar inventario">
            </label>

            <div class="inventory-table-wrap">
                <table class="inventory-table">
                    <thead><tr>
                        <th scope="col">Producto</th>
                        <th scope="col">Categoría</th>
                        <th scope="col">Unidad</th>
                        <th scope="col">Stock</th>
                        <th scope="col">Mínimo</th>
                        <th scope="col">Estado</th>
                    </tr></thead>
                    <tbody>${filas}</tbody>
                </table>
            </div>

            <form class="inventory-movement-form" onsubmit="registrarMovimientoDesdeFormulario(event)">
                <div>
                    <p class="admin-eyebrow">MOVIMIENTO MANUAL</p>
                    <h3>Actualizar existencias</h3>
                </div>
                <label>Producto
                    <select id="inventoryMovementProduct" required>
                        <option value="">Selecciona un producto</option>${opcionesProductos}
                    </select>
                </label>
                <label>Tipo
                    <select id="inventoryMovementType" onchange="actualizarAyudaMovimientoInventario()">
                        <option value="entrada">Entrada</option>
                        <option value="ajuste">Ajuste (+/-)</option>
                    </select>
                </label>
                <label>Cantidad
                    <input id="inventoryMovementQuantity" type="number" step="1" min="0" required>
                </label>
                <label>Motivo
                    <input id="inventoryMovementReason" maxlength="240" required
                        placeholder="Ej. Compra o merma">
                </label>
                <p id="inventoryMovementHelp" class="inventory-help">Registra una cantidad recibida.</p>
                <button type="submit">Guardar movimiento</button>
            </form>
        </section>
    `;
}

function filtrarInventario(texto){
    busquedaInventarioAdmin = String(texto || "");
    mostrarInventario();
    const campo = document.querySelector(".inventory-search input");
    if(campo){
        campo.focus();
        campo.setSelectionRange(busquedaInventarioAdmin.length, busquedaInventarioAdmin.length);
    }
}

function actualizarAyudaMovimientoInventario(){
    const tipo = document.getElementById("inventoryMovementType").value;
    const cantidad = document.getElementById("inventoryMovementQuantity");
    const ayuda = document.getElementById("inventoryMovementHelp");
    if(tipo === "ajuste"){
        cantidad.removeAttribute("min");
        ayuda.textContent = "Usa un valor negativo para descontar existencias.";
    }else{
        cantidad.min = "0";
        ayuda.textContent = "Registra una cantidad recibida.";
    }
}

async function registrarMovimientoDesdeFormulario(event){
    event.preventDefault();
    const productoId = document.getElementById("inventoryMovementProduct").value;
    const tipo = document.getElementById("inventoryMovementType").value;
    const cantidad = document.getElementById("inventoryMovementQuantity").value;
    const motivo = document.getElementById("inventoryMovementReason").value;
    const guardado = tipo === "entrada"
        ? await registrarEntradaInventario(productoId, cantidad, motivo)
        : await registrarMovimientoInventario({
            productoId,
            tipo,
            cantidad:Number(cantidad),
            motivo
        });

    if(guardado){
        mostrarInventario();
    }
}

async function registrarEntradaInventario(productoId, valor, motivo){
    return registrarMovimientoInventario({
        productoId,
        tipo:"entrada",
        cantidad:valor,
        motivo
    });
}

async function guardarStockMinimo(productoId, valor){
    const producto = productos.find(item => String(item.id) === String(productoId));
    const validacion = validarCantidadInventario(valor);
    if(!producto || !validacion.valida || !Number.isSafeInteger(validacion.cantidad)){
        alert("El stock mínimo debe ser un entero mayor o igual a cero.");
        mostrarInventario();
        return false;
    }

    const minimoAnterior = producto.stockMinimo;
    producto.stockMinimo = validacion.cantidad;
    if(!await guardarProductos()){
        producto.stockMinimo = minimoAnterior;
        localStorage.setItem("productos", JSON.stringify(productos));
        alert("No se pudo guardar el stock mínimo.");
        return false;
    }
    mostrarInventario();
    return true;
}

async function registrarMovimientoInventario(movimiento){
    if(usuarioActual?.rol !== "admin" || usuarioActual?.activo !== true){
        alert("Solo un administrador activo puede registrar movimientos de inventario.");
        return false;
    }

    const motivo = String(movimiento?.motivo || "").trim();
    const productoId = movimiento?.productoId;
    const producto = productos.find(item =>
        String(item.id) === String(productoId)
    );
    const tipo = movimiento?.tipo;
    let cantidad = movimiento?.cantidad;

    if(productoId === null || productoId === undefined || String(productoId).trim() === "" ||
        !producto || !motivo || !["entrada", "ajuste", "pedido"].includes(tipo)
    ){
        alert("El movimiento requiere un producto, un tipo válido y un motivo.");
        return false;
    }

    if(tipo === "entrada"){
        const validacion = validarCantidadInventario(cantidad);
        if(!validacion.valida){
            alert("La cantidad de entrada debe ser un entero mayor o igual a cero.");
            return false;
        }
        cantidad = validacion.cantidad;
    }else if(tipo === "pedido"){
        const validacion = validarCantidadInventario(cantidad);
        if(!validacion.valida || !Number.isSafeInteger(validacion.cantidad)){
            alert("La cantidad del pedido debe ser un entero mayor o igual a cero.");
            return false;
        }
        cantidad = -validacion.cantidad;
    }else{
        if(typeof cantidad === "string" && !/^[+-]?\d+$/.test(cantidad.trim())){
            alert("La cantidad del movimiento debe ser un número entero.");
            return false;
        }
        cantidad = Number(cantidad);
        if(!Number.isSafeInteger(cantidad)){
            alert("La cantidad del ajuste debe ser un número entero.");
            return false;
        }
    }

    const stockActualValido = validarCantidadInventario(producto.stock);
    if(producto.stock !== null && producto.stock !== undefined && !stockActualValido.valida){
        alert("El stock actual del producto no es válido.");
        return false;
    }
    const cantidadAnterior = stockActualValido.valida ? stockActualValido.cantidad : 0;
    const cantidadNueva = cantidadAnterior + cantidad;
    if(!Number.isSafeInteger(cantidadNueva) || cantidadNueva < 0){
        alert("El movimiento no puede dejar el inventario en negativo.");
        return false;
    }

    const stockAnterior = producto.stock;
    producto.stock = cantidadNueva;
    if(!await guardarProductos()){
        producto.stock = stockAnterior;
        localStorage.setItem("productos", JSON.stringify(productos));
        return false;
    }

    let movimientos = [];
    try{
        movimientos = JSON.parse(localStorage.getItem("inventoryMovements")) || [];
    }catch(error){
        console.error("No se pudieron leer los movimientos locales:", error);
    }
    const movimientoGuardado = {
        id:`${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        productoId:producto.id,
        nombre:producto.nombre || "",
        tipo,
        cantidad,
        cantidadAnterior,
        cantidadNueva,
        motivo,
        uid:usuarioActual?.uid || null,
        usuario:usuarioActual?.usuario || null,
        fecha:new Date().toISOString(),
        creadoEn:Date.now()
    };

    if(typeof guardarMovimientoInventarioFirebase === "function" &&
        !await guardarMovimientoInventarioFirebase(movimientoGuardado)
    ){
        producto.stock = stockAnterior;
        localStorage.setItem("productos", JSON.stringify(productos));
        await guardarProductos();
        return false;
    }

    movimientos.push(movimientoGuardado);
    localStorage.setItem("inventoryMovements", JSON.stringify(movimientos));
    return true;
}

function mostrarSolicitudesAdmin(
    filtros = filtrosSolicitudesActuales,
    seccion = seccionSolicitudesAdmin
){
    filtrosSolicitudesActuales = filtros;
    seccionSolicitudesAdmin = seccion;

    const usuarioSeleccionado = filtros.usuario || "";
    const categoriaSeleccionada = filtros.categoria || "";
    const estadoSeleccionado = filtros.estado || "";
    const fechaDesde = filtros.desde || "";
    const fechaHasta = filtros.hasta || "";

    const usuariosOptions = [...new Set(solicitudes.map(s => s.usuario))]
        .sort((a, b) => a.localeCompare(b, "es"))
        .map(usuario => `<option value="${escaparHTML(usuario)}" ${usuario === usuarioSeleccionado ? "selected" : ""}>${escaparHTML(usuario)}</option>`)
        .join("");

    const categoriasOptions = [...new Set(solicitudes.map(s => s.categoria).filter(Boolean))]
        .sort((a, b) => a.localeCompare(b, "es"))
        .map(categoria => `<option value="${escaparHTML(categoria)}" ${categoria === categoriaSeleccionada ? "selected" : ""}>${escaparHTML(categoria)}</option>`)
        .join("");

    const filtrosHtml = `
        <div class="filters-grid">
            <label>Desde<input id="solicitudDesde" type="date" value="${fechaDesde}"></label>
            <label>Hasta<input id="solicitudHasta" type="date" value="${fechaHasta}"></label>
            <label>Usuario<select id="filtroUsuario">
                <option value="">Todos</option>${usuariosOptions}
            </select></label>
            <label>Categoría<select id="filtroSolicitudCategoria">
                <option value="">Todas</option>${categoriasOptions}
            </select></label>
            <label>Estado<select id="filtroSolicitudEstado">
                <option value="">Todos</option>
                ${["Pendiente", "Comprado", "Comprado Más", "Comprado Menos", "No Comprado"]
                    .map(estado => `<option ${estado === estadoSeleccionado ? "selected" : ""}>${estado}</option>`).join("")}
            </select></label>
            <button onclick="filtrarSolicitudesAdmin()">Aplicar filtros</button>
        </div>
    `;

    const solicitudesOrdenadas = solicitudes
        .map((solicitud, indiceOriginal) => ({ solicitud, indiceOriginal }))
        .filter(({ solicitud }) =>
            seccion === "completas"
                ? solicitudEstaCompletada(solicitud)
                : !solicitudEstaCompletada(solicitud)
        )
        .sort((a, b) => obtenerFechaSolicitud(b.solicitud) - obtenerFechaSolicitud(a.solicitud))
        .filter(({ solicitud }) => {
            const fecha = obtenerFechaSolicitud(solicitud);
            const fechaLocal = fecha ? new Date(fecha) : null;
            const fechaISO = fechaLocal
                ? `${fechaLocal.getFullYear()}-${String(fechaLocal.getMonth() + 1).padStart(2, "0")}-${String(fechaLocal.getDate()).padStart(2, "0")}`
                : "";
            const estadoProducto = (solicitud.productos || []).some(producto =>
                (producto.estado || "Pendiente") === estadoSeleccionado
            );

            return (!usuarioSeleccionado || solicitud.usuario === usuarioSeleccionado) &&
                (!categoriaSeleccionada || solicitud.categoria === categoriaSeleccionada) &&
                (!estadoSeleccionado || solicitud.estado === estadoSeleccionado || estadoProducto) &&
                (!fechaDesde || fechaISO >= fechaDesde) &&
                (!fechaHasta || fechaISO <= fechaHasta);
        });

    let html = `
        <h2>📋 Solicitudes</h2>
        <div class="request-tabs" role="tablist" aria-label="Sección de solicitudes">
            <button class="${seccion === "pendientes" ? "active" : ""}"
                onclick="cambiarSeccionSolicitudes('pendientes')">
                Pendientes (${solicitudes.filter(s => !solicitudEstaCompletada(s)).length})
            </button>
            <button class="${seccion === "completas" ? "active" : ""}"
                onclick="cambiarSeccionSolicitudes('completas')">
                Completas (${solicitudes.filter(s => solicitudEstaCompletada(s)).length})
            </button>
        </div>
        ${filtrosHtml}
        <p class="muted">${solicitudesOrdenadas.length} solicitudes</p>
        <hr>
    `;

    solicitudesOrdenadas.forEach(({ solicitud, indiceOriginal }) => {
        const fecha = obtenerFechaSolicitud(solicitud);

        html += `
            <article class="producto-card request-card">
                <h3>${escaparHTML(solicitud.usuario)}</h3>
                <p>${escaparHTML(solicitud.categoria || "Sin categoría")}</p>
                <p>${fecha ? new Date(fecha).toLocaleString("es") : escaparHTML(solicitud.fecha || "Fecha desconocida")}</p>
                <p>Estado general: <strong>${escaparHTML(solicitud.estado || "Pendiente")}</strong></p>
                ${solicitud.urgente === true
                    ? `<p class="urgent-badge" role="note">🚨 Pedido urgente</p>`
                    : ""}
                ${solicitud.observaciones
                    ? `<p class="request-observation"><strong>Observaciones / producto faltante:</strong><br>${escaparHTML(solicitud.observaciones)}</p>`
                    : ""}
        `;

        (solicitud.productos || []).forEach(producto => {
            const estado = producto.estado || "Pendiente";
            const unidad = producto.unidad
                ? ` (${escaparHTML(producto.unidad)})`
                : "";

            html += `
                <div class="request-product">
                    <strong>${escaparHTML(producto.nombre)}${unidad}</strong> x${Number(producto.cantidad) || 0}
                    <label>Estado
                        <select onchange="cambiarEstadoProducto(${indiceOriginal}, ${producto.id}, this.value)">
                            ${["Pendiente", "Comprado", "Comprado Más", "Comprado Menos", "No Comprado"]
                                .map(opcion => `<option ${estado === opcion ? "selected" : ""}>${opcion}</option>`).join("")}
                        </select>
                    </label>
                    <label>Observación
                        <textarea rows="2" placeholder="Añadir observación..."
                            onchange="guardarObservacionProducto(${indiceOriginal}, ${producto.id}, this.value)">${escaparHTML(producto.observacion || "")}</textarea>
                    </label>
                </div>
            `;
        });

        if(seccion === "pendientes"){
            html += `<button onclick="compraCompleta(${indiceOriginal})">✅ Completar solicitud</button>`;
        }

        html += `</article>`;
    });

    document.getElementById("listaProductos").innerHTML = `
        <div id="panelSolicitudes">${html}</div>
    `;
}

function solicitudEstaCompletada(solicitud){
    return solicitud.completada === true ||
        solicitud.estado === "Comprado" ||
        solicitud.estado === "Completada";
}

function cambiarSeccionSolicitudes(seccion){
    mostrarSolicitudesAdmin(filtrosSolicitudesActuales, seccion);
}

function obtenerFechaSolicitud(solicitud){
    const fechaGuardada = Number(solicitud.creadoEn);

    if(Number.isFinite(fechaGuardada) && fechaGuardada > 0){
        return fechaGuardada;
    }

    const fechaTexto = solicitud.fecha || "";
    const fechaISO = Date.parse(fechaTexto);

    if(!Number.isNaN(fechaISO)){
        return fechaISO;
    }

    const partes = fechaTexto.match(
        /^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:,\s*(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?)?$/i
    );

    if(!partes){
        return 0;
    }

    const primero = Number(partes[1]);
    const segundo = Number(partes[2]);
    const mes = segundo > 12 ? primero : segundo;
    const dia = segundo > 12 ? segundo : primero;
    let hora = Number(partes[4] || 0);
    const sufijo = (partes[7] || "").toUpperCase();

    if(sufijo === "PM" && hora < 12){
        hora += 12;
    }else if(sufijo === "AM" && hora === 12){
        hora = 0;
    }

    const fecha = new Date(
        Number(partes[3]),
        mes - 1,
        dia,
        hora,
        Number(partes[5] || 0),
        Number(partes[6] || 0)
    ).getTime();

    return Number.isNaN(fecha) ? 0 : fecha;
}

function filtrarSolicitudesAdmin(){
    mostrarSolicitudesAdmin({
        desde:document.getElementById("solicitudDesde").value,
        hasta:document.getElementById("solicitudHasta").value,
        usuario:document.getElementById("filtroUsuario").value,
        categoria:document.getElementById("filtroSolicitudCategoria").value,
        estado:document.getElementById("filtroSolicitudEstado").value
    });
}

function guardarObservacionProducto(solicitudIndex, productoId, observacion){
    const producto = solicitudes[solicitudIndex]?.productos.find(item => item.id === productoId);

    if(!producto){
        return;
    }

    producto.observacion = observacion.trim();
    guardarSolicitudes(solicitudes[solicitudIndex]);
}

function obtenerProductosComprados(solicitud){
    const requeridos = new Map();
    (Array.isArray(solicitud?.productos) ? solicitud.productos : []).forEach(item => {
        if(!item || (item.estado !== "Comprado" && item.estado !== "Comprado Más")){
            return;
        }

        const cantidad = Number(item.cantidad);
        if(item.id === undefined || item.id === null ||
            !Number.isSafeInteger(cantidad) || cantidad <= 0
        ){
            return;
        }

        const clave = String(item.id);
        const existente = requeridos.get(clave);
        if(existente){
            existente.cantidad += cantidad;
        }else{
            requeridos.set(clave, {
                id:item.id,
                nombre:item.nombre || "",
                cantidad
            });
        }
    });
    return [...requeridos.values()];
}

function validarDescuentosSolicitud(solicitud, catalogo){
    const productosComprados = obtenerProductosComprados(solicitud);
    const idsCatalogo = new Set(catalogo.map(producto => String(producto.id)));
    const faltantesProducto = productosComprados
        .filter(item => !idsCatalogo.has(String(item.id)))
        .map(item => ({
            ...item,
            disponible:0,
            motivo:"missing"
        }));
    const {descuentos, faltantes:stockInsuficiente} =
        calcularDescuentosPedido(solicitud, catalogo);

    return {
        descuentos,
        faltantes:[
            ...faltantesProducto,
            ...stockInsuficiente.map(item => ({...item, motivo:"insufficient-stock"}))
        ]
    };
}

function movimientosPedido(solicitud, descuentos, catalogo){
    const fecha = new Date().toISOString();
    const creadoEn = Date.now();
    return descuentos.map(descuento => {
        const producto = catalogo.find(item =>
            String(item.id) === String(descuento.id)
        );
        const cantidadAnterior = Number(producto.stock);
        const cantidadNueva = cantidadAnterior - descuento.cantidad;
        return {
            id:`${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
            productoId:producto.id,
            nombre:producto.nombre || descuento.nombre || "",
            tipo:"pedido",
            cantidad:-descuento.cantidad,
            cantidadAnterior,
            cantidadNueva,
            motivo:`Solicitud ${solicitud.id}`,
            requestId:String(solicitud.id),
            uid:solicitud.uid || usuarioActual?.uid || null,
            usuario:solicitud.usuario || usuarioActual?.usuario || null,
            fecha,
            creadoEn
        };
    });
}

function obtenerSolicitudEnMemoria(solicitud){
    return Array.isArray(solicitudes)
        ? solicitudes.find(item => String(item.id) === String(solicitud.id)) || solicitud
        : solicitud;
}

async function completarSolicitudConInventario(solicitud){
    if(!solicitud || solicitud.id === undefined || solicitud.id === null){
        throw new Error("No se encontró la solicitud que se quiere completar.");
    }

    if(firestoreDb){
        const solicitudRef = firestoreDb.collection("requests").doc(String(solicitud.id));
        const resultado = await firestoreDb.runTransaction(async transaccion => {
            const solicitudSnapshot = await transaccion.get(solicitudRef);
            if(!solicitudSnapshot.exists){
                throw new Error("No se encontró la solicitud en Firebase.");
            }

            const solicitudActual = {
                ...solicitudSnapshot.data(),
                id:String(solicitud.id)
            };
            if(solicitudEstaCompletada(solicitudActual)){
                const stocksActualizados = [];
                for(const item of obtenerProductosComprados(solicitudActual)){
                    const referencia = firestoreDb.collection("products").doc(String(item.id));
                    const snapshot = await transaccion.get(referencia);
                    if(snapshot.exists){
                        const productoActual = snapshot.data();
                        stocksActualizados.push({
                            id:productoActual.id ?? snapshot.id ?? item.id,
                            stock:productoActual.stock
                        });
                    }
                }
                return {
                    ok:true,
                    yaAplicada:true,
                    faltantes:[],
                    stocksActualizados,
                    solicitudActualizada:solicitudActual
                };
            }

            const productosComprados = obtenerProductosComprados(solicitudActual);
            const lecturas = [];
            for(const item of productosComprados){
                const referencia = firestoreDb.collection("products").doc(String(item.id));
                const snapshot = await transaccion.get(referencia);
                lecturas.push({item, referencia, snapshot});
            }

            const catalogo = lecturas
                .filter(lectura => lectura.snapshot.exists)
                .map(lectura => ({
                    ...lectura.snapshot.data(),
                    id:lectura.snapshot.data().id ?? lectura.snapshot.id ?? lectura.item.id
                }));
            const validacion = validarDescuentosSolicitud(solicitudActual, catalogo);
            if(validacion.faltantes.length > 0){
                return {
                    ok:false,
                    yaAplicada:false,
                    faltantes:validacion.faltantes
                };
            }

            const descuentos = validacion.descuentos;
            const movimientos = movimientosPedido(solicitudActual, descuentos, catalogo);
            const stocksActualizados = [];
            descuentos.forEach(descuento => {
                const referencia = firestoreDb.collection("products").doc(String(descuento.id));
                const producto = catalogo.find(item =>
                    String(item.id) === String(descuento.id)
                );
                const stock = Number(producto.stock) - descuento.cantidad;
                transaccion.update(referencia, {stock});
                stocksActualizados.push({id:producto.id, stock});
            });
            movimientos.forEach(movimiento => {
                const referencia = firestoreDb.collection("inventoryMovements")
                    .doc(String(movimiento.id));
                transaccion.set(referencia, movimiento);
            });
            transaccion.update(solicitudRef, {
                completada:true,
                estado:"Completada"
            });

            return {
                ok:true,
                yaAplicada:false,
                faltantes:[],
                stocksActualizados,
                descuentos,
                solicitudActualizada:{
                    ...solicitudActual,
                    completada:true,
                    estado:"Completada"
                }
            };
        });

        if(resultado.ok){
            (resultado.stocksActualizados || []).forEach(productoActualizado => {
                const productoLocal = productos.find(item =>
                    String(item.id) === String(productoActualizado.id)
                );
                if(productoLocal &&
                    Object.prototype.hasOwnProperty.call(productoActualizado, "stock")
                ){
                    productoLocal.stock = productoActualizado.stock;
                }
            });
            localStorage.setItem("productos", JSON.stringify(productos));
            const solicitudLocal = obtenerSolicitudEnMemoria(solicitud);
            Object.assign(solicitudLocal, resultado.solicitudActualizada || {
                completada:true,
                estado:"Completada"
            });
            localStorage.setItem("solicitudes", JSON.stringify(solicitudes));
        }

        return {
            ok:resultado.ok,
            yaAplicada:resultado.yaAplicada,
            faltantes:resultado.faltantes
        };
    }

    const solicitudLocal = obtenerSolicitudEnMemoria(solicitud);
    if(solicitudEstaCompletada(solicitudLocal)){
        return {ok:true, yaAplicada:true, faltantes:[]};
    }

    const validacion = validarDescuentosSolicitud(solicitudLocal, productos);
    if(validacion.faltantes.length > 0){
        return {
            ok:false,
            yaAplicada:false,
            faltantes:validacion.faltantes
        };
    }

    const claves = ["productos", "inventoryMovements", "solicitudes"];
    const almacenAnterior = Object.fromEntries(
        claves.map(clave => [clave, localStorage.getItem(clave)])
    );
    const stockAnterior = productos.map(producto => producto.stock);
    const solicitudAnterior = {
        estado:solicitudLocal.estado,
        completada:solicitudLocal.completada
    };
    try{
        const movimientos = movimientosPedido(
            solicitudLocal,
            validacion.descuentos,
            productos
        );
        validacion.descuentos.forEach(descuento => {
            const producto = productos.find(item =>
                String(item.id) === String(descuento.id)
            );
            producto.stock = Number(producto.stock) - descuento.cantidad;
        });

        const movimientosGuardados = JSON.parse(
            localStorage.getItem("inventoryMovements") || "[]"
        );
        if(!Array.isArray(movimientosGuardados)){
            throw new Error("Los movimientos locales de inventario no son válidos.");
        }
        movimientosGuardados.push(...movimientos);
        localStorage.setItem("productos", JSON.stringify(productos));
        localStorage.setItem("inventoryMovements", JSON.stringify(movimientosGuardados));

        solicitudLocal.completada = true;
        solicitudLocal.estado = "Completada";
        if(Array.isArray(solicitudes) &&
            !solicitudes.some(item => String(item.id) === String(solicitudLocal.id))
        ){
            solicitudes.push(solicitudLocal);
        }
        localStorage.setItem("solicitudes", JSON.stringify(solicitudes));
    }catch(error){
        productos.forEach((producto, index) => {
            producto.stock = stockAnterior[index];
        });
        solicitudLocal.estado = solicitudAnterior.estado;
        solicitudLocal.completada = solicitudAnterior.completada;
        claves.forEach(clave => {
            if(almacenAnterior[clave] === null){
                localStorage.removeItem(clave);
            }else{
                localStorage.setItem(clave, almacenAnterior[clave]);
            }
        });
        throw error;
    }

    return {ok:true, yaAplicada:false, faltantes:[]};
}

async function compraCompleta(index){
    const solicitud = solicitudes[index];

    if(!solicitud){
        return;
    }

    let resultado;
    try{
        resultado = await completarSolicitudConInventario(solicitud);
    }catch(error){
        alert(`No se pudo completar la solicitud: ${error.message || "error desconocido."}`);
        return;
    }

    if(!resultado.ok){
        const mensajes = resultado.faltantes.map(item =>
            item.motivo === "missing"
                ? `${item.nombre || `Producto ${item.id}`} no existe en el catálogo`
                : `${item.nombre || `Producto ${item.id}`} (disponible: ${item.disponible}, requerido: ${item.requerido})`
        );
        const etiqueta = resultado.faltantes.some(item => item.motivo === "missing")
            ? "No se puede completar: falta un producto del catálogo."
            : "No se puede completar: stock insuficiente.";
        alert(`${etiqueta} ${mensajes.join("; ")}`);
        return;
    }

    mostrarSolicitudesAdmin(filtrosSolicitudesActuales, "pendientes");

}

function cambiarEstadoProducto(
    solicitudIndex,
    productoId,
    nuevoEstado
){

    let producto =
    solicitudes[
        solicitudIndex
    ].productos.find(
        p => p.id === productoId
    );

    if(producto){

        producto.estado =
        nuevoEstado;

    }

    guardarSolicitudes(solicitudes[solicitudIndex]);

}

function obtenerRangoSemanaActual(){
    const inicio = new Date();
    inicio.setHours(0, 0, 0, 0);
    const diaSemana = (inicio.getDay() + 6) % 7;
    inicio.setDate(inicio.getDate() - diaSemana);

    const fin = new Date(inicio);
    fin.setDate(fin.getDate() + 7);

    return {inicio, fin};
}

function mostrarResumenSemanal(){
    const {inicio, fin} = obtenerRangoSemanaActual();
    const resumen = {
        "Comprados":new Map(),
        "No Comprados":new Map(),
        "Pendientes":new Map()
    };

    solicitudes.forEach(solicitud => {
        const fechaSolicitud = obtenerFechaSolicitud(solicitud);

        if(fechaSolicitud < inicio.getTime() || fechaSolicitud >= fin.getTime()){
            return;
        }

        (solicitud.productos || []).forEach(producto => {
            const estadoOriginal = producto.estado ||
                "Pendiente";
            const grupo = estadoOriginal === "No Comprado"
                ? "No Comprados"
                : estadoOriginal === "Pendiente"
                    ? "Pendientes"
                    : "Comprados";
            const unidad = producto.unidad || "";
            const clave = `${producto.nombre}\u0000${unidad}`;
            const existente = resumen[grupo].get(clave);

            if(existente){
                existente.cantidad += Number(producto.cantidad) || 0;
            }else{
                resumen[grupo].set(clave, {
                    nombre:producto.nombre || "Producto sin nombre",
                    unidad,
                    cantidad:Number(producto.cantidad) || 0
                });
            }
        });
    });

    const fechaFinVisible = new Date(fin);
    fechaFinVisible.setDate(fechaFinVisible.getDate() - 1);
    const fechaRango = `${inicio.toLocaleDateString("es")} – ${fechaFinVisible.toLocaleDateString("es")}`;
    const gruposHtml = Object.entries(resumen).map(([estado, productosPorEstado]) => {
        const productosOrdenados = [...productosPorEstado.values()]
            .sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
        const filas = productosOrdenados.length
            ? productosOrdenados.map(producto => `
                <li>
                    <span>${escaparHTML(producto.nombre)}${producto.unidad ? ` (${escaparHTML(producto.unidad)})` : ""}</span>
                    <strong>${producto.cantidad}</strong>
                </li>
            `).join("")
            : `<li class="muted">Sin productos esta semana.</li>`;

        return `
            <article class="producto-card weekly-status">
                <h3>${estado}</h3>
                <ul>${filas}</ul>
            </article>
        `;
    }).join("");

    document.getElementById("listaProductos").innerHTML = `
        <h2>📅 Resumen semanal</h2>
        <p class="muted">Semana del ${escaparHTML(fechaRango)} · Cantidades agrupadas por producto y unidad.</p>
        <div class="cards weekly-summary">${gruposHtml}</div>
    `;
}

function mostrarGraficaProductosMasPedidos(){
    if(usuarioActual?.rol !== "admin"){
        return;
    }

    const cantidadesPorProducto = new Map();

    solicitudes.forEach(solicitud => {
        (solicitud.productos || []).forEach(producto => {
            const nombre = producto.nombre || "Producto sin nombre";
            const unidad = producto.unidad || "";
            const clave = `${nombre}\u0000${unidad}`;
            const cantidad = Number(producto.cantidad);

            if(!Number.isFinite(cantidad) || cantidad <= 0){
                return;
            }

            const existente = cantidadesPorProducto.get(clave);
            if(existente){
                existente.cantidad += cantidad;
            }else{
                cantidadesPorProducto.set(clave, {nombre, unidad, cantidad});
            }
        });
    });

    const masPedidos = [...cantidadesPorProducto.values()]
        .sort((a, b) =>
            b.cantidad - a.cantidad ||
            a.nombre.localeCompare(b.nombre, "es")
        )
        .slice(0, 10);
    const maximo = masPedidos[0]?.cantidad || 0;
    const barras = masPedidos.length
        ? masPedidos.map(producto => {
            const porcentaje = Math.max(2, (producto.cantidad / maximo) * 100);
            const etiqueta = `${producto.nombre}${producto.unidad ? ` (${producto.unidad})` : ""}`;

            return `
                <li class="popular-chart-row">
                    <span class="popular-chart-label">${escaparHTML(etiqueta)}</span>
                    <div class="popular-chart-track" role="img"
                        aria-label="${escaparHTML(etiqueta)}: ${producto.cantidad}">
                        <span class="popular-chart-bar" style="width:${porcentaje}%"></span>
                    </div>
                    <strong>${producto.cantidad}</strong>
                </li>
            `;
        }).join("")
        : `<li class="empty-state">Todavía no hay productos solicitados.</li>`;

    document.getElementById("listaProductos").innerHTML = `
        <h2>📈 Productos más pedidos</h2>
        <p class="muted">Top 10 por cantidad solicitada en todo el historial, sin importar el estado.</p>
        <ol class="popular-chart">${barras}</ol>
    `;
}

function mostrarPanelProductos(){

const categoriaOptions = categorias.map(categoria =>
    `<option value="${escaparHTML(categoria)}">${escaparHTML(categoria)}</option>`
).join("");

const unidadOptions = unidades.map(unidad =>
    `<option value="${escaparHTML(unidad)}">${escaparHTML(unidad)}</option>`
).join("");

const subcategoriaOptions = [...new Set(
    productos.map(producto => producto.subcategoria).filter(Boolean)
)].sort((a, b) => a.localeCompare(b, "es")).map(subcategoria =>
    `<option value="${escaparHTML(subcategoria)}" ${subcategoria === filtrosProductosAdmin.subcategoria ? "selected" : ""}>${escaparHTML(subcategoria)}</option>`
).join("");

const categoriasTabs = [
    `<button type="button" class="admin-category-tab ${filtrosProductosAdmin.categoria ? "" : "active"}"
        aria-pressed="${!filtrosProductosAdmin.categoria}"
        onclick="seleccionarCategoriaProductosAdmin('')">Todos <span>${productos.length}</span></button>`,
    ...categorias.map(categoria => {
        const total = productos.filter(producto => producto.categoria === categoria).length;
        const categoriaArgumento = escaparHTML(JSON.stringify(categoria));
        const categoriaEscapada = escaparHTML(categoria);

        return `<button type="button" class="admin-category-tab ${categoria === filtrosProductosAdmin.categoria ? "active" : ""}"
            aria-pressed="${categoria === filtrosProductosAdmin.categoria}"
            onclick="seleccionarCategoriaProductosAdmin(${categoriaArgumento})">
            ${categoriaEscapada} <span>${total}</span>
        </button>`;
    })
].join("");

let html = `

<div class="admin-section-heading">
    <div>
        <p class="admin-eyebrow">CATÁLOGO</p>
        <h2>Productos</h2>
        <p class="muted">Administra nombres, categorías, unidades y precios.</p>
    </div>

    <div class="admin-section-actions">
        <button type="button" class="button-secondary" onclick="mostrarConfiguracion()">⚙ Configuración</button>
        <button type="button" onclick="document.getElementById('formularioNuevoProducto').open=true; document.getElementById('formularioNuevoProducto').scrollIntoView({behavior:'smooth', block:'center'});">
            ＋ Agregar producto
        </button>
    </div>
</div>

<details id="formularioNuevoProducto" class="admin-create-product">
    <summary>＋ Agregar un producto al catálogo</summary>
    <div class="admin-create-product-fields">
        <label>Nombre
            <input id="nuevoNombre" placeholder="Ej. Café molido">
        </label>
        <label>Precio
            <input id="nuevoPrecio" type="number" placeholder="Opcional" min="0" step="0.01">
        </label>
        <label>Stock actual
            <input id="nuevoStock" type="number" placeholder="Sin control" min="0" step="1">
        </label>
        <label>Stock mínimo
            <input id="nuevoStockMinimo" type="number" placeholder="0" min="0" step="1" value="0">
        </label>
        <label>Subcategoría
            <input id="nuevaSubcategoria" placeholder="Ej. Bebidas">
        </label>
        <label>Unidad
            <select id="nuevaUnidad"><option value="">Selecciona unidad</option>${unidadOptions}</select>
        </label>
        <label>Categoría
            <select id="nuevaCategoria"><option value="">Selecciona categoría</option>${categoriaOptions}</select>
        </label>
        <button type="button" onclick="crearProducto()">Guardar producto</button>
    </div>
</details>

<section class="admin-product-browser" aria-label="Buscar y filtrar productos">
    <label class="admin-product-search">
        <span aria-hidden="true">⌕</span>
        <input id="buscarProducto" placeholder="Buscar por nombre..."
            value="${escaparHTML(filtrosProductosAdmin.texto)}"
            oninput="filtrarProductos()" aria-label="Buscar productos por nombre">
    </label>

    <div class="admin-category-tabs" role="group" aria-label="Filtrar por categoría">
        ${categoriasTabs}
    </div>

    <label class="admin-subcategory-filter">
        Subcategoría
        <select id="filtroSubcategoria" onchange="filtrarProductos()">
            <option value="" ${filtrosProductosAdmin.subcategoria ? "" : "selected"}>Todas</option>
            ${subcategoriaOptions}
        </select>
    </label>
</section>

<div id="contenedorProductos">

</div>

`;

document.getElementById(
"listaProductos"
).innerHTML = html;

renderProductos();

}

function seleccionarCategoriaProductosAdmin(categoria){
    filtrosProductosAdmin.categoria = categoria;
    filtrosProductosAdmin.subcategoria = "";
    paginaProductosAdmin = 1;
    mostrarPanelProductos();
}

function mostrarConfiguracion(){

const categoriasHtml = categorias.length
    ? categorias.map(categoria => `<span class="config-value-chip">${escaparHTML(categoria)}</span>`).join("")
    : `<p class="empty-state">Todavía no hay categorías.</p>`;
const unidadesHtml = unidades.length
    ? unidades.map(unidad => `<span class="config-value-chip">${escaparHTML(unidad)}</span>`).join("")
    : `<p class="empty-state">Todavía no hay unidades.</p>`;

const html = `
    <div class="admin-section-heading">
        <div>
            <p class="admin-eyebrow">CATÁLOGO</p>
            <h2>Configuración</h2>
            <p class="muted">Organiza las categorías y unidades que usa el catálogo.</p>
        </div>
        <button type="button" class="button-secondary" onclick="mostrarPanelProductos()">← Volver a productos</button>
    </div>

    <div class="config-grid">
        <section class="producto-card config-card">
            <div class="config-card-heading">
                <div>
                    <span class="config-icon" aria-hidden="true">▦</span>
                    <h3>Categorías</h3>
                </div>
                <span class="config-count">${categorias.length}</span>
            </div>
            <p class="muted">Agrupa los productos para encontrarlos más rápido.</p>
            <div class="config-add-row">
                <input id="nuevaCategoriaNombre" placeholder="Ej. Bebidas"
                    aria-label="Nombre de la nueva categoría">
                <button type="button" onclick="crearCategoria()">Agregar</button>
            </div>
            <div class="config-values">${categoriasHtml}</div>
        </section>

        <section class="producto-card config-card">
            <div class="config-card-heading">
                <div>
                    <span class="config-icon" aria-hidden="true">⚖</span>
                    <h3>Unidades</h3>
                </div>
                <span class="config-count">${unidades.length}</span>
            </div>
            <p class="muted">Define cómo se mide o entrega cada producto.</p>
            <div class="config-add-row">
                <input id="nuevaUnidadNombre" placeholder="Ej. Paquete"
                    aria-label="Nombre de la nueva unidad">
                <button type="button" onclick="crearUnidad()">Agregar</button>
            </div>
            <div class="config-values">${unidadesHtml}</div>
        </section>
    </div>
`;

document.getElementById(
"listaProductos"
).innerHTML = html;

}

async function crearCategoria(){

const nombre =
document.getElementById(
"nuevaCategoriaNombre"
).value.trim();

if(!nombre)return;

if(categorias.includes(nombre)){
    alert("Esa categoría ya existe.");
    return;
}

categorias.push(nombre);

if(!await guardarCategorias()){
    categorias.pop();
    localStorage.setItem("categorias", JSON.stringify(categorias));
    mostrarConfiguracion();
    return;
}

mostrarConfiguracion();

}

async function crearUnidad(){

const nombre =
document.getElementById(
"nuevaUnidadNombre"
).value.trim();

if(!nombre)return;

if(unidades.some(unidad => unidad.toLocaleLowerCase() === nombre.toLocaleLowerCase())){
    alert("Esa unidad ya existe.");
    return;
}

unidades.push(nombre);

if(!await guardarUnidades()){
    unidades.pop();
    localStorage.setItem("unidades", JSON.stringify(unidades));
    mostrarConfiguracion();
    return;
}

mostrarConfiguracion();

}
function mostrarUsuarios(){

const categoriasOptions = categorias.map(categoria =>
    `<option value="${escaparHTML(categoria)}">${escaparHTML(categoria)}</option>`
).join("");

let html = `<h2>👥 Gestión de Usuarios</h2>`;

if(firebaseEstaConfigurado()){
    html += `
        <p class="muted">
            Crea las cuentas en Firebase Authentication y luego agrega su perfil en
            <code>users/{UID}</code> en Firestore. Cemaz nunca almacena contraseñas en Firestore.
        </p>
    `;
}else{
    html += `
        <div class="producto-card">
            <h3>➕ Crear usuario local de prueba</h3>
            <input id="nuevoUsuario" placeholder="Usuario">
            <input id="nuevoPassword" type="password" placeholder="Contraseña local">
            <select id="categoriaUsuario">${categoriasOptions}</select>
            <button onclick="crearUsuario()">Crear usuario local</button>
        </div>
    `;
}

usuarios.forEach((usuario,index)=>{

html += `

<div class="producto-card">

<h3>${escaparHTML(usuario.usuario)}</h3>
${usuario.email ? `<p>${escaparHTML(usuario.email)}</p>` : ""}
<p><strong>Rol:</strong> ${escaparHTML(usuario.rol)}</p>
<p><strong>Categoría:</strong> ${escaparHTML(usuario.categoria || "Administrador")}</p>
<p><strong>Estado:</strong> ${usuario.activo ? "✅ Activo" : "❌ Desactivado"}</p>
<p><strong>Solicitudes:</strong> ${Number(usuario.solicitudes) || 0}</p>
<p><strong>Creado:</strong> ${escaparHTML(usuario.fechaCreacion || "Desconocido")}</p>
${usuario.ultimoAcceso ? `<p><strong>Último acceso:</strong> ${escaparHTML(usuario.ultimoAcceso)}</p>` : ""}

`;

if((usuarioActual.uid && usuario.uid !== usuarioActual.uid) ||
   (!usuarioActual.uid && usuario.usuario !== "admin")){

html += `

<button
onclick="editarUsuario(${index})">

✏ Editar

</button>

<button
onclick="toggleUsuario(${index})">

${usuario.activo ? "⛔ Desactivar" : "✅ Activar"}

</button>

${firebaseEstaConfigurado() ? "" : `<button
onclick="eliminarUsuario(${index})">

🗑 Eliminar

</button>`}

`;

}


html += `

</div>

`;

});

document.getElementById(
"listaProductos"
).innerHTML = html;

}

function eliminarUsuario(index){

if(firebaseEstaConfigurado()){
    alert("Para eliminar una cuenta definitivamente, elimínala en Firebase Authentication y borra su perfil de Firestore. Puedes desactivarla aquí mientras tanto.");
    return;
}

if(
usuarios[index].usuario ===
"admin"
){

return;

}

usuarios.splice(index,1);

guardarUsuarios();

mostrarUsuarios();

}
function crearUsuario(){

    if(firebaseEstaConfigurado()){
        alert("Crea primero la cuenta en Firebase Authentication. Después crea el documento users/{UID} en Firestore con rol, categoría y activo. Consulta FIREBASE_SETUP.md.");
        return;
    }

    const usuario =
    document.getElementById(
        "nuevoUsuario"
    ).value.trim();

    const password =
    document.getElementById(
        "nuevoPassword"
    ).value.trim();

    const categoria =
    document.getElementById(
        "categoriaUsuario"
    ).value;

    if(!usuario || !password){

        alert(
            "Complete todos los campos"
        );

        return;
    }

    const existe =
    usuarios.find(
        u => u.usuario === usuario
    );

    if(existe){

        alert(
            "El usuario ya existe"
        );

        return;
    }

    usuarios.push({

        usuario:usuario,

        password:password,

        rol:"usuario",

        categoria:categoria,

        activo:true,

        fechaCreacion:
        new Date().toLocaleDateString(),

        ultimoAcceso:"Nunca",

        solicitudes:0

    });

    guardarUsuarios();

    alert(
"✅ Usuario creado correctamente"
);

mostrarUsuarios();

}
function toggleUsuario(index){

if(
usuarios[index].usuario ===
"admin"
){

return;

}

usuarios[index].activo =
!usuarios[index].activo;

guardarUsuarios();

mostrarUsuarios();

}
function editarUsuario(index){

const categoriasUsuarioOptions = categorias.map(cat =>
    `<option value="${escaparHTML(cat)}" ${usuarios[index].categoria === cat ? "selected" : ""}>${escaparHTML(cat)}</option>`
).join("");

document.getElementById(
"listaProductos"
).innerHTML = `

<div class="producto-card">

<h2>
✏ Editar Usuario
</h2>

<input
id="editarUsuarioNombre"
value="${escaparHTML(usuarios[index].usuario)}">

<select
id="editarCategoria">

${categoriasUsuarioOptions}

</select>

<button
onclick="guardarUsuario(${index})">

💾 Guardar

</button>

<button
onclick="mostrarUsuarios()">

❌ Cancelar

</button>

</div>

`;

}

function guardarUsuario(index){

usuarios[index].usuario =
document.getElementById("editarUsuarioNombre").value.trim();

usuarios[index].categoria =
document.getElementById("editarCategoria").value;

guardarUsuarios();

alert(
"✅ Usuario actualizado"
);

mostrarUsuarios();

}
function renderProductos(){
    filtrarProductos(false);
}

function filtrarProductos(reiniciarPagina = true){

    const campoBusqueda = document.getElementById("buscarProducto");
    const filtroSubcategoria = document.getElementById("filtroSubcategoria");

    if(campoBusqueda){
        filtrosProductosAdmin.texto = campoBusqueda.value.trim().toLocaleLowerCase();
    }

    if(filtroSubcategoria){
        filtrosProductosAdmin.subcategoria = filtroSubcategoria.value;
    }

    if(reiniciarPagina){
        paginaProductosAdmin = 1;
    }

    const filtrados = productos.filter(producto =>
        producto.nombre.toLocaleLowerCase().includes(filtrosProductosAdmin.texto) &&
        (!filtrosProductosAdmin.categoria || producto.categoria === filtrosProductosAdmin.categoria) &&
        (!filtrosProductosAdmin.subcategoria || producto.subcategoria === filtrosProductosAdmin.subcategoria)
    ).sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));

    renderListadoProductos(filtrados);
}

function cambiarPaginaProductosAdmin(cambio){
    paginaProductosAdmin += cambio;
    filtrarProductos(false);
}

function renderListadoProductos(lista){
    const contenedor = document.getElementById("contenedorProductos");

    if(!contenedor){
        return;
    }

    const totalPaginas = Math.max(1, Math.ceil(lista.length / productosPorPaginaAdmin));
    paginaProductosAdmin = Math.min(Math.max(paginaProductosAdmin, 1), totalPaginas);
    const inicio = (paginaProductosAdmin - 1) * productosPorPaginaAdmin;
    const productosPagina = lista.slice(inicio, inicio + productosPorPaginaAdmin);
    const resumen = `
        <p class="muted product-list-summary">
            ${lista.length === 0
                ? "No se encontraron productos."
                : `Mostrando ${inicio + 1}–${Math.min(inicio + productosPagina.length, lista.length)} de ${lista.length} productos`}
        </p>
    `;
    const paginacion = lista.length > productosPorPaginaAdmin ? `
        <nav class="admin-product-pagination" aria-label="Páginas de productos">
            <button type="button" onclick="cambiarPaginaProductosAdmin(-1)"
                ${paginaProductosAdmin === 1 ? "disabled" : ""}>← Anterior</button>
            <span>Página ${paginaProductosAdmin} de ${totalPaginas}</span>
            <button type="button" onclick="cambiarPaginaProductosAdmin(1)"
                ${paginaProductosAdmin === totalPaginas ? "disabled" : ""}>Siguiente →</button>
        </nav>
    ` : "";

    if(lista.length === 0){
        contenedor.innerHTML = resumen;
        return;
    }

    if(productosAdminCompactos){
        contenedor.className = "admin-product-table";
        const encabezado = `
            <div class="admin-product-table-header" role="row">
                <span>Producto</span>
                <span>Categoría</span>
                <span>Unidad</span>
                <span>Precio</span>
                <span>Acciones</span>
            </div>
        `;
        contenedor.innerHTML = resumen + paginacion + encabezado + productosPagina.map(producto => `
            <article class="admin-product-row" id="producto-admin-${escaparHTML(producto.id)}" role="row">
                <div class="admin-product-info" role="cell">
                    <strong>${escaparHTML(producto.nombre)}</strong>
                    <span>${escaparHTML(producto.subcategoria || "Sin subcategoría")}</span>
                </div>
                <div class="admin-product-cell" role="cell">
                    <span class="admin-product-column-label">Categoría</span>
                    <span>${escaparHTML(producto.categoria || "Sin categoría")}</span>
                </div>
                <div class="admin-product-cell" role="cell">
                    <span class="admin-product-column-label">Unidad</span>
                    <span>${escaparHTML(producto.unidad || "Sin unidad")}</span>
                </div>
                <div class="admin-product-cell" role="cell">
                    <span class="admin-product-column-label">Precio</span>
                    <strong class="admin-product-price">${producto.precio !== null && producto.precio !== "" && Number.isFinite(Number(producto.precio))
                        ? `Q${Number(producto.precio).toFixed(2)}`
                        : "Sin precio"}</strong>
                </div>
                <div class="admin-product-actions" role="cell">
                    <button type="button" class="button-secondary" onclick="editarProducto(${producto.id})">✏ Editar</button>
                    <button type="button" class="button-danger" onclick="eliminarProducto(${producto.id})">Eliminar</button>
                </div>
            </article>
        `).join("") + paginacion;
        return;
    }

    contenedor.className = "";
    contenedor.innerHTML = resumen + paginacion + productosPagina.map(producto => `
        <article class="producto-card" id="producto-admin-${escaparHTML(producto.id)}">
            <h3>${escaparHTML(producto.nombre)}</h3>
            <p>${Number.isFinite(Number(producto.precio)) && producto.precio !== null && producto.precio !== ""
                ? `💰 Q${Number(producto.precio).toFixed(2)}`
                : "Precio pendiente"}</p>
            <p>📦 ${escaparHTML(producto.unidad || "-")}</p>
            <p>📂 ${escaparHTML(producto.categoria || "-")}</p>
            <p>📁 ${escaparHTML(producto.subcategoria || "-")}</p>
            <button type="button" onclick="editarProducto(${producto.id})">✏ Editar</button>
            <button type="button" class="button-danger" onclick="eliminarProducto(${producto.id})">Eliminar</button>
        </article>
    `).join("") + paginacion;
}

function alternarVistaProductosAdmin(){
    productosAdminCompactos = !productosAdminCompactos;
    localStorage.setItem("productosAdminCompactos", String(productosAdminCompactos));

    const boton = document.getElementById("toggleVistaProductosAdmin");
    if(boton){
        boton.textContent = productosAdminCompactos
            ? "▦ Vista completa"
            : "☰ Vista compacta";
        boton.setAttribute("aria-pressed", String(productosAdminCompactos));
    }

    filtrarProductos(false);
}

async function crearProducto(){
    const nombre = document.getElementById("nuevoNombre").value.trim();
    const precioTexto = document.getElementById("nuevoPrecio").value.trim();
    const precio = precioTexto === "" ? null : Number(precioTexto);
    const stockTexto = document.getElementById("nuevoStock").value.trim();
    const stockMinimoTexto = document.getElementById("nuevoStockMinimo").value.trim();
    const stockValidado = stockTexto === ""
        ? {valida:true, cantidad:null}
        : validarCantidadInventario(stockTexto);
    const stockMinimoValidado = validarCantidadInventario(
        stockMinimoTexto === "" ? 0 : stockMinimoTexto
    );
    const unidad = document.getElementById("nuevaUnidad").value;
    const categoria = document.getElementById("nuevaCategoria").value;
    const subcategoria = document.getElementById("nuevaSubcategoria").value.trim();

    if(!nombre || (precio !== null && (!Number.isFinite(precio) || precio < 0)) ||
        !unidad || !categoria || !stockValidado.valida || !stockMinimoValidado.valida ||
        (stockValidado.cantidad !== null && !Number.isSafeInteger(stockValidado.cantidad)) ||
        !Number.isSafeInteger(stockMinimoValidado.cantidad)
    ){
        alert("Ingresa nombre, una categoría y una unidad. El precio es opcional; stock y mínimo deben ser enteros no negativos.");
        return;
    }

    const nuevoProducto = {
        id:Date.now() + Math.random(),
        nombre,
        precio,
        categoria,
        subcategoria,
        unidad,
        stock:stockValidado.cantidad,
        stockMinimo:stockMinimoValidado.cantidad
    };
    productos.push(nuevoProducto);

    if(!await guardarProductos()){
        productos = productos.filter(producto => producto.id !== nuevoProducto.id);
        localStorage.setItem("productos", JSON.stringify(productos));
        mostrarPanelProductos();
        return;
    }
    mostrarPanelProductos();
}

function editarProducto(id){
    const producto = productos.find(item => item.id === id);
    const fila = document.getElementById(`producto-admin-${id}`);

    if(!producto || !fila){
        return;
    }

    const categoriaOptions = categorias.map(categoria =>
        `<option value="${escaparHTML(categoria)}" ${producto.categoria === categoria ? "selected" : ""}>${escaparHTML(categoria)}</option>`
    ).join("");

    const unidadOptions = unidades.map(unidad =>
        `<option value="${escaparHTML(unidad)}" ${producto.unidad === unidad ? "selected" : ""}>${escaparHTML(unidad)}</option>`
    ).join("");

    fila.classList.add("admin-product-editing");
    fila.innerHTML = `
        <form class="admin-product-editor" onsubmit="guardarEdicionProducto(event, ${id})">
            <div class="admin-editor-heading">
                <div>
                    <p class="admin-eyebrow">EDITANDO PRODUCTO</p>
                    <h3>${escaparHTML(producto.nombre)}</h3>
                </div>
                <button type="button" class="button-secondary" onclick="filtrarProductos(false)">Cancelar</button>
            </div>
            <div class="admin-editor-fields">
                <label>Nombre<input id="editarProductoNombre" value="${escaparHTML(producto.nombre)}" required></label>
                <label>Precio<input id="editarProductoPrecio" type="number" min="0" step="0.01"
                    value="${producto.precio ?? ""}" placeholder="Sin precio"></label>
                <label>Categoría<select id="editarProductoCategoria" required>${categoriaOptions}</select></label>
                <label>Subcategoría<input id="editarProductoSubcategoria"
                    value="${escaparHTML(producto.subcategoria || "")}"></label>
                <label>Unidad<select id="editarProductoUnidad" required>${unidadOptions}</select></label>
                <label>Stock actual<input id="editarProductoStock" type="number" min="0" step="1"
                    value="${producto.stock ?? ""}" placeholder="Sin control"></label>
                <label>Stock mínimo<input id="editarProductoStockMinimo" type="number" min="0" step="1"
                    value="${producto.stockMinimo ?? 0}"></label>
                <button type="submit">Guardar cambios</button>
            </div>
        </form>
    `;
}

async function guardarEdicionProducto(event, id){
    event.preventDefault();
    const producto = productos.find(item => item.id === id);

    if(!producto){
        return;
    }

    const nombre = document.getElementById("editarProductoNombre").value.trim();
    const precioTexto = document.getElementById("editarProductoPrecio").value.trim();
    const precio = precioTexto === "" ? null : Number(precioTexto);
    const stockTexto = document.getElementById("editarProductoStock").value.trim();
    const stockMinimoTexto = document.getElementById("editarProductoStockMinimo").value.trim();
    const stockValidado = stockTexto === ""
        ? {valida:true, cantidad:null}
        : validarCantidadInventario(stockTexto);
    const stockMinimoValidado = validarCantidadInventario(
        stockMinimoTexto === "" ? 0 : stockMinimoTexto
    );

    if(!nombre || (precio !== null && (!Number.isFinite(precio) || precio < 0)) ||
        !stockValidado.valida || !stockMinimoValidado.valida
        || (stockValidado.cantidad !== null && !Number.isSafeInteger(stockValidado.cantidad))
        || !Number.isSafeInteger(stockMinimoValidado.cantidad)
    ){
        alert("Ingresa un nombre, un precio válido o vacío y stocks enteros no negativos.");
        return;
    }

    const copiaAnterior = {...producto};
    producto.nombre = nombre;
    producto.precio = precio;
    producto.stock = stockValidado.cantidad;
    producto.stockMinimo = stockMinimoValidado.cantidad;
    producto.categoria = document.getElementById("editarProductoCategoria").value;
    producto.subcategoria = document.getElementById("editarProductoSubcategoria").value.trim();
    producto.unidad = document.getElementById("editarProductoUnidad").value;

    if(!await guardarProductos()){
        Object.assign(producto, copiaAnterior);
        localStorage.setItem("productos", JSON.stringify(productos));
        filtrarProductos(false);
        editarProducto(id);
        return;
    }
    filtrarProductos(false);
}

async function eliminarProducto(id){
    const indice = productos.findIndex(producto => producto.id === id);

    if(indice === -1){
        return;
    }

    if(!confirm(`¿Eliminar "${productos[indice].nombre}"?`)){
        return;
    }

    const [productoEliminado] = productos.splice(indice, 1);
    if(!await guardarProductos([id])){
        productos.splice(indice, 0, productoEliminado);
        localStorage.setItem("productos", JSON.stringify(productos));
        mostrarPanelProductos();
        return;
    }
    mostrarPanelProductos();
}