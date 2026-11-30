// Login, sessão e gestão de membros.
// Senhas e perfis são conferidos no servidor da cozinha (servidor/api.js),
// por isso o login funciona em qualquer aparelho da rede, mesmo sem HTTPS.
import { chamarApi, getToken, setToken } from "../js/api.js";

let usuarioEmCache;

/* =========================================================
   INICIALIZAÇÃO DO ADMINISTRADOR
========================================================= */

/**
 * Cria a conta administrativa inicial uma única vez.
 * O servidor recusa se já existir um admin.
 */
export async function inicializarAdmin(senhaInicial) {
    try {
        return await chamarApi("/auth/primeiro-admin", {
            method: "POST",
            corpo: { senha: senhaInicial }
        });
    } catch (error) {
        throw new Error(
            `Não foi possível inicializar o administrador: ${error.message}`
        );
    }
}

export async function obterEstadoServidor() {
    return chamarApi("/estado");
}

/* =========================================================
   LOGIN E SESSÃO
========================================================= */

export async function login(usuario, senha) {
    if (
        typeof usuario !== "string" ||
        !usuario.trim() ||
        typeof senha !== "string" ||
        !senha
    ) {
        throw new Error("Informe o usuário e a senha.");
    }

    const resultado = await chamarApi("/auth/login", {
        method: "POST",
        corpo: { usuario, senha }
    });

    setToken(resultado.token);
    usuarioEmCache = resultado.usuario;
    return resultado.usuario;
}

export async function getUsuarioAtual() {
    if (!getToken()) {
        usuarioEmCache = null;
        return null;
    }

    if (usuarioEmCache !== undefined) return usuarioEmCache;

    try {
        const { usuario } = await chamarApi("/auth/eu");
        usuarioEmCache = usuario;
        if (!usuario) setToken(null);
        return usuario;
    } catch (error) {
        console.error("Erro ao recuperar sessão:", error);
        return null;
    }
}

// O perfil pode mudar no servidor (ex.: membro bloqueado). A cada troca de
// tela o router chama isto para conferir de novo.
export function esquecerUsuarioEmCache() {
    usuarioEmCache = undefined;
}

export function logout() {
    if (getToken()) {
        chamarApi("/auth/logout", { method: "POST", corpo: {} }).catch(() => {});
    }
    setToken(null);
    usuarioEmCache = null;
}

/* =========================================================
   CADASTRO DE MEMBROS
========================================================= */

/**
 * Todo cadastro público cria um membro pendente.
 * O perfil nunca é recebido do formulário.
 */
export async function solicitarCadastro({ nome, usuario, senha }) {
    return chamarApi("/auth/cadastro", {
        method: "POST",
        corpo: { nome, usuario, senha }
    });
}

/* =========================================================
   GESTÃO DE MEMBROS
========================================================= */

export async function listarUsuarios() {
    return chamarApi("/usuarios");
}

export async function aprovarUsuario(id) {
    return chamarApi(`/usuarios/${Number(id)}/aprovar`, { method: "POST", corpo: {} });
}

export async function bloquearUsuario(id) {
    return chamarApi(`/usuarios/${Number(id)}/bloquear`, { method: "POST", corpo: {} });
}
