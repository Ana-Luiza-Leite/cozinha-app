import { initDB } from './db.js';
import { renderRoute } from './router.js';

// Gravações bloqueadas pela checagem de perfil (db.js) chegam aqui quando a
// tela não trata o erro. Sem isso o botão parecia não fazer nada.
window.addEventListener('unhandledrejection', (event) => {
    const mensagem = event.reason?.message || '';
    if (mensagem.startsWith('Somente administradores') || mensagem.includes('confirmação administrativa inválida')) {
        event.preventDefault();
        alert(mensagem);
    }
});

initDB()
    .then(() => {
        renderRoute();
        window.addEventListener('hashchange', renderRoute);
    })
    .catch((error) => {
        console.error("Erro ao inicializar o banco", error);
        document.getElementById("app").innerHTML = `
            <div class="alert alert-danger">
                Não foi possível conectar ao servidor da cozinha.
                Confira se o servidor está ligado (npm start) e se este aparelho está na mesma rede.
            </div>
        `;
    });
