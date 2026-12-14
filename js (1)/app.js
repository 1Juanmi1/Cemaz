const temaGuardado = localStorage.getItem("temaCemaz");
document.documentElement.dataset.theme = temaGuardado === "oscuro" ? "oscuro" : "claro";

function alternarTema(){
    const tema = document.documentElement.dataset.theme === "oscuro" ? "claro" : "oscuro";
    document.documentElement.dataset.theme = tema;
    localStorage.setItem("temaCemaz", tema);

    document.querySelectorAll("[data-theme-toggle]").forEach(boton => {
        boton.textContent = tema === "oscuro" ? "☀ Modo claro" : "🌙 Modo oscuro";
        boton.setAttribute("aria-label", tema === "oscuro" ? "Cambiar a modo claro" : "Cambiar a modo oscuro");
    });
}

function botonTemaHTML(){
    const temaOscuro = document.documentElement.dataset.theme === "oscuro";
    return `<button type="button" data-theme-toggle onclick="alternarTema()"
        aria-label="${temaOscuro ? "Cambiar a modo claro" : "Cambiar a modo oscuro"}">
        ${temaOscuro ? "☀ Modo claro" : "🌙 Modo oscuro"}
    </button>`;
}

function mostrarLogin() {

    document.getElementById("app").innerHTML = `

    <div class="login-container">

        <h1>☕ Cemaz</h1>

        <input
            type="text"
            id="usuario"
            placeholder="${firebaseEstaConfigurado() ? "Usuario o correo electrónico" : "Usuario (modo local)"}"
            autocomplete="username">

        <input
            type="password"
            id="password"
            placeholder="Contraseña"
            autocomplete="current-password">

        <button onclick="login()">

            Ingresar

        </button>

        ${firebaseEstaConfigurado()
            ? ""
            : `<p class="muted" role="status">Modo local: las cuentas y solicitudes no se sincronizan entre dispositivos.</p>`}

    </div>

    `;

}

function mostrarSistema() {

    let html = `

    <div class="contenedor">

    `;

    if(usuarioActual.rol === "admin"){

        html += `

        <div class="sidebar">

            <h2>
                ☕ CEMAZ
            </h2>

            <button onclick="mostrarDashboard()">
                📊 Dashboard
            </button>

            <button onclick="mostrarSolicitudesAdmin()">
                📋 Solicitudes
            </button>

            <button onclick="mostrarPorComprar()">
                🧾 Por comprar
            </button>

            <button onclick="mostrarPedidoAdmin()">
                🛒 Realizar pedido
            </button>

            <button onclick="mostrarResumenSemanal()">
                📅 Resumen semanal
            </button>

            <button onclick="mostrarGraficaProductosMasPedidos()">
                📈 Productos más pedidos
            </button>

            <button onclick="mostrarPanelProductos()">
                📦 Productos
            </button>

            <button onclick="mostrarInventario()">
                📦 Inventario
            </button>

            <button onclick="mostrarUsuarios()">
                👥 Usuarios
            </button>

            <button onclick="mostrarConfiguracion()">
                ⚙ Configuración
            </button>

            <button onclick="cerrarSesion()">
                🚪 Cerrar Sesión
            </button>

        </div>

        <div class="main">

            <div class="topbar">

                <h2>
                    Bienvenido ${escaparHTML(usuarioActual.usuario)}
                </h2>

                ${botonTemaHTML()}

            </div>

            <div id="listaProductos">

            </div>

        </div>

        `;

    } else {

        html += `

        <div class="main main-user">

            <div class="topbar">

                <h2>
                    ${escaparHTML(usuarioActual.usuario)}
                </h2>

                <button onclick="cerrarSesion()">

                    🚪 Salir

                </button>

                ${botonTemaHTML()}

            </div>

            <h2>

                Categoría:

                ${escaparHTML(usuarioActual.categoria)}

            </h2>

            <div class="layout">

                <div id="listaProductos">

                </div>

                <div class="panelCarrito">

                    <h2>
                        🛒 Mi Solicitud
                    </h2>

                    <div id="carrito">

                    </div>

                </div>

            </div>

        </div>

        `;

    }

    html += `

    </div>

    `;

    document.getElementById(
        "app"
    ).innerHTML = html;

    if(usuarioActual.rol === "admin"){

        mostrarDashboard();

    }else{

        gruposCatalogoAbiertos.clear();
        catalogoUsuarioInicializado = false;
        mostrarProductos();

        actualizarCarrito();

    }

}

function mostrarDashboard(){

    const totalUsuarios =
    usuarios.length;

    const totalProductos =
    productos.length;

    const totalSolicitudes = solicitudes.length;

    const totalCategorias =
    categorias.length;

    document.getElementById(
        "listaProductos"
    ).innerHTML = `

    <h2>
    📊 Dashboard
    </h2>

    <div class="cards">

        <div class="producto-card">

            <h3>
                👥 Usuarios
            </h3>

            <h1>
                ${totalUsuarios}
            </h1>

        </div>

        <div class="producto-card">

            <h3>
                📦 Productos
            </h3>

            <h1>
                ${totalProductos}
            </h1>

        </div>

        <div class="producto-card">

            <h3>
                📋 Solicitudes
            </h3>

            <h1>
                ${totalSolicitudes}
            </h1>

        </div>

        <div class="producto-card">

            <h3>
                ⚙ Categorías
            </h3>

            <h1>
                ${totalCategorias}
            </h1>

        </div>

    </div>

    `;

}

function mostrarProductos() {
    contenedorCatalogoActual = "listaProductos";
    renderCatalogoUsuario();
}

function actualizarCantidadesCatalogo(){
    document.querySelectorAll(".cantidad input[data-product-id]").forEach(input => {
        input.value = String(obtenerCantidad(input.dataset.productId));
    });
}

function renderProductosUsuario(){
    contenedorCatalogoActual = "listaProductos";
    renderCatalogoUsuario();
}
function filtrarProductosUsuario(){
    renderCatalogoUsuario(true);
}

const gruposCatalogoAbiertos = new Set();
let catalogoUsuarioInicializado = false;
let contenedorCatalogoActual = "listaProductos";

function actualizarEstadoGrupoCatalogo(grupo){
    if(grupo.open){
        gruposCatalogoAbiertos.add(grupo.dataset.catalogGroup);
    }else{
        gruposCatalogoAbiertos.delete(grupo.dataset.catalogGroup);
    }
}

function escaparHTML(valor){
    return String(valor ?? "").replace(/[&<>"']/g, caracter => ({
        "&":"&amp;",
        "<":"&lt;",
        ">":"&gt;",
        '"':"&quot;",
        "'":"&#39;"
    })[caracter]);
}

function renderCatalogoUsuario(restaurarFoco = false){

    const contenedor = document.getElementById(contenedorCatalogoActual);

    if(!contenedor || !usuarioActual){
        return;
    }

    const posicionScroll = window.scrollY;
    const texto = (
        document.getElementById("buscarUsuario")?.value || ""
    ).trim().toLocaleLowerCase();

    const adminActivo = usuarioActual.rol === "admin" && usuarioActual.activo === true;
    const productosVisibles = productos.filter(producto =>
        (adminActivo || producto.categoria === usuarioActual.categoria) &&
        producto.nombre.toLocaleLowerCase().includes(texto)
    );
    const productosBajos = adminActivo
        ? new Set(productosConStockBajo(productos).map(producto => String(producto.id)))
        : new Set();

    const grupos = productosVisibles.reduce((resultado, producto) => {
        const subcategoria = producto.subcategoria || "Otros";
        (resultado[subcategoria] ||= []).push(producto);
        return resultado;
    }, Object.create(null));

    let html = `
        <h2>🛒 Catálogo</h2>
        <input
            id="buscarUsuario"
            placeholder="🔍 Buscar producto..."
        value="${escaparHTML(texto)}"
            oninput="filtrarProductosUsuario()"
            aria-label="Buscar productos">
    `;

    const nombresGrupos = Object.keys(grupos).sort((a, b) =>
        a.localeCompare(b, "es")
    );

    if(!catalogoUsuarioInicializado){
        if(nombresGrupos.length > 0){
            gruposCatalogoAbiertos.add(nombresGrupos[0]);
        }
        catalogoUsuarioInicializado = true;
    }

    if(nombresGrupos.length === 0){
        html += `<p class="empty-state">No hay productos disponibles para tu categoría.</p>`;
    }

    nombresGrupos.forEach(subcategoria => {
        const abierto = gruposCatalogoAbiertos.has(subcategoria);
        html += `
            <details class="catalog-group" data-catalog-group="${escaparHTML(subcategoria)}"
                ontoggle="actualizarEstadoGrupoCatalogo(this)" ${abierto ? "open" : ""}>
                <summary>${escaparHTML(subcategoria)} <span>${grupos[subcategoria].length}</span></summary>
                <div class="cards">
        `;

        grupos[subcategoria].forEach(producto => {
            const stockControlado = adminActivo && validarCantidadInventario(producto.stock).valida;
            const stockBajo = productosBajos.has(String(producto.id));
            html += `
                <article class="producto-card">
                    <h3>${escaparHTML(producto.nombre)}</h3>
                    <p>📦 ${escaparHTML(producto.unidad || "-")}</p>
                    ${adminActivo ? `
                        <p class="inventory-status">${stockControlado ? `Stock: ${Number(producto.stock)}` : "Sin control"}</p>
                        ${stockBajo ? `<p class="inventory-status inventory-status-low" role="status">Stock bajo</p>` : ""}
                    ` : ""}
                    <div class="cantidad">
                        <button aria-label="Quitar ${escaparHTML(producto.nombre)}"
                            onclick="quitarProducto(${producto.id})">−</button>
                        <input type="number" min="0" step="1"
                            aria-label="Cantidad de ${escaparHTML(producto.nombre)}"
                            data-product-id="${escaparHTML(producto.id)}"
                            value="${obtenerCantidad(producto.id)}"
                            onchange="establecerCantidadProducto(${producto.id}, this.value)">
                        <button aria-label="Agregar ${escaparHTML(producto.nombre)}"
                            onclick="agregarProducto(${producto.id})">+</button>
                    </div>
                </article>
            `;
        });

        html += `</div></details>`;
    });

    contenedor.innerHTML = html;
    window.scrollTo(0, posicionScroll);

    if(restaurarFoco){
        const campoBusqueda = document.getElementById("buscarUsuario");
        campoBusqueda.focus();
        campoBusqueda.setSelectionRange(texto.length, texto.length);
    }
}

async function cerrarSesion(){
    try{
        await cerrarSesionFirebase();
    }catch(error){
        reportarErrorFirebase("cerrar sesión", error);
    }

    usuarioActual = null;
    solicitudes = [];
    carrito = [];
    mostrarLogin();
}

mostrarLogin();