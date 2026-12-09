document.documentElement.style.visibility = "hidden";

async function protegerPagina() {

    try {

        const { data, error } = await db.auth.getUser();

        if (error || !data.user) {
            window.location.replace("index.html");
            return;
        }

        const { data: autorizado, error: erroAcesso } =
            await db.rpc("usuario_autorizado");

        if (erroAcesso || autorizado !== true) {

            await db.auth.signOut();

            window.location.replace("index.html");
            return;

        }

        document.documentElement.style.visibility = "visible";

    } catch (error) {

        window.location.replace("index.html");

    }

}

async function sair(event) {

    event.preventDefault();

    const { error } = await db.auth.signOut();

    if (error) {
        alert("Não foi possível sair. Tente novamente.");
        return;
    }

    window.location.replace("index.html");

}

document.querySelectorAll(".logout").forEach(link => {
    link.addEventListener("click", sair);
});

protegerPagina();