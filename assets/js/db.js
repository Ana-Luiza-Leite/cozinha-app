//db.js
// Os dados ficam no servidor (arquivo dados/cozinha.json no computador da
// cozinha). As telas continuam usando getAll, add, put e remove como antes.
import { chamarApi } from "./api.js";

const DB_ANTIGO = "cozinhaDB";

export async function initDB() {
    await chamarApi("/estado");
}

export async function getAll(storeName) {
    return chamarApi(`/dados/${storeName}`);
}

export async function add(storeName, data) {
    await exigirAdminParaGravacao();
    const { id } = await chamarApi(`/dados/${storeName}`, { method: "POST", corpo: data });
    return id;
}

export async function put(storeName, data) {
    await exigirAdminParaGravacao();
    const confirmacao = await pedirConfirmacao();
    const { id } = await chamarApi(`/dados/${storeName}`, {
        method: "PUT",
        corpo: data,
        headers: { "X-Confirmacao-Admin": confirmacao }
    });
    return id;
}

export async function remove(storeName, id) {
    await exigirAdminParaGravacao();
    const confirmacao = await pedirConfirmacao();
    await chamarApi(`/dados/${storeName}/${Number(id)}`, {
        method: "DELETE",
        headers: { "X-Confirmacao-Admin": confirmacao }
    });
}

async function exigirAdminParaGravacao() {
    const { exigirAdministrador } = await import("../services/permissoesService.js");
    await exigirAdministrador();
}

async function pedirConfirmacao() {
    const { confirmarAlteracaoAdmin } = await import("../services/confirmacaoAdminService.js");
    return confirmarAlteracaoAdmin();
}

/* =========================================================
   MIGRAÇÃO DOS DADOS ANTIGOS DO NAVEGADOR
   Antes desta versão tudo era salvo no IndexedDB de cada navegador.
   Estas funções leem esses dados para enviar ao servidor uma única vez.
========================================================= */

export async function lerDadosAntigosDoNavegador() {
    if (!globalThis.indexedDB) return null;

    if (indexedDB.databases) {
        const bancos = await indexedDB.databases();
        if (!bancos.some(banco => banco.name === DB_ANTIGO)) return null;
    }

    const database = await new Promise((resolve, reject) => {
        const request = indexedDB.open(DB_ANTIGO);
        request.onupgradeneeded = () => request.transaction.abort();
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => resolve(null);
        request.onblocked = () => reject(new Error("Feche as outras abas do sistema e tente de novo."));
    });

    if (!database) return null;

    const stores = {};
    for (const nome of database.objectStoreNames) {
        stores[nome] = await new Promise((resolve, reject) => {
            const req = database.transaction(nome, "readonly").objectStore(nome).getAll();
            req.onsuccess = () => resolve(req.result);
            req.onerror = () => reject(req.error);
        });
    }
    database.close();

    const total = Object.values(stores).reduce((soma, lista) => soma + lista.length, 0);
    return total ? stores : null;
}

export async function enviarDadosAntigosAoServidor() {
    const stores = await lerDadosAntigosDoNavegador();
    if (!stores) throw new Error("Este navegador não tem dados antigos do sistema.");
    return chamarApi("/migracao", { method: "POST", corpo: { stores } });
}
