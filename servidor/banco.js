// Banco de dados compartilhado do sistema, guardado em um arquivo JSON no
// computador que roda o servidor. Todos os aparelhos leem e gravam aqui.
import fs from 'fs';
import path from 'path';

export const STORES = [
    'entradas',
    'saidas',
    'insumos',
    'fornecedores',
    'doadores',
    'destinos',
    'beneficiados',
    'fichasTecnicas',
    'cardapios',
    'usuarios'
];

const FORNECEDORES_INICIAIS = [
    { nome: 'COOPERFAMILIA', cnpj: '09.263.339/0001-55' },
    { nome: 'COOP OURO DO SUL', cnpj: '91.360.420/0001-34' },
    { nome: 'COOP SERTAO SANTANA', cnpj: '14.782.568/0001-16' },
    { nome: 'COOPAT', cnpj: '', observacao: 'CNPJ nao encontrado com esse nome exato' },
    { nome: 'FIOCRUZ', cnpj: '33.781.055/0001-35' },
    { nome: 'COOP SUINO CAI', cnpj: '91.360.420/0001-34' },
    { nome: 'MESA BRASIL', cnpj: '', observacao: 'Possui varios CNPJs conforme a unidade/regiao' },
    { nome: 'COOP MISTA ORIGEM CAMPONESA', cnpj: '', observacao: 'CNPJ nao encontrado com esse nome exato' }
].map(item => ({ email: '', telefone: '', ...item }));

const DESTINOS_INICIAIS = [
    { nome: 'CSA' },
    { nome: 'MARISTAS' },
    { nome: 'LAMI' },
    { nome: 'BOM FIM' },
    { nome: 'OCMT' },
    { nome: 'OPSM' }
];

export class Banco {
    constructor(arquivo) {
        this.arquivo = arquivo;
        this.dados = this.carregar();
    }

    carregar() {
        if (fs.existsSync(this.arquivo)) {
            const conteudo = JSON.parse(fs.readFileSync(this.arquivo, 'utf8'));
            for (const store of STORES) {
                conteudo.stores[store] ??= [];
                conteudo.seq[store] ??= maiorId(conteudo.stores[store]);
            }
            return conteudo;
        }

        const dados = { versao: 1, stores: {}, seq: {} };
        for (const store of STORES) {
            dados.stores[store] = [];
            dados.seq[store] = 0;
        }
        this.dados = dados;
        FORNECEDORES_INICIAIS.forEach(item => this.inserir('fornecedores', item, false));
        DESTINOS_INICIAIS.forEach(item => this.inserir('destinos', item, false));
        fs.mkdirSync(path.dirname(this.arquivo), { recursive: true });
        this.salvar();
        return dados;
    }

    // Grava em um arquivo temporário e renomeia, para não corromper o banco
    // se o computador desligar no meio da gravação. Guarda a versão anterior
    // como .bak.
    salvar() {
        const temporario = `${this.arquivo}.tmp`;
        fs.writeFileSync(temporario, JSON.stringify(this.dados));
        if (fs.existsSync(this.arquivo)) {
            fs.copyFileSync(this.arquivo, `${this.arquivo}.bak`);
        }
        fs.renameSync(temporario, this.arquivo);
    }

    listar(store) {
        return structuredClone(this.dados.stores[store]);
    }

    buscar(store, id) {
        return this.dados.stores[store].find(item => Number(item.id) === Number(id)) || null;
    }

    inserir(store, registro, gravar = true) {
        const id = ++this.dados.seq[store];
        this.dados.stores[store].push({ ...registro, id });
        if (gravar) this.salvar();
        return id;
    }

    atualizar(store, registro) {
        const id = Number(registro.id);
        if (!Number.isFinite(id)) {
            return this.inserir(store, registro);
        }
        const lista = this.dados.stores[store];
        const indice = lista.findIndex(item => Number(item.id) === id);
        if (indice === -1) {
            lista.push({ ...registro, id });
        } else {
            lista[indice] = { ...registro, id };
        }
        this.dados.seq[store] = Math.max(this.dados.seq[store], id);
        this.salvar();
        return id;
    }

    excluir(store, id) {
        const lista = this.dados.stores[store];
        const indice = lista.findIndex(item => Number(item.id) === Number(id));
        if (indice !== -1) {
            lista.splice(indice, 1);
            this.salvar();
        }
    }

    // Substitui tudo pelos dados que estavam no navegador (migração única).
    substituirTudo(stores) {
        for (const store of STORES) {
            const lista = Array.isArray(stores[store]) ? stores[store] : null;
            if (!lista) continue;
            this.dados.stores[store] = lista
                .filter(item => item && Number.isFinite(Number(item.id)))
                .map(item => ({ ...item, id: Number(item.id) }));
            this.dados.seq[store] = maiorId(this.dados.stores[store]);
        }
        this.salvar();
    }
}

function maiorId(lista) {
    return lista.reduce((maior, item) => Math.max(maior, Number(item.id) || 0), 0);
}
