// Sección "Por comprar": junta los productos de todos los pedidos pendientes.
let gruposPorComprar = [];
let gruposMarcados = [];
let completandoPedidosListos = false;

function agruparProductosSolicitados(){
    const porComprar = new Map();
    const marcados = new Map();

    solicitudes
        .filter(solicitud => !solicitudEstaCompletada(solicitud))
        .forEach(solicitud => {
            (solicitud.productos || []).forEach(producto => {
                const estado = producto.estado || "Pendiente";
                const pendiente = estado === "Pendiente";
                const destino = pendiente ? porComprar : marcados;
                const clave = JSON.stringify([String(producto.id), producto.unidad || "", estado]);

                if(!destino.has(clave)){
                    destino.set(clave, {
                        nombre:producto.nombre || "Producto sin nombre",
                        unidad:producto.unidad || "",
                        estado,
                        cantidad:0,
                        urgente:false,
                        lineas:[]
                    });
                }

                const grupo = destino.get(clave);
                grupo.cantidad += Number(producto.cantidad) || 0;
                grupo.urgente = grupo.urgente || solicitud.urgente === true;
                grupo.lineas.push({
                    solicitudId:String(solicitud.id),
                    productoId:String(producto.id),
                    usuario:solicitud.usuario || "Sin usuario",
                    cantidad:Number(producto.cantidad) || 0,
                    observacion:producto.observacion || ""
                });
            });
        });

    const ordenar = grupos => [...grupos.values()].sort((a, b) =>
        Number(b.urgente) - Number(a.urgente) ||
        a.nombre.localeCompare(b.nombre, "es")
    );

    return {porComprar:ordenar(porComprar), marcados:ordenar(marcados)};
}

function obtenerPedidosListos(){
    return solicitudes.filter(solicitud =>
        !solicitudEstaCompletada(solicitud) &&
        (solicitud.productos || []).length > 0 &&
        solicitud.productos.every(producto => (producto.estado || "Pendiente") !== "Pendiente")
    );
}

function tarjetaPorComprar(grupo, indice, marcado){
    const detalle = grupo.lineas.map(linea => `
        <li>${escaparHTML(linea.usuario)}: ${linea.cantidad}${linea.observacion
            ? ` — <em>${escaparHTML(linea.observacion)}</em>`
            : ""}</li>
    `).join("");

    return `
        <li class="shopping-item ${marcado ? "shopping-item-done" : ""}">
            <div class="shopping-info">
                <strong>${grupo.urgente && !marcado ? "🚨 " : ""}${escaparHTML(grupo.nombre)}</strong>
                <span class="shopping-quantity">x${grupo.cantidad} ${escaparHTML(grupo.unidad)}</span>
                <ul class="shopping-detail">${detalle}</ul>
            </div>
            <div class="shopping-actions">
                ${marcado
                    ? `<span>${escaparHTML(grupo.estado)}</span>
                       <button type="button" onclick="desmarcarProductoSolicitado(${indice})">↩ Deshacer</button>`
                    : `<button type="button" onclick="marcarProductoSolicitado(${indice}, 'Comprado')">✅ Comprado</button>
                       <button type="button" class="shopping-secondary" onclick="marcarProductoSolicitado(${indice}, 'No Comprado')">No comprado</button>`}
            </div>
        </li>
    `;
}

function mostrarPorComprar(){
    if(usuarioActual?.rol !== "admin"){
        return;
    }

    const {porComprar, marcados} = agruparProductosSolicitados();
    gruposPorComprar = porComprar;
    gruposMarcados = marcados;
    const listos = obtenerPedidosListos().length;
    const notas = solicitudes
        .filter(solicitud => !solicitudEstaCompletada(solicitud) && solicitud.observaciones)
        .map(solicitud => `<li><strong>${escaparHTML(solicitud.usuario)}:</strong> ${escaparHTML(solicitud.observaciones)}</li>`)
        .join("");
    const posicionScroll = window.scrollY;

    document.getElementById("listaProductos").innerHTML = `
        <div id="panelPorComprar">
            <h2>🧾 Por comprar</h2>
            <p class="muted">Productos de todos los pedidos pendientes, sumados.</p>

            ${notas ? `<div class="request-observation"><strong>Observaciones / productos faltantes</strong><ul>${notas}</ul></div>` : ""}

            <h3>Pendientes (${porComprar.length})</h3>
            <ul class="shopping-list">
                ${porComprar.map((grupo, indice) => tarjetaPorComprar(grupo, indice, false)).join("")
                    || `<li class="empty-state">No queda nada por comprar.</li>`}
            </ul>

            ${listos ? `
                <button type="button" onclick="completarPedidosListos()" ${completandoPedidosListos ? "disabled" : ""}>
                    ${completandoPedidosListos ? "Completando..." : `📦 Completar pedidos listos (${listos})`}
                </button>` : ""}

            ${marcados.length ? `
                <h3>Ya marcados (${marcados.length})</h3>
                <ul class="shopping-list">
                    ${marcados.map((grupo, indice) => tarjetaPorComprar(grupo, indice, true)).join("")}
                </ul>` : ""}
        </div>
    `;
    window.scrollTo(0, posicionScroll);
}

function cambiarEstadoGrupo(grupo, nuevoEstado){
    if(!grupo){
        return Promise.resolve();
    }

    const modificadas = new Set();
    grupo.lineas.forEach(linea => {
        const solicitud = solicitudes.find(item => String(item.id) === linea.solicitudId);
        if(!solicitud || solicitudEstaCompletada(solicitud)){
            return;
        }

        (solicitud.productos || []).forEach(producto => {
            if(String(producto.id) === linea.productoId &&
                (producto.estado || "Pendiente") === grupo.estado
            ){
                producto.estado = nuevoEstado;
                modificadas.add(solicitud);
            }
        });
    });

    const guardados = [...modificadas].map(solicitud => guardarSolicitudes(solicitud));
    mostrarPorComprar();
    return Promise.all(guardados);
}

function marcarProductoSolicitado(indice, estado){
    return cambiarEstadoGrupo(gruposPorComprar[indice], estado);
}

function desmarcarProductoSolicitado(indice){
    return cambiarEstadoGrupo(gruposMarcados[indice], "Pendiente");
}

async function completarPedidosListos(){
    const listos = obtenerPedidosListos();
    if(completandoPedidosListos || listos.length === 0 ||
        !confirm(`¿Completar ${listos.length} pedido(s)? Lo comprado se descontará del inventario.`)
    ){
        return;
    }

    completandoPedidosListos = true;
    mostrarPorComprar();
    const errores = [];

    for(const solicitud of listos){
        try{
            const resultado = await completarSolicitudConInventario(solicitud);
            if(!resultado.ok){
                const detalle = resultado.faltantes.map(item => item.motivo === "missing"
                    ? `${item.nombre || item.id} no existe en el catálogo`
                    : `${item.nombre || item.id} (stock ${item.disponible}, pedido ${item.requerido})`
                ).join("; ");
                errores.push(`${solicitud.usuario}: ${detalle}`);
            }
        }catch(error){
            errores.push(`${solicitud.usuario}: ${error.message || "error desconocido"}`);
        }
    }

    completandoPedidosListos = false;
    if(document.getElementById("panelPorComprar")){
        mostrarPorComprar();
    }
    if(errores.length){
        alert(`No se pudieron completar algunos pedidos:\n${errores.join("\n")}`);
    }
}
