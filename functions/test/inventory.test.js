const assert = require("node:assert/strict");
const test = require("node:test");

const {
    validarCantidadInventario,
    calcularDescuentosPedido,
    productosConStockBajo
} = require("../../js (1)/inventory");

test("validarCantidadInventario rechaza negativos, decimales y texto", () => {
    for(const valor of [null, "", " ", -1, 1.5, "texto", Infinity, -Infinity, NaN]){
        const resultado = validarCantidadInventario(valor);
        assert.equal(resultado.valida, false, `Debe rechazar ${String(valor)}`);
        assert.equal(resultado.cantidad, null);
        assert.equal(typeof resultado.mensaje, "string");
    }

    assert.deepEqual(validarCantidadInventario("12"), {
        valida:true,
        cantidad:12,
        mensaje:""
    });
    assert.deepEqual(validarCantidadInventario(0), {
        valida:true,
        cantidad:0,
        mensaje:""
    });
});

test("calcularDescuentosPedido solo incluye Comprado y Comprado Más", () => {
    const solicitud = {
        productos:[
            {id:"a", nombre:"Arroz", cantidad:2, estado:"Comprado"},
            {id:"b", nombre:"Frijol", cantidad:3, estado:"Comprado Más"},
            {id:"c", nombre:"Azúcar", cantidad:4, estado:"Pendiente"},
            {id:"d", nombre:"Sal", cantidad:5, estado:"Comprado Menos"},
            {id:"a", nombre:"Arroz", cantidad:1, estado:"Comprado Más"}
        ]
    };
    const productos = [
        {id:"a", nombre:"Arroz", stock:10, stockMinimo:2},
        {id:"b", nombre:"Frijol", stock:8, stockMinimo:1},
        {id:"c", nombre:"Azúcar", stock:20, stockMinimo:2},
        {id:"d", nombre:"Sal", stock:20, stockMinimo:2}
    ];

    assert.deepEqual(calcularDescuentosPedido(solicitud, productos), {
        descuentos:[
            {id:"a", nombre:"Arroz", cantidad:3},
            {id:"b", nombre:"Frijol", cantidad:3}
        ],
        faltantes:[]
    });
});

test("calcularDescuentosPedido reporta stock insuficiente sin descuentos", () => {
    const solicitud = {
        productos:[
            {id:"a", nombre:"Arroz", cantidad:4, estado:"Comprado"},
            {id:"b", nombre:"Frijol", cantidad:2, estado:"Comprado Más"},
            {id:"c", nombre:"Sin controlar", cantidad:9, estado:"Comprado"}
        ]
    };
    const productos = [
        {id:"a", nombre:"Arroz", stock:3, stockMinimo:1},
        {id:"b", nombre:"Frijol", stock:2, stockMinimo:1},
        {id:"c", nombre:"Sin controlar", stock:null, stockMinimo:0}
    ];

    assert.deepEqual(calcularDescuentosPedido(solicitud, productos), {
        descuentos:[
            {id:"b", nombre:"Frijol", cantidad:2}
        ],
        faltantes:[
            {id:"a", nombre:"Arroz", disponible:3, requerido:4}
        ]
    });
});

test("productosConStockBajo incluye solo stock controlado menor o igual al mínimo", () => {
    const productos = [
        {id:"a", nombre:"Arroz", stock:2, stockMinimo:2},
        {id:"b", nombre:"Frijol", stock:1, stockMinimo:3},
        {id:"c", nombre:"Azúcar", stock:5, stockMinimo:4},
        {id:"d", nombre:"Sal", stock:null, stockMinimo:2},
        {id:"e", nombre:"Aceite", stock:3},
        {id:"f", nombre:"Leche", stock:2.5, stockMinimo:3}
    ];

    assert.deepEqual(productosConStockBajo(productos), [
        productos[0],
        productos[1]
    ]);
});
