// API usada pelo app em todos os aparelhos. O login, os perfis e a senha de
// confirmação são checados aqui, no servidor, e não no navegador.
import crypto from 'crypto';
import { STORES } from './banco.js';

const ITERACOES_PBKDF2 = 310000;
const TAMANHO_MINIMO_SENHA = 8;
const DURACAO_SESSAO_MS = 12 * 60 * 60 * 1000;
const LIMITE_CORPO = 50 * 1024 * 1024;
const MAX_FALHAS_LOGIN = 10;
const JANELA_FALHAS_MS = 15 * 60 * 1000;

// Senha extra pedida em edições e exclusões. Pode ser trocada pela variável
// de ambiente CONFIRMACAO_ADMIN ao iniciar o servidor.
const CONFIRMACAO_ADMIN = process.env.CONFIRMACAO_ADMIN || '8080';

const STORES_DADOS = STORES.filter(store => store !== 'usuarios');

class ErroApi extends Error {
    constructor(status, mensagem) {
        super(mensagem);
        this.status = status;
    }
}

export function criarApi(banco) {
    const sessoes = new Map();
    const falhasLogin = new Map();

    function usuarioPublico(usuario) {
        if (!usuario) return null;
        const { senhaHash, salt, ...dados } = usuario;
        return dados;
    }

    function buscarPorLogin(login) {
        const normalizado = normalizarUsuario(login);
        return banco.listar('usuarios').find(u => normalizarUsuario(u.usuario) === normalizado) || null;
    }

    function usuarioDaRequisicao(req) {
        const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
        const sessao = token && sessoes.get(token);
        if (!sessao) return null;
        if (sessao.expira < Date.now()) {
            sessoes.delete(token);
            return null;
        }
        const usuario = banco.buscar('usuarios', sessao.usuarioId);
        if (!usuario || usuario.status !== 'ativo') {
            sessoes.delete(token);
            return null;
        }
        return usuario;
    }

    function exigirLogin(req) {
        const usuario = usuarioDaRequisicao(req);
        if (!usuario) throw new ErroApi(401, 'Sessão expirada. Entre novamente.');
        return usuario;
    }

    function exigirAdmin(req) {
        const usuario = exigirLogin(req);
        if (usuario.perfil !== 'admin') {
            throw new ErroApi(403, 'Somente administradores podem alterar registros.');
        }
        return usuario;
    }

    function exigirConfirmacao(req) {
        const informada = String(req.headers['x-confirmacao-admin'] || '');
        if (!comparar(informada, CONFIRMACAO_ADMIN)) {
            throw new ErroApi(403, 'Operação cancelada: confirmação administrativa inválida.');
        }
    }

    function registrarFalha(ip) {
        const agora = Date.now();
        const lista = (falhasLogin.get(ip) || []).filter(t => agora - t < JANELA_FALHAS_MS);
        lista.push(agora);
        falhasLogin.set(ip, lista);
    }

    function bloqueadoPorFalhas(ip) {
        const agora = Date.now();
        const lista = (falhasLogin.get(ip) || []).filter(t => agora - t < JANELA_FALHAS_MS);
        return lista.length >= MAX_FALHAS_LOGIN;
    }

    function nomeStore(nome) {
        if (!STORES_DADOS.includes(nome)) throw new ErroApi(404, 'Tabela desconhecida.');
        return nome;
    }

    const rotas = [
        ['GET', /^\/api\/estado$/, () => ({
            temAdmin: banco.listar('usuarios').some(u => u.perfil === 'admin'),
            temUsuarios: banco.listar('usuarios').length > 0
        })],

        ['POST', /^\/api\/auth\/primeiro-admin$/, ({ corpo }) => {
            validarSenha(corpo.senha);
            const usuarios = banco.listar('usuarios');
            if (usuarios.some(u => u.perfil === 'admin')) {
                return { criado: false, mensagem: 'A conta administrativa já existe.' };
            }
            if (usuarios.some(u => normalizarUsuario(u.usuario) === 'admin')) {
                throw new ErroApi(409, 'O login admin já está sendo utilizado por outra conta.');
            }
            banco.inserir('usuarios', {
                nome: 'Administrador',
                usuario: 'admin',
                ...gerarCredenciais(corpo.senha),
                perfil: 'admin',
                status: 'ativo',
                criadoEm: new Date().toISOString()
            });
            return { criado: true, mensagem: 'Administrador inicial criado com sucesso.' };
        }],

        // Traz os dados que estavam guardados no navegador antes desta versão.
        // Só funciona enquanto o servidor ainda não tem nenhum usuário.
        ['POST', /^\/api\/migracao$/, ({ corpo }) => {
            if (banco.listar('usuarios').length > 0) {
                throw new ErroApi(409, 'O servidor já tem usuários. A migração só pode ser feita antes da primeira configuração.');
            }
            const stores = corpo?.stores;
            if (!stores || typeof stores !== 'object') throw new ErroApi(400, 'Nenhum dado enviado.');
            const usuarios = Array.isArray(stores.usuarios) ? stores.usuarios : [];
            if (!usuarios.some(u => u?.perfil === 'admin' && u?.salt && u?.senhaHash)) {
                throw new ErroApi(400, 'Os dados deste navegador não têm uma conta admin. Use a primeira configuração.');
            }
            banco.substituirTudo(stores);
            const total = Object.fromEntries(STORES.map(s => [s, banco.listar(s).length]));
            return { importado: true, total };
        }],

        ['POST', /^\/api\/auth\/login$/, ({ req, corpo }) => {
            const ip = req.socket.remoteAddress;
            if (bloqueadoPorFalhas(ip)) {
                throw new ErroApi(429, 'Muitas tentativas. Aguarde alguns minutos.');
            }
            const conta = buscarPorLogin(corpo.usuario);
            if (!conta || !verificarSenha(String(corpo.senha || ''), conta)) {
                registrarFalha(ip);
                throw new ErroApi(401, 'Usuário ou senha inválidos.');
            }
            if (conta.status === 'pendente') throw new ErroApi(403, 'Seu cadastro ainda aguarda aprovação.');
            if (conta.status !== 'ativo') throw new ErroApi(403, 'Esta conta não está autorizada a entrar.');

            const token = crypto.randomBytes(32).toString('base64url');
            sessoes.set(token, { usuarioId: conta.id, expira: Date.now() + DURACAO_SESSAO_MS });
            return { token, usuario: usuarioPublico(conta) };
        }],

        ['POST', /^\/api\/auth\/logout$/, ({ req }) => {
            const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
            sessoes.delete(token);
            return { ok: true };
        }],

        ['GET', /^\/api\/auth\/eu$/, ({ req }) => ({ usuario: usuarioPublico(usuarioDaRequisicao(req)) })],

        ['POST', /^\/api\/auth\/cadastro$/, ({ corpo }) => {
            const nome = String(corpo.nome || '').trim();
            const usuario = normalizarUsuario(corpo.usuario);
            if (nome.length < 2) throw new ErroApi(400, 'Informe um nome válido.');
            if (!/^[a-z0-9._-]{3,30}$/.test(usuario)) {
                throw new ErroApi(400, 'O usuário deve ter de 3 a 30 caracteres: letras, números, ponto, hífen ou sublinhado.');
            }
            validarSenha(corpo.senha);
            if (buscarPorLogin(usuario)) throw new ErroApi(409, 'Este nome de usuário já está cadastrado.');
            const id = banco.inserir('usuarios', {
                nome,
                usuario,
                ...gerarCredenciais(corpo.senha),
                perfil: 'membro',
                status: 'pendente',
                criadoEm: new Date().toISOString()
            });
            return { id, nome, usuario, perfil: 'membro', status: 'pendente' };
        }],

        ['GET', /^\/api\/usuarios$/, ({ req }) => {
            exigirAdmin(req);
            return banco.listar('usuarios').map(usuarioPublico);
        }],

        ['POST', /^\/api\/usuarios\/(\d+)\/(aprovar|bloquear)$/, ({ req, params }) => {
            exigirAdmin(req);
            const [id, acao] = params;
            const usuario = banco.buscar('usuarios', id);
            if (!usuario) throw new ErroApi(404, 'Usuário não encontrado.');
            if (usuario.perfil !== 'membro') {
                throw new ErroApi(400, acao === 'aprovar'
                    ? 'Somente contas de membros podem ser aprovadas.'
                    : 'Esta operação permite bloquear somente membros.');
            }
            const atualizado = { ...usuario };
            if (acao === 'aprovar') {
                if (usuario.status !== 'pendente') throw new ErroApi(400, 'Somente cadastros pendentes podem ser aprovados.');
                atualizado.status = 'ativo';
                atualizado.aprovadoEm = new Date().toISOString();
            } else {
                if (usuario.status === 'bloqueado') throw new ErroApi(400, 'Este usuário já está bloqueado.');
                atualizado.status = 'bloqueado';
                atualizado.bloqueadoEm = new Date().toISOString();
            }
            banco.atualizar('usuarios', atualizado);
            return usuarioPublico(atualizado);
        }],

        ['GET', /^\/api\/dados\/(\w+)$/, ({ req, params }) => {
            exigirLogin(req);
            return banco.listar(nomeStore(params[0]));
        }],

        ['POST', /^\/api\/dados\/(\w+)$/, ({ req, params, corpo }) => {
            exigirAdmin(req);
            const { id, ...registro } = corpo || {};
            return { id: banco.inserir(nomeStore(params[0]), registro) };
        }],

        ['PUT', /^\/api\/dados\/(\w+)$/, ({ req, params, corpo }) => {
            exigirAdmin(req);
            exigirConfirmacao(req);
            if (!corpo || typeof corpo !== 'object') throw new ErroApi(400, 'Registro inválido.');
            return { id: banco.atualizar(nomeStore(params[0]), corpo) };
        }],

        ['DELETE', /^\/api\/dados\/(\w+)\/(\d+)$/, ({ req, params }) => {
            exigirAdmin(req);
            exigirConfirmacao(req);
            banco.excluir(nomeStore(params[0]), params[1]);
            return { ok: true };
        }]
    ];

    return async function tratarApi(req, res) {
        const url = req.url.split('?')[0];
        try {
            const rota = rotas.find(([metodo, padrao]) => metodo === req.method && padrao.test(url));
            if (!rota) throw new ErroApi(404, 'Rota da API não encontrada.');
            const params = url.match(rota[1]).slice(1);
            const corpo = ['POST', 'PUT'].includes(req.method) ? await lerCorpo(req) : null;
            responder(res, 200, await rota[2]({ req, params, corpo: corpo || {} }));
        } catch (erro) {
            if (!(erro instanceof ErroApi)) console.error(erro);
            responder(res, erro.status || 500, { erro: erro instanceof ErroApi ? erro.message : 'Erro no servidor.' });
        }
    };
}

function responder(res, status, corpo) {
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify(corpo));
}

function lerCorpo(req) {
    return new Promise((resolve, reject) => {
        let tamanho = 0;
        const partes = [];
        req.on('data', parte => {
            tamanho += parte.length;
            if (tamanho > LIMITE_CORPO) {
                reject(new ErroApi(413, 'Envio grande demais.'));
                req.destroy();
                return;
            }
            partes.push(parte);
        });
        req.on('end', () => {
            if (!partes.length) return resolve({});
            try {
                resolve(JSON.parse(Buffer.concat(partes).toString('utf8')));
            } catch {
                reject(new ErroApi(400, 'JSON inválido.'));
            }
        });
        req.on('error', reject);
    });
}

function normalizarUsuario(usuario) {
    return String(usuario || '').trim().toLowerCase();
}

function validarSenha(senha) {
    if (typeof senha !== 'string' || senha.length < TAMANHO_MINIMO_SENHA) {
        throw new ErroApi(400, 'A senha deve ter pelo menos 8 caracteres.');
    }
}

// Mesmo formato (PBKDF2-SHA256, 310 mil iterações, base64) que a versão
// anterior usava no navegador, para que as senhas migradas continuem valendo.
function gerarCredenciais(senha) {
    const salt = crypto.randomBytes(16);
    const hash = crypto.pbkdf2Sync(senha, salt, ITERACOES_PBKDF2, 32, 'sha256');
    return { salt: salt.toString('base64'), senhaHash: hash.toString('base64') };
}

function verificarSenha(senha, usuario) {
    if (!usuario?.salt || !usuario?.senhaHash) return false;
    const calculado = crypto.pbkdf2Sync(senha, Buffer.from(usuario.salt, 'base64'), ITERACOES_PBKDF2, 32, 'sha256');
    const armazenado = Buffer.from(usuario.senhaHash, 'base64');
    return calculado.length === armazenado.length && crypto.timingSafeEqual(calculado, armazenado);
}

function comparar(a, b) {
    const ha = crypto.createHash('sha256').update(a).digest();
    const hb = crypto.createHash('sha256').update(b).digest();
    return crypto.timingSafeEqual(ha, hb);
}
