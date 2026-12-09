document.addEventListener("DOMContentLoaded", () => {

    const sidebar = document.querySelector(".sidebar");

    if (!sidebar) return;

    const nav = sidebar.querySelector("nav");

    if (!nav) return;

    // PADRONIZAR MENU DE TODAS AS PÁGINAS

    const paginas = [

        {
            arquivo: "dashboard.html",
            nome: "Visão geral"
        },

        {
            arquivo: "estoque.html",
            nome: "Estoque"
        },

        {
            arquivo: "vendas.html",
            nome: "Vendas diárias"
        },

        {
            arquivo: "historico.html",
            nome: "Histórico de vendas"
        },

        {
            arquivo: "manutencao.html",
            nome: "Manutenção"
        },

        {
            arquivo: "configuracoes.html",
            nome: "Configurações"
        }

    ];

    const paginaAtual = window.location.pathname
        .split("/")
        .pop();

    nav.replaceChildren();

    paginas.forEach(pagina => {

        const link = document.createElement("a");

        link.href = pagina.arquivo;

        link.textContent = pagina.nome;

        if (paginaAtual === pagina.arquivo) {

            link.classList.add("active");

            link.setAttribute(
                "aria-current", "page"
            );

        }

        nav.appendChild(link);

    });

    // CRIAR BARRA SUPERIOR MOBILE

    const barra = document.createElement("header");

    barra.className = "mobile-header";

    const logo = document.createElement("img");

    logo.src = "assets/logo.png";

    logo.alt = "Real Apple";

    logo.className = "mobile-logo";

    // BOTÃO HAMBÚRGUER

    const botao = document.createElement("button");

    botao.type = "button";

    botao.className = "menu-hamburguer";

    botao.setAttribute(
        "aria-label", "Abrir menu"
    );

    botao.setAttribute(
        "aria-expanded", "false"
    );

    sidebar.id = sidebar.id || "menu-lateral";

    botao.setAttribute(
        "aria-controls", sidebar.id
    );

    for (let i = 0; i < 3; i++) {

        botao.appendChild(
            document.createElement("span")
        );

    }

    barra.append(logo, botao);

    document.body.prepend(barra);

    // FUNDO ESCURO ATRÁS DO MENU

    const overlay = document.createElement("div");

    overlay.className = "menu-overlay";

    overlay.setAttribute("aria-hidden", "true");

    document.body.appendChild(overlay);

    const mobile = window.matchMedia(
        "(max-width: 700px)"
    );

    let aberto = false;

    // ABRIR E FECHAR MENU

    function atualizarMenu(abrir) {

        aberto = abrir && mobile.matches;

        if (
            !aberto &&
            mobile.matches &&
            sidebar.contains(document.activeElement)
        ) {

            botao.focus();

        }

        sidebar.classList.toggle(
            "menu-aberto", aberto
        );

        botao.classList.toggle(
            "ativo", aberto
        );

        overlay.classList.toggle(
            "ativo", aberto
        );

        document.body.classList.toggle(
            "menu-mobile-aberto", aberto
        );

        botao.setAttribute(
            "aria-expanded",
            String(aberto)
        );

        botao.setAttribute(
            "aria-label",
            aberto ? "Fechar menu" : "Abrir menu"
        );

        sidebar.inert =
            mobile.matches && !aberto;

        if (aberto) {

            nav.querySelector("a.active, a")?.focus();

        }

    }

    botao.addEventListener("click", () => {

        atualizarMenu(!aberto);

    });

    overlay.addEventListener("click", () => {

        atualizarMenu(false);

    });

    sidebar.querySelectorAll("a").forEach(link => {

        link.addEventListener("click", () => {

            atualizarMenu(false);

        });

    });

    document.addEventListener("keydown", event => {

        if (event.key === "Escape" && aberto) {

            atualizarMenu(false);

            botao.focus();

        }

    });

    mobile.addEventListener("change", () => {

        atualizarMenu(false);

    });

    document.body.classList.add("menu-pronto");

    atualizarMenu(false);

});