// Pede a senha de confirmação usada em edições e exclusões.
// A conferência é feita no servidor, que recusa a operação se ela estiver errada.

export async function confirmarAlteracaoAdmin() {
    const senha = window.prompt("Confirmação administrativa:");

    if (senha === null) {
        throw new Error("Operação cancelada.");
    }

    return senha;
}
