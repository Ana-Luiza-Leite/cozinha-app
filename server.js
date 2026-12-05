import http from 'http';
import fs from 'fs';
import path from 'path';
import os from 'os';
import { fileURLToPath } from 'url';
import { Banco } from './servidor/banco.js';
import { criarApi } from './servidor/api.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;

// Os dados de todos os aparelhos ficam neste arquivo, no computador que roda
// o servidor. Faça cópia dele para ter backup.
const ARQUIVO_DADOS = process.env.ARQUIVO_DADOS || path.join(__dirname, 'dados', 'cozinha.json');
const banco = new Banco(ARQUIVO_DADOS);
const tratarApi = criarApi(banco);

// Só estes arquivos e pastas são entregues ao navegador. O resto (dados,
// código do servidor, .git) fica inacessível pela rede.
const ARQUIVOS_PUBLICOS = new Set(['/index.html', '/abrir.html', '/manifest.json', '/service-worker.js']);
const PASTAS_PUBLICAS = ['/assets/'];

const mimeTypes = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.wav': 'audio/wav',
  '.mp4': 'video/mp4',
  '.woff': 'application/font-woff',
  '.ttf': 'application/font-ttf',
  '.eot': 'application/vnd.ms-fontobject',
  '.otf': 'application/font-otf',
  '.wasm': 'application/wasm'
};

const server = http.createServer((req, res) => {
  console.log(`${req.method} ${req.url}`);

  if (req.url.startsWith('/api/')) {
    tratarApi(req, res);
    return;
  }

  let requestPath = req.url.split('?')[0];
  if (requestPath === '/') requestPath = '/index.html';

  let filePath;
  try {
    filePath = path.join(__dirname, decodeURIComponent(requestPath));
  } catch (error) {
    res.writeHead(400, { 'Content-Type': 'text/plain' });
    res.end('Caminho invalido');
    return;
  }

  const realPath = path.resolve(filePath);
  const relativo = '/' + path.relative(__dirname, realPath).split(path.sep).join('/');
  const publico = ARQUIVOS_PUBLICOS.has(relativo) || PASTAS_PUBLICAS.some(pasta => relativo.startsWith(pasta));
  if (!publico && !path.extname(realPath)) {
    serveIndex(res);
    return;
  }

  if (!realPath.startsWith(path.resolve(__dirname)) || !publico) {
    res.writeHead(403, { 'Content-Type': 'text/plain' });
    res.end('Acesso negado');
    return;
  }

  const ext = path.extname(filePath).toLowerCase();

  fs.readFile(filePath, (err, content) => {
    if (err) {
      if (err.code === 'ENOENT' && !ext) {
        serveIndex(res);
        return;
      }

      if (err.code === 'ENOENT') {
        res.writeHead(404, { 'Content-Type': 'text/plain' });
        res.end(`Arquivo nao encontrado: ${req.url}`);
        console.error(`404: ${req.url}`);
        return;
      }

      res.writeHead(500);
      res.end('Erro no servidor');
      console.error(err);
      return;
    }

    const contentType = mimeTypes[ext] || 'application/octet-stream';
    res.writeHead(200, { 'Content-Type': contentType });
    res.end(content);
  });
});

function serveIndex(res) {
  fs.readFile(path.join(__dirname, 'index.html'), (err, content) => {
    if (err) {
      res.writeHead(500);
      res.end('Erro no servidor');
      console.error(err);
      return;
    }

    res.writeHead(200, { 'Content-Type': 'text/html' });
    res.end(content);
  });
}

function enderecosNaRede() {
  return Object.values(os.networkInterfaces())
    .flat()
    .filter(item => item && item.family === 'IPv4' && !item.internal)
    .map(item => `http://${item.address}:${PORT}`);
}

server.listen(PORT, '0.0.0.0', () => {
  const rede = enderecosNaRede();
  console.log(`
    Cozinha Inteligente esta pronta!

    Neste computador:      http://localhost:${PORT}
    Outros aparelhos na mesma rede Wi-Fi:
${rede.length ? rede.map(e => `      ${e}`).join('\n') : '      (nenhuma rede encontrada)'}

    Dados salvos em: ${ARQUIVO_DADOS}
    Pressione Ctrl+C para parar o servidor
  `);
});
