// Comunicação com o servidor da cozinha. Todos os aparelhos usam os mesmos
// dados porque eles ficam no servidor, e não no navegador.
const CHAVE_TOKEN = "cozinha_sessao_token";

export function getToken() {
    return sessionStorage.getItem(CHAVE_TOKEN);
}

export function setToken(token) {
    if (token) sessionStorage.setItem(CHAVE_TOKEN, token);
    else sessionStorage.removeItem(CHAVE_TOKEN);
}

export async function chamarApi(caminho, { method = "GET", corpo, headers = {} } = {}) {
    const token = getToken();
    let resposta;

    try {
        resposta = await fetch(`/api${caminho}`, {
            method,
            headers: {
                ...(corpo !== undefined ? { "Content-Type": "application/json" } : {}),
                ...(token ? { Authorization: `Bearer ${token}` } : {}),
                ...headers
            },
            body: corpo !== undefined ? JSON.stringify(corpo) : undefined
        });
    } catch {
        throw new Error("Não foi possível falar com o servidor da cozinha. Confira se ele está ligado e se você está na mesma rede.");
    }

    const dados = await resposta.json().catch(() => ({}));

    if (!resposta.ok) {
        if (resposta.status === 401) setToken(null);
        throw new Error(dados.erro || `Erro ${resposta.status} no servidor.`);
    }

    return dados;
}
