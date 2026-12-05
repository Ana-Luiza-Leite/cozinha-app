import { login, logout, solicitarCadastro, inicializarAdmin, obterEstadoServidor } from "../services/authService.js";
import { lerDadosAntigosDoNavegador, enviarDadosAntigosAoServidor } from "../js/db.js";

export function render() {
    const cadastro = window.location.hash.startsWith("#/cadastro");

    return `<section class="card mx-auto" style="max-width:480px">
        <div class="card-body">
            <h2>${cadastro ? "Solicitar cadastro" : "Entrar"}</h2>
            <div id="auth-mensagem" aria-live="polite"></div>
            ${cadastro ? `<form id="cadastro-form">
                <label class="form-label">Nome completo
                    <input class="form-control" name="nome" required>
                </label>
                <label class="form-label">Nome de usuário
                    <input class="form-control" name="usuario" required minlength="3">
                </label>
                <label class="form-label">Senha
                    <input class="form-control" name="senha" type="password" required minlength="8">
                </label>
                <label class="form-label">Confirme a senha
                    <input class="form-control" name="confirmacao" type="password" required minlength="8">
                </label>
                <button class="btn btn-danger">Enviar solicitação</button>
            </form>
            <p class="mt-3"><a href="#/login">Voltar ao login</a></p>` : `<form id="login-form">
                <label class="form-label">Usuário
                    <input class="form-control" name="usuario" required autocomplete="username">
                </label>
                <label class="form-label">Senha
                    <input class="form-control" name="senha" type="password" required autocomplete="current-password">
                </label>
                <button class="btn btn-danger">Entrar</button>
            </form>
            <p class="mt-3"><a href="#/cadastro">Solicitar acesso de membro</a></p>
            <div id="migracao-area" class="d-none mt-3 alert alert-warning">
                <strong>Este navegador tem dados da versão antiga do sistema.</strong>
                <p class="mb-2">Antes, os dados ficavam só neste navegador. Envie-os para o servidor
                para que todos os aparelhos vejam as mesmas informações. Depois, entre com o mesmo
                usuário e senha de antes.</p>
                <p class="mb-2" id="migracao-resumo"></p>
                <button type="button" class="btn btn-warning" id="btn-migrar">Enviar dados deste navegador ao servidor</button>
            </div>
            <details class="mt-3" id="primeira-configuracao">
                <summary>Primeira configuração</summary>
                <p>A conta admin é criada uma única vez. Escolha uma senha segura.</p>
                <form id="admin-form">
                    <label class="form-label">Senha inicial do admin
                        <input class="form-control" name="senha" type="password" minlength="8" required>
                    </label>
                    <button class="btn btn-outline-secondary">Criar conta admin</button>
                </form>
            </details>`}
        </div>
    </section>`;
}

export function afterRender() {
    const mensagem = document.getElementById("auth-mensagem");

    const mostrar = (texto, tipo = "danger") => {
        if (!mensagem) return;
        mensagem.innerHTML = `<div class="alert alert-${tipo}">${texto}</div>`;
    };

    prepararMigracao(mostrar);

    document.getElementById("login-form")?.addEventListener("submit", async event => {
        event.preventDefault();

        const formulario = event.currentTarget;
        const dados = new FormData(formulario);

        try {
            await login(dados.get("usuario"), dados.get("senha"));
            window.location.hash = "#/";
        } catch (error) {
            mostrar(error.message);
        }
    });

    document.getElementById("cadastro-form")?.addEventListener("submit", async event => {
        event.preventDefault();

        const formulario = event.currentTarget;
        const dados = new FormData(formulario);

        if (dados.get("senha") !== dados.get("confirmacao")) {
            mostrar("As senhas não coincidem.");
            return;
        }

        try {
            await solicitarCadastro({
                nome: dados.get("nome"),
                usuario: dados.get("usuario"),
                senha: dados.get("senha")
            });

            mostrar("Solicitação enviada. Aguarde a aprovação do administrador.", "success");
            formulario.reset();
        } catch (error) {
            mostrar(error.message);
        }
    });

    document.getElementById("admin-form")?.addEventListener("submit", async event => {
        event.preventDefault();

        const formulario = event.currentTarget;

        try {
            const dados = new FormData(formulario);
            const resultado = await inicializarAdmin(dados.get("senha"));

            mostrar(
                resultado.mensagem,
                resultado.criado ? "success" : "warning"
            );

            if (resultado.criado) formulario.reset();
        } catch (error) {
            mostrar(error.message);
        }
    });
}

async function prepararMigracao(mostrar) {
    const area = document.getElementById("migracao-area");
    if (!area) return;

    try {
        const estado = await obterEstadoServidor();
        if (estado.temUsuarios) {
            if (estado.temAdmin) document.getElementById("primeira-configuracao")?.classList.add("d-none");
            return;
        }

        const dados = await lerDadosAntigosDoNavegador();
        if (!dados) return;

        const nomes = { entradas: "entradas", saidas: "saídas", fichasTecnicas: "fichas técnicas", usuarios: "usuários" };
        document.getElementById("migracao-resumo").textContent = "Encontrado: " + Object.entries(dados)
            .filter(([, lista]) => lista.length)
            .map(([store, lista]) => `${lista.length} ${nomes[store] || store}`)
            .join(", ") + ".";
        area.classList.remove("d-none");

        document.getElementById("btn-migrar").addEventListener("click", async () => {
            try {
                await enviarDadosAntigosAoServidor();
                area.classList.add("d-none");
                document.getElementById("primeira-configuracao")?.classList.add("d-none");
                mostrar("Dados enviados ao servidor. Agora entre com o seu usuário e senha de antes.", "success");
            } catch (error) {
                mostrar(error.message);
            }
        });
    } catch (error) {
        console.error("Erro ao verificar migração:", error);
    }
}

export { logout };
