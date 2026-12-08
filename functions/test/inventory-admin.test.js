const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");
const {
    validarCantidadInventario,
    productosConStockBajo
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

function loadScript(filename, globals = {}){
    const elements = new Map();
    const alerts = [];
    const context = vm.createContext({
        localStorage:createLocalStorage(),
        document:{
            documentElement:{dataset:{}},
            getElementById(id){
                if(!elements.has(id)){
                    elements.set(id, {value:"", innerHTML:"", textContent:""});
                }
                return elements.get(id);
            },
            querySelectorAll(){
                return [];
            }
        },
        alert:message => alerts.push(message),
        console,
        Math,
        Date,
        JSON,
        Number,
        String,
        Set,
        Map,
        Promise,
        ...globals
    });

    vm.runInContext(
        fs.readFileSync(path.join(projectRoot, filename), "utf8"),
        context,
        {filename}
    );

    return {context, elements, alerts};
}

function loadAdmin(options = {}){
    const products = options.products || [];
    const localStorage = createLocalStorage();
    const savedMovements = [];
    let productSaveCalls = 0;
    const context = vm.createContext({
        localStorage,
        document:{
            getElementById(id){
                if(!elements.has(id)){
                    elements.set(id, {value:"", innerHTML:"", textContent:""});
                }
                return elements.get(id);
            },
            querySelector(){
                return null;
            }
        },
        alert:message => alerts.push(message),
        escaparHTML:value => String(value ?? "")
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#39;"),
        validarCantidadInventario,
        productosConStockBajo,
        categorias:["Cocina"],
        unidades:["Libra"],
        usuarios:[],
        renderProductos(){},
        guardarProductos:async () => {
            productSaveCalls += 1;
            localStorage.setItem("productos", JSON.stringify(products));
            return options.saveProducts
                ? options.saveProducts(products)
                : true;
        },
        guardarMovimientoInventarioFirebase:async movement => {
            savedMovements.push(movement);
            return options.saveMovement
                ? options.saveMovement(movement)
                : true;
        },
        usuarioActual:options.user || {
            uid:"admin-1",
            usuario:"Admin",
            rol:"admin",
            activo:true
        },
        console
    });
    const elements = new Map();
    const alerts = [];
    context.__productos = products;
    vm.runInContext("let productos = globalThis.__productos;", context);
    vm.runInContext(
        fs.readFileSync(path.join(projectRoot, "js (1)", "admin.js"), "utf8"),
        context,
        {filename:"js (1)/admin.js"}
    );
    context.mostrarPanelProductos = () => {};
    context.filtrarProductos = () => {};

    return {
        context,
        elements,
        alerts,
        localStorage,
        savedMovements,
        products,
        get productSaveCalls(){
            return productSaveCalls;
        }
    };
}

test("product creation treats empty stock as uncontrolled and defaults minimum to zero", async () => {
    const {context, elements} = loadAdmin();
    const values = {
        nuevoNombre:"Arroz",
        nuevoPrecio:"",
        nuevaUnidad:"Libra",
        nuevaCategoria:"Cocina",
        nuevaSubcategoria:"Granos",
        nuevoStock:"",
        nuevoStockMinimo:""
    };
    for(const [id, value] of Object.entries(values)){
        elements.set(id, {value});
    }

    await context.crearProducto();

    const producto = vm.runInContext("productos[0]", context);
    assert.equal(producto.stock, null);
    assert.equal(producto.stockMinimo, 0);
});

test("product creation rejects non-integer and negative stock values", async () => {
    const {context, elements, alerts} = loadAdmin();
    for(const [id, value] of Object.entries({
        nuevoNombre:"Arroz",
        nuevoPrecio:"",
        nuevaUnidad:"Libra",
        nuevaCategoria:"Cocina",
        nuevaSubcategoria:"",
        nuevoStock:"2.5",
        nuevoStockMinimo:"0"
    })){
        elements.set(id, {value});
    }

    await context.crearProducto();

    assert.equal(vm.runInContext("productos.length", context), 0);
    assert.ok(alerts.length > 0);
});

test("editing product fields persists validated stock and minimum values", async () => {
    const products = [{
        id:7,
        nombre:"Arroz",
        categoria:"Cocina",
        unidad:"Libra",
        precio:null,
        stock:10,
        stockMinimo:3
    }];
    const {context, elements} = loadAdmin({products});
    const row = {innerHTML:"", classList:{add(){}}};
    elements.set("producto-admin-7", row);
    context.document.getElementById = id => {
        if(id === "producto-admin-7"){
            return row;
        }
        if(!elements.has(id)){
            elements.set(id, {value:"", innerHTML:""});
        }
        return elements.get(id);
    };

    context.editarProducto(7);
    assert.match(row.innerHTML, /editarProductoStock/);
    assert.match(row.innerHTML, /editarProductoStockMinimo/);
    for(const [id, value] of Object.entries({
        editarProductoNombre:"Arroz",
        editarProductoPrecio:"",
        editarProductoCategoria:"Cocina",
        editarProductoSubcategoria:"",
        editarProductoUnidad:"Libra",
        editarProductoStock:"15",
        editarProductoStockMinimo:"4"
    })){
        elements.set(id, {value});
    }

    await context.guardarEdicionProducto({preventDefault(){}}, 7);

    assert.equal(products[0].stock, 15);
    assert.equal(products[0].stockMinimo, 4);
});

test("editing product rejects invalid stock values without changing saved fields", async () => {
    const products = [{
        id:7,
        nombre:"Arroz",
        categoria:"Cocina",
        unidad:"Libra",
        precio:null,
        stock:10,
        stockMinimo:3
    }];
    const {context, elements, alerts} = loadAdmin({products});
    const before = {...products[0]};
    for(const [id, value] of Object.entries({
        editarProductoNombre:"Arroz",
        editarProductoPrecio:"",
        editarProductoCategoria:"Cocina",
        editarProductoSubcategoria:"",
        editarProductoUnidad:"Libra",
        editarProductoStock:"-2",
        editarProductoStockMinimo:"2.5"
    })){
        elements.set(id, {value});
    }

    await context.guardarEdicionProducto({preventDefault(){}}, 7);

    assert.deepEqual(products[0], before);
    assert.ok(alerts.length > 0);
});

test("catalog migration keeps existing product ID and inventory values", () => {
    const localStorage = createLocalStorage({
        catalogoCemazVersion:"3",
        productos:JSON.stringify([{
            id:"rice-77",
            nombre:"Arroz",
            categoria:"Cocina",
            subcategoria:"Granos",
            unidad:"Libra",
            precio:5,
            stock:12,
            stockMinimo:4,
            nota:"custom"
        }])
    });
    const context = vm.createContext({
        localStorage,
        persistirProductosFirebase:() => Promise.resolve(true),
        Date,
        Math,
        JSON,
        String,
        Number,
        Set,
        Map
    });

    vm.runInContext(
        fs.readFileSync(path.join(projectRoot, "js (1)", "products.js"), "utf8"),
        context,
        {filename:"js (1)/products.js"}
    );

    const producto = vm.runInContext(
        'productos.find(item => item.nombre === "Arroz")',
        context
    );
    assert.equal(producto.id, "rice-77");
    assert.equal(producto.stock, 12);
    assert.equal(producto.stockMinimo, 4);
    assert.equal(producto.nota, "custom");
    assert.equal(localStorage.getItem("catalogoCemazVersion"), "4");
    const seededProduct = vm.runInContext(
        'productos.find(item => item.nombre === "Adobado")',
        context
    );
    assert.equal(seededProduct.stock, null);
    assert.equal(seededProduct.stockMinimo, 0);
});

test("manual entries and adjustments update stock and persist auditable movements", async () => {
    const products = [{
        id:"rice-1",
        nombre:"Arroz",
        categoria:"Cocina",
        unidad:"Libra",
        stock:10,
        stockMinimo:3
    }];
    const {context, localStorage, savedMovements} = loadAdmin({products});

    assert.equal(
        await context.registrarEntradaInventario("rice-1", "5", "Reposición"),
        true
    );
    assert.equal(
        await context.registrarMovimientoInventario({
            productoId:"rice-1",
            tipo:"ajuste",
            cantidad:-2,
            motivo:"Merma"
        }),
        true
    );
    assert.equal(
        await context.registrarMovimientoInventario({
            productoId:"rice-1",
            tipo:"pedido",
            cantidad:2,
            motivo:"Consumo de pedido"
        }),
        true
    );
    assert.equal(
        await context.registrarMovimientoInventario({
            productoId:"rice-1",
            tipo:"pedido",
            cantidad:-2,
            motivo:"Cantidad inválida"
        }),
        false
    );

    assert.equal(products[0].stock, 11);
    const movements = JSON.parse(localStorage.getItem("inventoryMovements"));
    assert.equal(movements.length, 3);
    assert.equal(movements[0].cantidad, 5);
    assert.equal(movements[1].cantidad, -2);
    assert.equal(movements[1].cantidadAnterior, 15);
    assert.equal(movements[1].cantidadNueva, 13);
    assert.equal(movements[2].tipo, "pedido");
    assert.equal(movements[2].cantidad, -2);
    assert.equal(savedMovements.length, 3);
});

test("invalid movements and adjustments below zero leave inventory unchanged", async () => {
    const products = [{id:1, nombre:"Arroz", stock:2, stockMinimo:1}];
    const {context, alerts, localStorage, savedMovements} = loadAdmin({products});
    const before = JSON.stringify(products[0]);

    assert.equal(await context.registrarEntradaInventario(1, "-1", "Reposición"), false);
    assert.equal(await context.registrarEntradaInventario(1, "2.5", "Reposición"), false);
    assert.equal(await context.registrarEntradaInventario(1, "1", "   "), false);
    assert.equal(
        await context.registrarMovimientoInventario({
            productoId:1,
            tipo:"ajuste",
            cantidad:-3,
            motivo:"Merma"
        }),
        false
    );

    assert.equal(JSON.stringify(products[0]), before);
    assert.equal(localStorage.getItem("inventoryMovements"), null);
    assert.equal(savedMovements.length, 0);
    assert.ok(alerts.length > 0);
});

test("manual entries initialize uncontrolled stock and roll back failed saves", async () => {
    const products = [{id:1, nombre:"Arroz", stock:null, stockMinimo:0}];
    const {context, localStorage} = loadAdmin({
        products,
        saveProducts:() => false
    });

    assert.equal(await context.registrarEntradaInventario(1, "5", "Inventario inicial"), false);
    assert.equal(products[0].stock, null);
    assert.deepEqual(JSON.parse(localStorage.getItem("productos")), [{
        id:1,
        nombre:"Arroz",
        stock:null,
        stockMinimo:0
    }]);
    assert.equal(localStorage.getItem("inventoryMovements"), null);
});

test("movement writes require an active admin before persisting locally", async () => {
    for(const user of [
        {uid:"user-1", usuario:"Usuario", rol:"usuario", activo:true},
        {uid:"inactive-admin", usuario:"Admin", rol:"admin", activo:false}
    ]){
        const products = [{id:1, nombre:"Arroz", stock:10, stockMinimo:3}];
        const state = loadAdmin({products, user});

        assert.equal(
            await state.context.registrarEntradaInventario(1, "2", "Reposición"),
            false
        );
        assert.equal(products[0].stock, 10);
        assert.equal(state.productSaveCalls, 0);
        assert.equal(state.savedMovements.length, 0);
        assert.equal(state.localStorage.getItem("inventoryMovements"), null);
    }
});

test("minimum stock updates require a nonnegative integer", async () => {
    const products = [{id:2, nombre:"Azúcar", stock:5, stockMinimo:2}];
    const {context, alerts} = loadAdmin({products});

    assert.equal(await context.guardarStockMinimo(2, "3"), true);
    assert.equal(products[0].stockMinimo, 3);
    assert.equal(await context.guardarStockMinimo(2, "-1"), false);
    assert.equal(await context.guardarStockMinimo(2, "1.5"), false);
    assert.equal(products[0].stockMinimo, 3);
    assert.ok(alerts.length > 0);
});

test("inventory view searches products and marks controlled low stock", () => {
    const products = [
        {id:1, nombre:"Arroz", categoria:"Cocina", unidad:"Libra", stock:2, stockMinimo:3},
        {id:2, nombre:"Cloro", categoria:"Limpieza", unidad:"Galón", stock:10, stockMinimo:2},
        {id:3, nombre:"Vasos", categoria:"Servicio", unidad:"Unidad", stock:null, stockMinimo:0}
    ];
    const {context, elements} = loadAdmin({products});

    context.mostrarInventario();

    const html = elements.get("listaProductos").innerHTML;
    assert.match(html, /Arroz/);
    assert.match(html, /Cloro/);
    assert.match(html, /Stock bajo/);
    assert.match(html, /Sin control/);
    assert.match(html, /inventory-/);

    context.filtrarInventario("arroz");
    const filteredHtml = elements.get("listaProductos").innerHTML;
    assert.match(filteredHtml, /Arroz/);
    const filteredRows = filteredHtml.match(/<tbody>([\s\S]*?)<\/tbody>/)[1];
    assert.doesNotMatch(filteredRows, /Cloro/);
});

test("admin navigation includes an inventory entry point", () => {
    const localStorage = createLocalStorage();
    const elements = new Map();
    const context = vm.createContext({
        localStorage,
        document:{
            documentElement:{dataset:{}},
            getElementById:id => {
                if(!elements.has(id)){
                    elements.set(id, {innerHTML:""});
                }
                return elements.get(id);
            },
            querySelectorAll:() => []
        },
        usuarioActual:{rol:"admin", usuario:"Admin"},
        usuarios:[],
        productos:[],
        solicitudes:[],
        categorias:[],
        escaparHTML:value => String(value ?? ""),
        firebaseEstaConfigurado:() => false,
        console
    });
    vm.runInContext(
        fs.readFileSync(path.join(projectRoot, "js (1)", "app.js"), "utf8"),
        context,
        {filename:"js (1)/app.js"}
    );
    context.mostrarDashboard = () => {};

    context.mostrarSistema();

    const html = vm.runInContext(
        'document.getElementById("app").innerHTML',
        context
    );
    assert.match(html, /onclick="mostrarInventario\(\)"/);
    assert.match(html, /Inventario/);
});

test("Firebase saves inventory movements only for an authenticated admin", async () => {
    const {context} = loadScript("js (1)/firebase.js", {
        CEMAZ_FIREBASE_CONFIG:{
            apiKey:"",
            authDomain:"",
            projectId:"",
            appId:""
        }
    });
    const writes = [];
    context.__inventoryDb = {
        collection(name){
            assert.equal(name, "inventoryMovements");
            return {
                doc(id){
                    return {
                        set:async movement => writes.push({id, movement})
                    };
                }
            };
        }
    };
    context.console = {error(){}};
    vm.runInContext("firestoreDb = globalThis.__inventoryDb;", context);
    context.usuarioActual = {rol:"admin", uid:"admin-1"};
    const movement = {id:"movement-1", productoId:7, tipo:"entrada", cantidad:5};

    assert.equal(await context.guardarMovimientoInventarioFirebase(movement), true);
    assert.equal(writes.length, 1);
    assert.equal(writes[0].id, "movement-1");
    assert.equal(writes[0].movement.uid, "admin-1");
    assert.equal(writes[0].movement.usuario, "");

    context.usuarioActual = {rol:"usuario", uid:"user-1"};
    assert.equal(await context.guardarMovimientoInventarioFirebase(movement), false);
    assert.equal(writes.length, 1);
});
