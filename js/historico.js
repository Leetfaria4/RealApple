const $ = id => document.getElementById(id);

let vendas = [];
let carregandoHistorico = false;
let erroHistorico = "";

let vendasFiltradas = [];

const moeda = valor => Number(valor).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL"
});

const categorias = {
    lacrado: "Lacrado",
    seminovo: "Seminovo",
    acessorio: "Acessório",
    servico: "Serviço",
    outros: "Outros"
};

function dataBrasil(data) {

    return new Date(data).toLocaleDateString("pt-BR", {
        timeZone: "America/Sao_Paulo"
    });

}

function dataISO(data) {

    const partes = dataBrasil(data).split("/");

    return `${partes[2]}-${partes[1]}-${partes[0]}`;

}

function horarioBrasil(data) {

    return new Date(data).toLocaleTimeString("pt-BR", {
        hour: "2-digit",
        minute: "2-digit",
        timeZone: "America/Sao_Paulo"
    });

}

function carregarVendedores() {

    const vendedores = [...new Set(
        vendas.map(venda => venda.vendedor).filter(Boolean)
    )].sort((a, b) => a.localeCompare(b, "pt-BR"));

    const select = $("filtro-vendedor");

    select.replaceChildren(
        new Option("Todos", "")
    );

    vendedores.forEach(vendedor => {
        select.add(new Option(vendedor, vendedor));
    });

}

function filtrarVendas() {
    if (carregandoHistorico || erroHistorico) return;
    const inicio = $("data-inicial").value;
    const fim = $("data-final").value;
    const vendedor = $("filtro-vendedor").value;
    const categoria = $("filtro-categoria").value;
    const pagamento = $("filtro-pagamento").value;

    const produto = $("filtro-produto")
        .value.trim().toLowerCase();

    if (inicio && fim && inicio > fim) {
        alert("A data inicial não pode ser maior que a final.");
        return;
    }

    vendasFiltradas = vendas.filter(venda => {

        const dataVenda = dataISO(venda.data);

        if (inicio && dataVenda < inicio) return false;
        if (fim && dataVenda > fim) return false;

        if (vendedor && venda.vendedor !== vendedor) {
            return false;
        }

        if (categoria && venda.categoria !== categoria) {
            return false;
        }

        if (pagamento && venda.pagamento !== pagamento) {

            const incluiPagamento =
                pagamento !== "Misto" &&
                Number(venda.pagamentos?.[pagamento] || 0) > 0;

            if (!incluiPagamento) return false;
        }

        if (produto && !venda.produto.toLowerCase().includes(produto)) {
            return false;
        }

        return true;

    }).sort((a, b) =>
        new Date(b.data) - new Date(a.data)
    );

    renderizarHistorico();

}

function renderizarHistorico() {

    const totalCentavos = vendasFiltradas.reduce(
        (soma, venda) =>
            soma + Math.round(Number(venda.total) * 100), 0
    );

    const total = totalCentavos / 100;

    const quantidade = vendasFiltradas.length;

    const aparelhos = vendasFiltradas.filter(venda =>
        ["lacrado", "seminovo"].includes(venda.categoria)
    ).length;

    $("historico-total").textContent = moeda(total);

    $("historico-quantidade").textContent = quantidade;

    $("historico-aparelhos").textContent = aparelhos;

    $("historico-media").textContent =
        moeda(quantidade ? total / quantidade : 0);

    renderizarPagamentos();

    const tabela = $("historico-body");

    tabela.replaceChildren();

    if (vendasFiltradas.length === 0) {

        const celula = tabela.insertRow().insertCell();

        celula.colSpan = 9;
        celula.className = "empty-state";

        celula.textContent =
            "Nenhuma venda encontrada neste período.";

        return;

    }

    vendasFiltradas.forEach(venda => {

        const linha = tabela.insertRow();

        const valores = [
            dataBrasil(venda.data),
            horarioBrasil(venda.data),
            venda.produto,
            categorias[venda.categoria] || venda.categoria,
            venda.vendedor,
            venda.quantidade,
            venda.pagamento,
            moeda(venda.total),
            venda.observacoes || "—"
        ];

        valores.forEach(valor => {
            linha.insertCell().textContent = valor;
        });

    });

}

function renderizarPagamentos() {

    const container = $("historico-pagamentos");

    container.replaceChildren();

    ["Pix", "Dinheiro", "Crédito", "Débito"].forEach(forma => {

        const total = vendasFiltradas.reduce((soma, venda) => {

            const valor = venda.pagamentos?.[forma] ??
                (venda.pagamento === forma ? venda.total : 0);

            return soma + Math.round(Number(valor) * 100);

        }, 0);

        const card = document.createElement("div");
        card.className = "pagamento-card";

        const titulo = document.createElement("p");
        titulo.textContent = forma;

        const valor = document.createElement("strong");
        valor.textContent = moeda(total / 100);

        card.append(titulo, valor);

        container.appendChild(card);

    });

}

$("filtrar-vendas").addEventListener(
    "click", filtrarVendas
);

$("limpar-filtros").addEventListener("click", () => {

    [
        "data-inicial",
        "data-final",
        "filtro-vendedor",
        "filtro-categoria",
        "filtro-pagamento",
        "filtro-produto"
    ].forEach(id => {
        $(id).value = "";
    });

    filtrarVendas();

});

$("filtro-produto").addEventListener(
    "input", filtrarVendas
);

/* EXPORTAÇÃO PARA EXCEL - CSV */

function escaparCSV(valor) {

    let texto = String(valor ?? "");

    // Impede que textos sejam interpretados como fórmulas.
    if (/^[\s]*[=+\-@]/.test(texto) ||
        /^[\t\r\n]/.test(texto)) {
        texto = "'" + texto;
    }

    return '"' + texto.replace(/"/g, '""') + '"';

}

function valorCSV(valor) {
    return Number(valor || 0).toFixed(2).replace(".", ",");
}

$("exportar-excel").addEventListener("click", () => {

    if (vendasFiltradas.length === 0) {

        alert("Não existem vendas para exportar.");
        return;

    }

    const cabecalho = [
        "Data",
        "Horário",
        "Produto",
        "Categoria",
        "Vendedor",
        "Quantidade",
        "Valor unitário",
        "Valor total",
        "Pagamento",
        "Pix",
        "Dinheiro",
        "Crédito",
        "Débito",
        "Observações"
    ];

    const linhas = vendasFiltradas.map(venda => [

        dataBrasil(venda.data),
        horarioBrasil(venda.data),
        venda.produto,
        categorias[venda.categoria] || venda.categoria,
        venda.vendedor,
        venda.quantidade,
        valorCSV(venda.valorUnitario),
        valorCSV(venda.total),
        venda.pagamento,
        valorCSV(venda.pagamentos?.Pix),
        valorCSV(venda.pagamentos?.Dinheiro),
        valorCSV(venda.pagamentos?.Crédito),
        valorCSV(venda.pagamentos?.Débito),
        venda.observacoes || ""

    ]);

    const csv = [cabecalho, ...linhas]
        .map(linha => linha.map(escaparCSV).join(";"))
        .join("\r\n");

    const arquivo = new Blob(
        ["\uFEFF" + csv],
        { type: "text/csv;charset=utf-8;" }
    );

    const url = URL.createObjectURL(arquivo);

    const link = document.createElement("a");

    link.href = url;

    link.download =
        "Real_Apple_Vendas_" + dataISO(new Date()) + ".csv";

    document.body.appendChild(link);

    link.click();

    link.remove();

    setTimeout(() => URL.revokeObjectURL(url), 1000);

});

// CARREGAR HISTÓRICO ONLINE

async function carregarHistorico() {

    if (carregandoHistorico) return;

    carregandoHistorico = true;

    $("exportar-excel").disabled = true;

    try {

        let registros = [];
        let pagina = 0;

        const limite = 500;

        while (true) {

            const { data, error } = await db
                .from("vendas")
                .select("*")
                .order("data", { ascending: false })
                .order("id", { ascending: false })
                .range(
                    pagina * limite,
                    (pagina + 1) * limite - 1
                );

            if (error) throw error;

            registros.push(...data);

            if (data.length < limite) break;

            pagina++;

        }

        vendas = registros.map(venda => ({

            ...venda,

            valorUnitario: Number(venda.valor_unitario),

            total: Number(venda.total),

            pagamentos: {

                Pix: Number(venda.pix),

                Dinheiro: Number(venda.dinheiro),

                Crédito: Number(venda.credito),

                Débito: Number(venda.debito)

            }

        }));

        const vendedorSelecionado =
            $("filtro-vendedor").value;

        carregarVendedores();

        $("filtro-vendedor").value =
            vendedorSelecionado;

        erroHistorico = "";

        carregandoHistorico = false;

        filtrarVendas();

        $("exportar-excel").disabled = false;

    } catch (error) {

        console.error(error);

        erroHistorico =
            "Não foi possível carregar o histórico.";

        vendas = [];
        vendasFiltradas = [];

        $("historico-total").textContent = "—";
        $("historico-quantidade").textContent = "—";
        $("historico-aparelhos").textContent = "—";
        $("historico-media").textContent = "—";

        $("historico-pagamentos").replaceChildren();

        const tabela = $("historico-body");

        tabela.replaceChildren();

        const celula = tabela.insertRow().insertCell();

        celula.colSpan = 9;

        celula.className = "empty-state";

        celula.textContent = erroHistorico;

    } finally {

        carregandoHistorico = false;

    }

}

// INICIAR HISTÓRICO

async function iniciarHistorico() {

    $("exportar-excel").disabled = true;

    const { data, error } = await db.auth.getUser();

    if (error || !data.user) return;

    const acesso = await db.rpc("usuario_autorizado");

    if (acesso.error || acesso.data !== true) return;

    await carregarHistorico();

    window.addEventListener("focus", carregarHistorico);

    setInterval(carregarHistorico, 30000);

}

iniciarHistorico();