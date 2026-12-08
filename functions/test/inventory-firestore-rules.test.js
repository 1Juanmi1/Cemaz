const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const {
    assertFails,
    assertSucceeds,
    initializeTestEnvironment
} = require("@firebase/rules-unit-testing");
const {
    deleteDoc,
    doc,
    getDoc,
    setDoc,
    updateDoc
} = require("firebase/firestore");

const projectId = "demo-cemaz";
let testEnvironment;

test.before(async () => {
    testEnvironment = await initializeTestEnvironment({
        projectId,
        firestore: {
            rules: fs.readFileSync(
                path.join(__dirname, "../../firestore.rules"),
                "utf8"
            )
        }
    });
});

test.beforeEach(async () => {
    await testEnvironment.clearFirestore();
    await testEnvironment.withSecurityRulesDisabled(async context => {
        const db = context.firestore();
        await Promise.all([
            setDoc(doc(db, "users/admin"), {
                rol: "admin",
                activo: true,
                usuario: "Admin",
                categoria: "Bebidas"
            }),
            setDoc(doc(db, "users/inactive-admin"), {
                rol: "admin",
                activo: false,
                usuario: "Inactive Admin",
                categoria: "Bebidas"
            }),
            setDoc(doc(db, "users/null-active-admin"), {
                rol: "admin",
                activo: null,
                usuario: "Null Active Admin",
                categoria: "Bebidas"
            }),
            setDoc(doc(db, "users/regular"), {
                rol: "usuario",
                activo: true,
                usuario: "Regular User",
                categoria: "Bebidas"
            }),
            setDoc(doc(db, "inventoryMovements/seed"), {
                productId: "product-1",
                cantidad: 1
            })
        ]);
    });
});

test.after(async () => {
    if (testEnvironment) {
        await testEnvironment.cleanup();
    }
});

test("active admin can create an admin order with products from other categories", async () => {
    const db = testEnvironment.authenticatedContext("admin").firestore();

    await assertSucceeds(setDoc(doc(db, "requests/admin-order"), {
        uid: "admin",
        usuario: "Admin",
        categoria: "Administración",
        pedidoAdministrativo: true,
        estado: "Pendiente",
        productos: [
            {id: "drink", categoria: "Bebidas"},
            {id: "snack", categoria: "Abarrotes"}
        ]
    }));
});

test("regular users cannot use the admin-order flag but can create normal requests", async () => {
    const db = testEnvironment.authenticatedContext("regular").firestore();
    const normalRequest = {
        uid: "regular",
        usuario: "Regular User",
        categoria: "Bebidas",
        estado: "Pendiente"
    };

    await assertFails(setDoc(doc(db, "requests/forbidden-admin-order"), {
        ...normalRequest,
        categoria: "Administración",
        pedidoAdministrativo: true
    }));
    await assertSucceeds(setDoc(doc(db, "requests/regular-order"), normalRequest));
    await assertFails(setDoc(doc(db, "inventoryMovements/regular-write"), {
        productId: "product-1",
        cantidad: 1
    }));
    await assertFails(getDoc(doc(db, "inventoryMovements/seed")));
    await assertFails(setDoc(doc(db, "products/regular-stock-write"), {
        categoria: "Bebidas",
        stock: 1
    }));
});

test("admin orders require the admin profile and exact order fields", async () => {
    const db = testEnvironment.authenticatedContext("admin").firestore();
    const validOrder = {
        uid: "admin",
        usuario: "Admin",
        categoria: "Administración",
        pedidoAdministrativo: true,
        estado: "Pendiente"
    };
    const invalidOrders = [
        {...validOrder, uid: "regular"},
        {...validOrder, usuario: "Someone Else"},
        {...validOrder, categoria: "Bebidas"},
        {...validOrder, pedidoAdministrativo: false},
        {...validOrder, estado: "Aprobado"},
        {...validOrder, urgente: "yes"}
    ];

    await Promise.all(invalidOrders.map((order, index) =>
        assertFails(setDoc(doc(db, `requests/invalid-admin-order-${index}`), order))
    ));

    const inactiveDb = testEnvironment.authenticatedContext("inactive-admin").firestore();
    await assertFails(setDoc(doc(inactiveDb, "requests/inactive-admin-order"), {
        ...validOrder,
        uid: "inactive-admin",
        usuario: "Inactive Admin"
    }));
});

test("active admin can read, create, update, and delete inventory movements", async () => {
    const db = testEnvironment.authenticatedContext("admin").firestore();
    const existingMovement = doc(db, "inventoryMovements/seed");
    const newMovement = doc(db, "inventoryMovements/new");

    await assertSucceeds(getDoc(existingMovement));
    await assertSucceeds(setDoc(newMovement, {
        productId: "product-1",
        cantidad: 2
    }));
    await assertSucceeds(updateDoc(newMovement, {cantidad: 3}));
    await assertSucceeds(deleteDoc(newMovement));
});

test("unauthenticated and inactive users cannot write inventory movements", async () => {
    const unauthenticatedDb = testEnvironment.unauthenticatedContext().firestore();
    const inactiveDb = testEnvironment.authenticatedContext("inactive-admin").firestore();

    await assertFails(setDoc(doc(unauthenticatedDb, "inventoryMovements/anonymous"), {
        productId: "product-1",
        cantidad: 1
    }));
    await assertFails(getDoc(doc(unauthenticatedDb, "inventoryMovements/seed")));
    await assertFails(setDoc(doc(inactiveDb, "inventoryMovements/inactive"), {
        productId: "product-1",
        cantidad: 1
    }));
});

test("inactive admin cannot update product stock", async () => {
    const db = testEnvironment.authenticatedContext("inactive-admin").firestore();

    await testEnvironment.withSecurityRulesDisabled(async context => {
        await setDoc(doc(context.firestore(), "products/product-1"), {
            nombre: "Product",
            categoria: "Bebidas",
            stock: 4
        });
    });

    await assertFails(updateDoc(doc(db, "products/product-1"), {stock: 3}));
});

test("admin profile with a non-true active flag cannot write inventory", async () => {
    const db = testEnvironment.authenticatedContext("null-active-admin").firestore();

    await assertFails(setDoc(doc(db, "products/null-active-stock"), {
        categoria: "Bebidas",
        stock: 3
    }));
    await assertFails(setDoc(doc(db, "inventoryMovements/null-active-movement"), {
        productId: "product-1",
        cantidad: 1
    }));
});

test("product stock accepts null, absent, and nonnegative integer values only", async () => {
    const db = testEnvironment.authenticatedContext("admin").firestore();

    await assertSucceeds(setDoc(doc(db, "products/uncontrolled"), {
        categoria: "Bebidas",
        stock: null
    }));
    await assertSucceeds(setDoc(doc(db, "products/without-stock"), {
        categoria: "Bebidas"
    }));
    await assertSucceeds(setDoc(doc(db, "products/zero-stock"), {
        categoria: "Bebidas",
        stock: 0
    }));
    await assertSucceeds(setDoc(doc(db, "products/positive-stock"), {
        categoria: "Bebidas",
        stock: 4
    }));
    await assertFails(setDoc(doc(db, "products/negative-stock"), {
        categoria: "Bebidas",
        stock: -1
    }));
    await assertFails(setDoc(doc(db, "products/decimal-stock"), {
        categoria: "Bebidas",
        stock: 1.5
    }));
});

test("product minimum stock accepts absent and nonnegative integers only", async () => {
    const db = testEnvironment.authenticatedContext("admin").firestore();

    await assertSucceeds(setDoc(doc(db, "products/no-minimum"), {
        categoria: "Bebidas"
    }));
    await assertSucceeds(setDoc(doc(db, "products/zero-minimum"), {
        categoria: "Bebidas",
        stockMinimo: 0
    }));
    await assertSucceeds(setDoc(doc(db, "products/positive-minimum"), {
        categoria: "Bebidas",
        stockMinimo: 2
    }));
    await assertFails(setDoc(doc(db, "products/negative-minimum"), {
        categoria: "Bebidas",
        stockMinimo: -1
    }));
    await assertFails(setDoc(doc(db, "products/decimal-minimum"), {
        categoria: "Bebidas",
        stockMinimo: 0.5
    }));
});
