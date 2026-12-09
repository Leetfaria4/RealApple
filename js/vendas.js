const $ = id => document.getElementById(id);

const modal = $("modal-venda");
const form = $("form-venda");

let estoque = JSON.parse(
    localStorage.getItem("realAppleEstoque") || "[]"
);

let vendas = JSON.parse(
    localStorage.getItem("realAppleVendas") || "[]"
);

const moeda = valor => Number(valor).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL"
});

function dataBrasil(data) {
    return new Date(data).toLocaleDateString("pt-BR", {
        timeZone: "America/Sao_Paulo"
    });
}

function emCentavos(valor) {
    return Math.round(Number(valor) * 100);
}

function vendaDeAparelho() {
    return ["lacrado", "seminovo"].includes(
        $("categoria-venda").value
    );
}

function atualizarCampos() {

    const aparelho = vendaDeAparelho();

    $("campo-produto").hidden = aparelho;
    $("campo-aparelho").hidden = !aparelho;

    $("produto").required = !aparelho;
    $("aparelho-venda").required = aparelho;

    $("quantidade").readOnly = aparelho;

    if (aparelho) {
        $("quantidade").value = 1;
    }

    const select = $("aparelho-venda");

    select.replaceChildren(
        new Option("Selecione um aparelho", "")
    );

    estoque.filter(item =>
        item.tipo === $("categoria-venda").value
    ).forEach(item => {

        const descricao = [
            item.modelo,
            item.armazenamento,
            item.cor,
            item.bateria ? item.bateria + "%" : "",
            item.imei ? "IMEI: " + item.imei : ""
        ].filter(Boolean).join(" - ");

        select.add(new Option(descricao, item.id));

    });

    atualizarTotal();
}

function atualizarTotal() {

    const quantidade = Number($("quantidade").value);
    const valor = emCentavos($("valor-venda").value);

    $("preview-total").textContent =
        moeda((quantidade * valor) / 100);
}

$("categoria-venda").addEventListener(
    "change", atualizarCampos
);

$("quantidade").addEventListener(
    "input", atualizarTotal
);

$("valor-venda").addEventListener(
    "input", atualizarTotal
);

$("pagamento").addEventListener("change", () => {

    $("campos-misto").hidden =
        $("pagamento").value !== "Misto";

});

$("nova-venda").addEventListener("click", () => {

    form.reset();

    $("campos-misto").hidden = true;

    atualizarCampos();
    modal.showModal();

});

$("fechar-venda").addEventListener(
    "click", () => modal.close()
);

form.addEventListener("submit", event => {

    event.preventDefault();

    const categoria = $("categoria-venda").value;
    const vendedor = $("vendedor").value.trim();
    const pagamento = $("pagamento").value;

    const quantidade = Number($("quantidade").value);
    const valorUnitario = emCentavos($("valor-venda").value);
    const total = quantidade * valorUnitario;

    if (!vendedor || !Number.isInteger(quantidade) ||
        quantidade < 1 || total <= 0) {

        alert("Confira os dados da venda.");
        return;
    }

    let produto = $("produto").value.trim();
    let aparelho = null;

    // Recarrega os dados antes de registrar a venda.
    estoque = JSON.parse(
        localStorage.getItem("realAppleEstoque") || "[]"
    );

    vendas = JSON.parse(
        localStorage.getItem("realAppleVendas") || "[]"
    );

    if (vendaDeAparelho()) {

        aparelho = estoque.find(item =>
            item.id === $("aparelho-venda").value &&
            item.tipo === categoria
        );

        if (!aparelho || quantidade !== 1) {
            alert("Aparelho indisponível.");
            return;
        }

        produto = [
            aparelho.modelo,
            aparelho.armazenamento,
            aparelho.cor
        ].join(" - ");
    }

    if (!produto) {
        alert("Informe o produto.");
        return;
    }

    let pagamentos = {
        Pix: 0,
        Dinheiro: 0,
        Crédito: 0,
        Débito: 0
    };

    if (pagamento === "Misto") {

        pagamentos = {
            Pix: emCentavos($("misto-pix").value),
            Dinheiro: emCentavos($("misto-dinheiro").value),
            Crédito: emCentavos($("misto-credito").value),
            Débito: emCentavos($("misto-debito").value)
        };

        const soma = Object.values(pagamentos)
            .reduce((a, b) => a + b, 0);

        if (soma !== total) {
            alert("A soma dos pagamentos deve ser igual ao total da venda.");
            return;
        }

    } else {

        pagamentos[pagamento] = total;

    }

    const venda = {
        id: crypto.randomUUID(),
        produto,
        categoria,
        vendedor,
        quantidade,
        valorUnitario: valorUnitario / 100,
        total: total / 100,
        pagamento,
        pagamentos: Object.fromEntries(
            Object.entries(pagamentos).map(
                ([chave, valor]) => [chave, valor / 100]
            )
        ),
        observacoes: $("observacao-venda").value.trim(),
        data: new Date().toISOString(),
        aparelho: aparelho ? { ...aparelho } : null
    };

    vendas.push(venda);

    if (aparelho) {
        estoque = estoque.filter(item =>
            item.id !== aparelho.id
        );
    }

    localStorage.setItem(
        "realAppleVendas",
        JSON.stringify(vendas)
    );

    localStorage.setItem(
        "realAppleEstoque",
        JSON.stringify(estoque)
    );

    modal.close();
    form.reset();

    renderizarVendas();

    alert("Venda registrada com sucesso!");

});

function renderizarVendas() {

    const hoje = dataBrasil(new Date());

    const vendasHoje = vendas.filter(venda =>
        dataBrasil(venda.data) === hoje
    );

    const total = vendasHoje.reduce(
        (soma, venda) => soma + emCentavos(venda.total), 0
    );

    const aparelhos = vendasHoje.filter(venda =>
        ["lacrado", "seminovo"].includes(venda.categoria)
    ).length;

    $("total-dia").textContent = moeda(total / 100);
    $("quantidade-vendas").textContent = vendasHoje.length;
    $("aparelhos-vendidos").textContent = aparelhos;
    $("outras-vendas").textContent = vendasHoje.length - aparelhos;

    const resumo = $("resumo-pagamentos");
    resumo.replaceChildren();

    ["Pix", "Dinheiro", "Crédito", "Débito"].forEach(forma => {

        const valor = vendasHoje.reduce((soma, venda) =>
            soma + emCentavos(venda.pagamentos?.[forma] || 0), 0
        );

        const card = document.createElement("div");
        card.className = "pagamento-card";

        const titulo = document.createElement("p");
        titulo.textContent = forma;

        const totalPagamento = document.createElement("strong");
        totalPagamento.textContent = moeda(valor / 100);

        card.append(titulo, totalPagamento);
        resumo.appendChild(card);

    });

    const tabela = $("tabela-vendas");
    tabela.replaceChildren();

    if (vendasHoje.length === 0) {

        const celula = tabela.insertRow().insertCell();

        celula.colSpan = 6;
        celula.className = "empty-state";
        celula.textContent = "Nenhuma venda registrada hoje.";

        return;
    }

    [...vendasHoje].reverse().forEach(venda => {

        const linha = tabela.insertRow();

        const horario = new Date(venda.data)
            .toLocaleTimeString("pt-BR", {
                hour: "2-digit",
                minute: "2-digit",
                timeZone: "America/Sao_Paulo"
            });

        const valores = [
            horario,
            venda.produto,
            venda.vendedor,
            venda.quantidade,
            venda.pagamento,
            moeda(venda.total)
        ];

        valores.forEach(valor => {
            linha.insertCell().textContent = valor;
        });

    });
}

// Abre a venda diretamente pelo botão do estoque.

const parametros = new URLSearchParams(window.location.search);
const aparelhoId = parametros.get("aparelho");

if (aparelhoId) {

    const aparelho = estoque.find(item =>
        item.id === aparelhoId
    );

    if (aparelho) {

        $("categoria-venda").value = aparelho.tipo;

        atualizarCampos();

        $("aparelho-venda").value = aparelho.id;

        modal.showModal();

    }

    window.history.replaceState({}, "", "vendas.html");

}

renderizarVendas();

function carregarVendedores() {

    const vendedores = JSON.parse(
        localStorage.getItem("realAppleVendedores") || "[]"
    );

    const ativos = vendedores.filter(
        vendedor => vendedor.ativo
    );

    const select = document.getElementById("vendedor");

    select.replaceChildren(
        new Option("Selecione o vendedor", "")
    );

    ativos.sort((a, b) =>
        a.nome.localeCompare(b.nome, "pt-BR")
    ).forEach(vendedor => {

        select.add(
            new Option(vendedor.nome, vendedor.nome)
        );

    });

    document.getElementById("aviso-vendedor").hidden =
        ativos.length > 0;

}

carregarVendedores();