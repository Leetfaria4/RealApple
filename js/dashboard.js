const $ = id => document.getElementById(id);

const moeda = valor => Number(valor).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL"
});

function dataBrasil(data) {

    return new Date(data).toLocaleDateString("pt-BR", {
        timeZone: "America/Sao_Paulo"
    });

}

function atualizarDashboard() {

    const estoque = JSON.parse(
        localStorage.getItem("realAppleEstoque") || "[]"
    );

    const vendas = JSON.parse(
        localStorage.getItem("realAppleVendas") || "[]"
    );

    const hoje = dataBrasil(new Date());

    // Data atual

    $("data-atual").textContent =
        new Date().toLocaleDateString("pt-BR", {
            weekday: "long",
            day: "numeric",
            month: "long",
            year: "numeric",
            timeZone: "America/Sao_Paulo"
        });

    // Quantidade de aparelhos disponíveis

    const lacrados = estoque.filter(
        aparelho => aparelho.tipo === "lacrado"
    ).length;

    const seminovos = estoque.filter(
        aparelho => aparelho.tipo === "seminovo"
    ).length;

    // Vendas realizadas hoje

    const vendasHoje = vendas.filter(
        venda => dataBrasil(venda.data) === hoje
    );

    const faturamento = vendasHoje.reduce(
        (total, venda) =>
            total + Math.round(Number(venda.total) * 100), 0
    ) / 100;

    // Atualizar indicadores

    $("total-lacrados").textContent = lacrados;

    $("total-seminovos").textContent = seminovos;

    $("total-vendas").textContent = vendasHoje.length;

    $("faturamento").textContent = moeda(faturamento);

    // Últimas vendas

    const tabela = $("lista-vendas");

    tabela.replaceChildren();

    const ultimasVendas = [...vendas].sort(
        (a, b) => new Date(b.data) - new Date(a.data)
    ).slice(0, 5);

    if (ultimasVendas.length === 0) {

        const celula = tabela.insertRow().insertCell();

        celula.colSpan = 5;
        celula.className = "empty-state";
        celula.textContent = "Nenhuma venda registrada.";

        return;

    }

    ultimasVendas.forEach(venda => {

        const linha = tabela.insertRow();

        const valores = [
            venda.produto,
            venda.vendedor,
            venda.pagamento,
            moeda(venda.total),
            dataBrasil(venda.data)
        ];

        valores.forEach(valor => {
            linha.insertCell().textContent = valor;
        });

    });

}

atualizarDashboard();

// Atualiza quando outra aba altera os dados.

window.addEventListener("storage", atualizarDashboard);

window.addEventListener("focus", atualizarDashboard);

window.addEventListener("pageshow", atualizarDashboard);

// Atualização automática a cada 30 segundos.

setInterval(atualizarDashboard, 30000);