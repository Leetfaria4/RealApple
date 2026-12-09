const loginForm = document.getElementById("login-form");
const loginMessage = document.getElementById("login-message");

async function verificarAcesso() {

    const { data, error } = await db.rpc(
        "usuario_autorizado"
    );

    return !error && data === true;

}

loginForm.addEventListener("submit", async event => {

    event.preventDefault();

    const email = document.getElementById("email").value.trim();
    const senha = document.getElementById("senha").value;
    const botao = loginForm.querySelector("button");

    botao.disabled = true;
    botao.textContent = "Entrando...";

    loginMessage.textContent = "";

    try {

        const { error } = await db.auth.signInWithPassword({
            email: email,
            password: senha
        });

        if (error) {
            loginMessage.textContent = "E-mail ou senha incorretos.";
            return;
        }

        const autorizado = await verificarAcesso();

        if (!autorizado) {

            await db.auth.signOut();

            loginMessage.textContent = "Usuário sem autorização.";
            return;

        }

        window.location.replace("dashboard.html");

    } catch (error) {

        loginMessage.textContent =
            "Não foi possível conectar. Tente novamente.";

    } finally {

        botao.disabled = false;
        botao.textContent = "Entrar";

    }

});