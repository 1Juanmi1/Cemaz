const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");
const {
    calcularDescuentosPedido,
    productosConStockBajo,
    validarCantidadInventario
} = require("../../js (1)/inventory.js");

const projectRoot = path.resolve(__dirname, "../..");

function createLocalStorage(initial = {}){
    const values = new Map(Object.entries(initial));
    return {
        getItem(key){
            return values.has(key) ? values.get(key) : null;
        },
        setItem(key, value){
            values.set(key, String(value));
        },
        removeItem(key){
            values.delete(key);
        }
    };
}

function loadWorkspace({products = [], requests = [], user} = {}){
    const localStorage = createLocalStorage({
        productos:JSON.stringify(products),
        solicitudes:JSON.stringify(requests)
    });
    const elements = new Map();
    const alerts = [];
    const quantityInputs = products.map(product => ({
        dataset:{productId:String(product.id)},
        value:"0"
    }));
    const document = {
        documentElement:{dataset:{}},
        getElementById(id){
            if(!elements.has(id)){
                const element = {value:"", textContent:"", dataset:{}};
                let html = "";
                Object.defineProperty(element, "innerHTML", {
                    get(){
                        return html;
                    },
                    set(value){
                        html = value;
                        element.innerHTMLWrites = (element.innerHTMLWrites || 0) + 1;
                    }
                });
                elements.set(id, element);
            }
            return elements.get(id);
        },
        querySelectorAll(selector){
            return selector === ".cantidad input[data-product-id]"
                ? quantityInputs
                : [];
        },
        querySelector(){
            return null;
        }
    };
    const context = vm.createContext({
        localStorage,
        document,
        window:{scrollY:0, scrollTo(){}},
        alert:message => alerts.push(message),
        console:{error(){}},
        Math,
        Date,
        JSON,
        Number,
        String,
        Set,
        Map,
        Promise,
        firebaseEstaConfigurado:() => false,
        usuarioActual:user || {
            uid:"admin-1",
            usuario:"Admin",
            rol:"admin",
            activo:true
        },
        categorias:["Cocina", "Limpieza"],
        unidades:["Unidad"],
        usuarios:[],
        guardarProductos:async () => {
            localStorage.setItem("productos", JSON.stringify(context.__products));
            return true;
        },
        guardarSolicitudes:async request => {
            localStorage.setItem("solicitudes", JSON.stringify(context.__requests));
            return true;
        },
        escaparHTML:value => String(value ?? "")
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#39;"),
        validarCantidadInventario,
        calcularDescuentosPedido,
        productosConStockBajo,
        firestoreDb:null,
        firebaseDisponible:false
    });
    context.__products = products;
    context.__requests = requests;
    vm.runInContext("let productos = globalThis.__products; let solicitudes = globalThis.__requests;", context);
    for(const filename of ["js (1)/cart.js", "js (1)/admin.js", "js (1)/app.js"]){
        vm.runInContext(
            fs.readFileSync(path.join(projectRoot, filename), "utf8"),
            context,
            {filename}
        );
    }

    return {context, elements, alerts, localStorage, quantityInputs, products, requests};
}

test("admin navigation opens a combined order view with the full catalog and shared cart", () => {
    const products = [
        {id:"rice", nombre:"Arroz", categoria:"Cocina", subcategoria:"Granos", unidad:"Libra"},
        {id:"soap", nombre:"Jabón", categoria:"Limpieza", subcategoria:"Aseo", unidad:"Unidad"}
    ];
    const state = loadWorkspace({products});
    state.context.mostrarDashboard = () => {};

    state.context.mostrarSistema();
    const sidebar = state.elements.get("app").innerHTML;
    assert.match(sidebar, /onclick="mostrarPedidoAdmin\(\)"/);
    assert.match(sidebar, /Realizar pedido/);

    state.context.mostrarPedidoAdmin();
    const view = state.elements.get("listaProductos").innerHTML;
    assert.match(view, /id="carrito"/);
    const catalog = state.elements.get("catalogoPedidoAdmin").innerHTML;
    assert.match(catalog, /Arroz/);
    assert.match(catalog, /Jabón/);
});

test("admin order catalog shows stock status without exposing it to regular users", () => {
    const products = [
        {id:"low", nombre:"Bajo", categoria:"Cocina", subcategoria:"Granos", stock:2, stockMinimo:3},
        {id:"available", nombre:"Disponible", categoria:"Cocina", subcategoria:"Granos", stock:9, stockMinimo:3},
        {id:"untracked", nombre:"Sin control", categoria:"Cocina", subcategoria:"Granos"}
    ];
    const admin = loadWorkspace({products});

    admin.context.mostrarPedidoAdmin();
    const adminCatalog = admin.elements.get("catalogoPedidoAdmin").innerHTML;
    assert.match(adminCatalog, /Stock: 2/);
    assert.match(adminCatalog, /Stock bajo/);
    assert.match(adminCatalog, /Stock: 9/);
    assert.match(adminCatalog, /Sin control/);

    const user = loadWorkspace({
        products,
        user:{uid:"user-1", usuario:"Cocina", rol:"usuario", categoria:"Cocina", activo:true}
    });
    user.context.mostrarSistema();
    const userCatalog = user.elements.get("listaProductos").innerHTML;
    assert.doesNotMatch(userCatalog, /class="inventory-status|Stock:|Stock bajo/);
});

test("admins can add products from multiple categories but regular users cannot cross categories", () => {
    const products = [
        {id:"rice", nombre:"Arroz", categoria:"Cocina", unidad:"Libra"},
        {id:"soap", nombre:"Jabón", categoria:"Limpieza", unidad:"Unidad"}
    ];
    const admin = loadWorkspace({products});
    admin.context.agregarProducto("rice");
    admin.context.agregarProducto("soap");
    assert.deepEqual(
        JSON.parse(vm.runInContext("JSON.stringify(carrito)", admin.context))
            .map(item => item.id),
        ["rice", "soap"]
    );

    const user = loadWorkspace({
        products,
        user:{uid:"user-1", usuario:"Cocina", rol:"usuario", categoria:"Cocina", activo:true}
    });
    user.context.agregarProducto("soap");
    assert.deepEqual(
        JSON.parse(vm.runInContext("JSON.stringify(carrito)", user.context)),
        []
    );
});

test("changing cart quantities preserves catalog DOM and only updates quantity inputs", () => {
    const products = [
        {id:"rice", nombre:"Arroz", categoria:"Cocina", subcategoria:"Granos", unidad:"Libra"}
    ];
    const {context, elements, quantityInputs} = loadWorkspace({products});
    context.mostrarPedidoAdmin();
    const catalogElement = elements.get("catalogoPedidoAdmin");
    const catalogWrites = catalogElement.innerHTMLWrites;
    const catalogContent = catalogElement.innerHTML;
    const input = quantityInputs[0];

    context.agregarProducto("rice");
    context.establecerCantidadProducto("rice", "3");
    context.quitarProducto("rice");

    assert.equal(elements.get("catalogoPedidoAdmin"), catalogElement);
    assert.equal(catalogElement.innerHTMLWrites, catalogWrites);
    assert.equal(catalogElement.innerHTML, catalogContent);
    assert.equal(quantityInputs[0], input);
    assert.equal(input.value, "2");
});

test("switching from admin order view to regular user restores their category catalog", () => {
    const products = [
        {id:"rice", nombre:"Arroz", categoria:"Cocina", subcategoria:"Granos", unidad:"Libra"},
        {id:"soap", nombre:"Jabón", categoria:"Limpieza", subcategoria:"Aseo", unidad:"Unidad"}
    ];
    const state = loadWorkspace({products});

    state.context.mostrarPedidoAdmin();
    state.context.usuarioActual = {
        uid:"user-1",
        usuario:"Cocina",
        rol:"usuario",
        categoria:"Cocina",
        activo:true
    };
    state.context.mostrarSistema();

    const catalog = state.elements.get("listaProductos").innerHTML;
    assert.match(catalog, /Arroz/);
    assert.doesNotMatch(catalog, /Jabón/);
});

test("admin combined orders preserve admin identity, urgency and observations", async () => {
    const products = [
        {id:"rice", nombre:"Arroz", categoria:"Cocina", unidad:"Libra"},
        {id:"soap", nombre:"Jabón", categoria:"Limpieza", unidad:"Unidad"}
    ];
    const state = loadWorkspace({products});
    state.context.agregarProducto("rice");
    state.context.agregarProducto("soap");
    vm.runInContext('solicitudUrgente = true; observacionesSolicitud = "Para hoy";', state.context);

    await state.context.enviarSolicitud();

    assert.equal(state.requests.length, 1);
    assert.equal(state.requests[0].uid, "admin-1");
    assert.equal(state.requests[0].usuario, "Admin");
    assert.equal(state.requests[0].categoria, "Administración");
    assert.equal(state.requests[0].pedidoAdministrativo, true);
    assert.equal(state.requests[0].urgente, true);
    assert.equal(state.requests[0].observaciones, "Para hoy");
    assert.deepEqual(
        JSON.parse(JSON.stringify(state.requests[0].productos.map(item => item.id))),
        ["rice", "soap"]
    );
});

test("local completion deducts controlled purchased stock, records movements and completes the request", async () => {
    const products = [
        {id:"rice", nombre:"Arroz", stock:10, stockMinimo:2},
        {id:"soap", nombre:"Jabón", stock:5, stockMinimo:1}
    ];
    const requests = [{
        id:"request-1",
        productos:[
            {id:"rice", nombre:"Arroz", cantidad:2, estado:"Comprado"},
            {id:"soap", nombre:"Jabón", cantidad:1, estado:"Comprado Más"}
        ],
        estado:"Pendiente",
        completada:false
    }];
    const state = loadWorkspace({products, requests});

    const result = await state.context.completarSolicitudConInventario(requests[0]);

    assert.deepEqual(JSON.parse(JSON.stringify(result)), {
        ok:true,
        yaAplicada:false,
        faltantes:[]
    });
    assert.equal(products[0].stock, 8);
    assert.equal(products[1].stock, 4);
    assert.equal(requests[0].completada, true);
    assert.equal(requests[0].estado, "Completada");
    const movements = JSON.parse(state.localStorage.getItem("inventoryMovements"));
    assert.deepEqual(movements.map(movement => movement.cantidad), [-2, -1]);
    assert.ok(movements.every(movement =>
        movement.tipo === "pedido" && movement.requestId === "request-1"
    ));
});

test("local completion leaves inventory, movements and request unchanged for insufficient or missing stock", async () => {
    for(const productCatalog of [
        [{id:"rice", nombre:"Arroz", stock:1, stockMinimo:0}],
        []
    ]){
        const products = productCatalog.map(product => ({...product}));
        const requests = [{
            id:"request-2",
            productos:[{id:"rice", nombre:"Arroz", cantidad:2, estado:"Comprado"}],
            estado:"Pendiente",
            completada:false
        }];
        const state = loadWorkspace({products, requests});
        const beforeProducts = JSON.stringify(products);
        const beforeRequest = JSON.stringify(requests[0]);

        const result = await state.context.completarSolicitudConInventario(requests[0]);

        assert.equal(result.ok, false);
        assert.equal(result.yaAplicada, false);
        assert.equal(result.faltantes.length, 1);
        assert.equal(JSON.stringify(products), beforeProducts);
        assert.equal(JSON.stringify(requests[0]), beforeRequest);
        assert.equal(state.localStorage.getItem("inventoryMovements"), null);
    }
});

test("repeating local completion does not duplicate movements or deduct stock twice", async () => {
    const products = [{id:"rice", nombre:"Arroz", stock:5, stockMinimo:1}];
    const requests = [{
        id:"request-3",
        productos:[{id:"rice", nombre:"Arroz", cantidad:2, estado:"Comprado"}],
        estado:"Pendiente",
        completada:false
    }];
    const state = loadWorkspace({products, requests});

    await state.context.completarSolicitudConInventario(requests[0]);
    const repeated = await state.context.completarSolicitudConInventario(requests[0]);

    assert.deepEqual(JSON.parse(JSON.stringify(repeated)), {
        ok:true,
        yaAplicada:true,
        faltantes:[]
    });
    assert.equal(products[0].stock, 3);
    assert.equal(JSON.parse(state.localStorage.getItem("inventoryMovements")).length, 1);
});

test("Firebase completion reads all transaction documents before writes and is idempotent", async () => {
    const requestId = "request-firebase";
    const request = {
        id:requestId,
        productos:[{id:"rice", nombre:"Arroz", cantidad:2, estado:"Comprado"}],
        estado:"Pendiente",
        completada:false
    };
    const documents = {
        requests:new Map([[requestId, {...request}]]),
        products:new Map([["rice", {id:"rice", nombre:"Arroz", stock:5, stockMinimo:1}]]),
        inventoryMovements:new Map()
    };
    const operations = [];
    let movementId = 0;
    const db = {
        collection(name){
            return {
                doc(id){
                    const documentId = id || `movement-${++movementId}`;
                    return {collection:name, id:documentId};
                }
            };
        },
        async runTransaction(callback){
            const transaction = {
                async get(reference){
                    operations.push({type:"read", collection:reference.collection, id:reference.id});
                    const data = documents[reference.collection].get(reference.id);
                    return {
                        exists:Boolean(data),
                        data:() => data && {...data}
                    };
                },
                update(reference, changes){
                    operations.push({type:"update", collection:reference.collection, id:reference.id});
                    documents[reference.collection].set(reference.id, {
                        ...documents[reference.collection].get(reference.id),
                        ...changes
                    });
                },
                set(reference, data){
                    operations.push({type:"set", collection:reference.collection, id:reference.id});
                    documents[reference.collection].set(reference.id, data);
                }
            };
            return callback(transaction);
        }
    };
    const state = loadWorkspace({products:[], requests:[request]});
    state.context.firestoreDb = db;

    const completed = await state.context.completarSolicitudConInventario(request);

    assert.deepEqual(JSON.parse(JSON.stringify(completed)), {
        ok:true,
        yaAplicada:false,
        faltantes:[]
    });
    const firstWrite = operations.findIndex(operation => operation.type !== "read");
    assert.ok(firstWrite > 0);
    assert.ok(operations.slice(0, firstWrite).every(operation => operation.type === "read"));
    assert.deepEqual(
        operations.slice(0, firstWrite).map(operation => `${operation.collection}/${operation.id}`).sort(),
        ["products/rice", `requests/${requestId}`].sort()
    );
    assert.equal(documents.products.get("rice").stock, 3);
    assert.equal(documents.requests.get(requestId).completada, true);
    const movement = [...documents.inventoryMovements.values()][0];
    assert.equal(
        [...documents.inventoryMovements.keys()][0],
        movement.id,
        "the movement identifier must match its Firestore document id"
    );
    assert.equal(movement.tipo, "pedido");
    assert.equal(movement.cantidad, -2);
    assert.equal(movement.requestId, requestId);

    const repeated = await state.context.completarSolicitudConInventario(request);
    assert.deepEqual(JSON.parse(JSON.stringify(repeated)), {
        ok:true,
        yaAplicada:true,
        faltantes:[]
    });
    assert.equal(documents.inventoryMovements.size, 1);
    assert.equal(documents.products.get("rice").stock, 3);
});

test("Firebase completion refreshes a stale local stock cache from transaction results", async () => {
    const requestId = "request-stale-cache";
    const request = {
        id:requestId,
        productos:[{id:"rice", nombre:"Arroz", cantidad:2, estado:"Comprado"}],
        estado:"Pendiente",
        completada:false
    };
    const localProducts = [{
        id:"rice",
        nombre:"Arroz",
        stock:1,
        stockMinimo:0
    }];
    const documents = {
        requests:new Map([[requestId, {...request}]]),
        products:new Map([["rice", {id:"rice", nombre:"Arroz", stock:5, stockMinimo:1}]]),
        inventoryMovements:new Map()
    };
    let movementId = 0;
    const db = {
        collection(name){
            return {
                doc(id){
                    const documentId = id || `movement-${++movementId}`;
                    return {collection:name, id:documentId};
                }
            };
        },
        async runTransaction(callback){
            const transaction = {
                async get(reference){
                    const data = documents[reference.collection].get(reference.id);
                    return {
                        exists:Boolean(data),
                        id:reference.id,
                        data:() => data && {...data}
                    };
                },
                update(reference, changes){
                    documents[reference.collection].set(reference.id, {
                        ...documents[reference.collection].get(reference.id),
                        ...changes
                    });
                },
                set(reference, data){
                    documents[reference.collection].set(reference.id, data);
                }
            };
            return callback(transaction);
        }
    };
    const state = loadWorkspace({products:localProducts, requests:[request]});
    state.context.firestoreDb = db;

    await state.context.completarSolicitudConInventario(request);

    assert.equal(documents.products.get("rice").stock, 3);
    assert.equal(localProducts[0].stock, 3);
    assert.equal(
        JSON.parse(state.localStorage.getItem("productos"))[0].stock,
        3
    );

    localProducts[0].stock = 1;
    const repeated = await state.context.completarSolicitudConInventario(request);
    assert.equal(repeated.yaAplicada, true);
    assert.equal(localProducts[0].stock, 3);
});

test("Firebase completion with insufficient stock performs no writes", async () => {
    const requestId = "request-insufficient";
    const request = {
        id:requestId,
        productos:[{id:"rice", nombre:"Arroz", cantidad:4, estado:"Comprado"}],
        estado:"Pendiente",
        completada:false
    };
    const documents = {
        requests:new Map([[requestId, {...request}]]),
        products:new Map([["rice", {id:"rice", nombre:"Arroz", stock:2, stockMinimo:1}]]),
        inventoryMovements:new Map()
    };
    const operations = [];
    const db = {
        collection(name){
            return {
                doc(id){
                    return {collection:name, id};
                }
            };
        },
        async runTransaction(callback){
            const transaction = {
                async get(reference){
                    operations.push({type:"read", collection:reference.collection, id:reference.id});
                    const data = documents[reference.collection].get(reference.id);
                    return {
                        exists:Boolean(data),
                        data:() => data && {...data}
                    };
                },
                update(reference, changes){
                    operations.push({type:"update", collection:reference.collection, id:reference.id});
                    documents[reference.collection].set(reference.id, {
                        ...documents[reference.collection].get(reference.id),
                        ...changes
                    });
                },
                set(reference, data){
                    operations.push({type:"set", collection:reference.collection, id:reference.id});
                    documents[reference.collection].set(reference.id, data);
                }
            };
            return callback(transaction);
        }
    };
    const state = loadWorkspace({products:[], requests:[request]});
    state.context.firestoreDb = db;

    const result = await state.context.completarSolicitudConInventario(request);

    assert.equal(result.ok, false);
    assert.deepEqual(JSON.parse(JSON.stringify(result.faltantes)), [{
        id:"rice",
        nombre:"Arroz",
        disponible:2,
        requerido:4,
        motivo:"insufficient-stock"
    }]);
    assert.equal(operations.some(operation => operation.type !== "read"), false);
    assert.equal(documents.products.get("rice").stock, 2);
    assert.equal(documents.requests.get(requestId).completada, false);
    assert.equal(documents.inventoryMovements.size, 0);
});
