const $ = id => document.getElementById(id);

const modal = $("modal-venda");
const form = $("form-venda");

let estoque = [];
let vendas = [];
let vendedores = [];
let salvando = false;
let abrindo = false;
let erroVendas = "";

const formas = [
    "Pix",
    "Dinheiro",
    "Crédito",
    "Débito"
];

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

// CARREGAR ESTOQUE

async function carregarEstoque() {

    const { data, error } = await db
        .from("estoque")
        .select("*")
        .eq("status", "disponivel")
        .order("modelo");

    if (error) throw error;

    estoque = data || [];

}

// CARREGAR VENDEDORES ATIVOS

async function carregarVendedores() {

    const { data, error } = await db
        .from("vendedores")
        .select("id, nome, ativo")
        .eq("ativo", true)
        .order("nome");

    if (error) throw error;

    vendedores = data || [];

    const select = $("vendedor");
    const anterior = select.value;

    select.replaceChildren(
        new Option("Selecione o vendedor", "")
    );

    vendedores.forEach(vendedor => {

        select.add(
            new Option(vendedor.nome, vendedor.id)
        );

    });

    select.value = anterior;

    if (!select.value) select.value = "";

    $("aviso-vendedor").hidden =
        vendedores.length > 0;

}

// CARREGAR VENDAS DO DIA

async function carregarVendas() {

    try {

        const partes = new Intl.DateTimeFormat("en-CA", {
            timeZone: "America/Sao_Paulo",
            year: "numeric",
            month: "2-digit",
            day: "2-digit"
        }).formatToParts(new Date());

        const obter = tipo =>
            partes.find(p => p.type === tipo).value;

        const hoje =
            `${obter("year")}-${obter("month")}-${obter("day")}`;

        const inicio = new Date(
            hoje + "T00:00:00-03:00"
        );

        const fim = new Date(
            inicio.getTime() + 86400000
        );

        let registros = [];
        let pagina = 0;
        const limite = 500;

        while (true) {

            const { data, error } = await db
                .from("vendas")
                .select("*")
                .gte("data", inicio.toISOString())
                .lt("data", fim.toISOString())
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

        erroVendas = "";

    } catch (error) {

        console.error(error);

        erroVendas = "Não foi possível carregar as vendas.";

    }

    renderizarVendas();

}

// VERIFICAR CATEGORIA

function vendaDeAparelho() {

    return ["lacrado", "seminovo"].includes(
        $("categoria-venda").value
    );

}

// ATUALIZAR CAMPOS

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

    const anterior = select.value;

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

            item.bateria !== null
                ? item.bateria + "%"
                : "",

            item.imei
                ? "IMEI: " + item.imei
                : ""

        ].filter(Boolean).join(" - ");

        select.add(
            new Option(descricao, item.id)
        );

    });

    select.value = anterior;

    if (!select.value) select.value = "";

    atualizarTotal();

}

// CALCULAR TOTAL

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

// ABRIR NOVA VENDA

async function abrirVenda(aparelhoId = null) {

    if (salvando || abrindo) return;

    abrindo = true;

    $("nova-venda").disabled = true;

    try {

        await Promise.all([
            carregarEstoque(),
            carregarVendedores()
        ]);

        if (vendedores.length === 0) {

            alert(
                "Cadastre um vendedor ativo nas Configurações."
            );

            return;

        }

        form.reset();

        $("campos-misto").hidden = true;

        if (aparelhoId) {

            const aparelho = estoque.find(
                item => item.id === aparelhoId
            );

            if (!aparelho) {

                alert("Este aparelho não está mais disponível.");

                return;

            }

            $("categoria-venda").value = aparelho.tipo;

            atualizarCampos();

            $("aparelho-venda").value = aparelho.id;

        } else {

            atualizarCampos();

        }

        modal.showModal();

    } catch (error) {

        console.error(error);

        alert("Não foi possível carregar os dados da venda.");

    } finally {

        abrindo = false;

        $("nova-venda").disabled = false;

    }

}

$("nova-venda").addEventListener("click", () => {

    abrirVenda();

});

$("fechar-venda").addEventListener("click", () => {

    if (!salvando) modal.close();

});

modal.addEventListener("cancel", event => {

    if (salvando) event.preventDefault();

});

// REGISTRAR VENDA ONLINE

form.addEventListener("submit", async event => {

    event.preventDefault();

    if (salvando) return;

    const categoria = $("categoria-venda").value;

    const vendedorId = $("vendedor").value;

    const pagamento = $("pagamento").value;

    const quantidade = Number($("quantidade").value);

    const valorUnitario = emCentavos(
        $("valor-venda").value
    );

    const total = quantidade * valorUnitario;

    if (!vendedorId ||
        !Number.isInteger(quantidade) ||
        quantidade < 1 ||
        !Number.isSafeInteger(total) ||
        total <= 0 ||
        valorUnitario <= 0) {

        alert("Confira os dados da venda.");

        return;

    }

    if (![...formas, "Misto"].includes(pagamento)) {

        alert("Selecione uma forma de pagamento.");

        return;

    }

    let produto = $("produto").value.trim();

    let aparelhoId = null;

    if (vendaDeAparelho()) {

        const aparelho = estoque.find(item =>
            item.id === $("aparelho-venda").value &&
            item.tipo === categoria
        );

        if (!aparelho || quantidade !== 1) {

            alert("Selecione um aparelho disponível.");

            return;

        }

        aparelhoId = aparelho.id;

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

        const valores = Object.values(pagamentos);

        if (valores.some(valor =>
            !Number.isSafeInteger(valor) || valor < 0
        )) {

            alert("Informe valores de pagamento válidos.");

            return;

        }

        const soma = valores.reduce(
            (a, b) => a + b, 0
        );

        if (soma !== total) {

            alert(
                "A soma dos pagamentos deve ser igual ao total da venda."
            );

            return;

        }

        if (valores.filter(valor => valor > 0).length < 2) {

            alert(
                "O pagamento misto precisa de pelo menos duas formas de pagamento."
            );

            return;

        }

    } else {

        pagamentos[pagamento] = total;

    }

    const botao = form.querySelector('button[type="submit"]');

    const textoOriginal = botao.textContent;

    salvando = true;

    botao.disabled = true;

    botao.textContent = "Registrando venda...";

    try {

        const { data, error } = await db.rpc(
            "registrar_venda",
            {

                p_vendedor_id: vendedorId,

                p_categoria: categoria,

                p_produto: produto,

                p_quantidade: quantidade,

                p_valor_unitario: valorUnitario / 100,

                p_pagamento: pagamento,

                p_pix: pagamentos.Pix / 100,

                p_dinheiro: pagamentos.Dinheiro / 100,

                p_credito: pagamentos.Crédito / 100,

                p_debito: pagamentos.Débito / 100,

                p_aparelho_id: aparelhoId,

                p_observacoes:
                    $("observacao-venda").value.trim() || null

            }
        );

        if (error) throw error;

        modal.close();

        form.reset();

        alert("Venda registrada com sucesso!");

        await carregarVendas();

        try {

            await carregarEstoque();

        } catch (error) {

            console.error(error);

        }

    } catch (error) {

        console.error(error);

        alert(
            "Não foi possível confirmar a venda. " +
            "Confira as vendas registradas antes de tentar novamente.\n\n" +
            (error.message || "")
        );

        await carregarVendas();

        try {

            await carregarEstoque();

            atualizarCampos();

        } catch (erro) {

            console.error(erro);

        }

    } finally {

        salvando = false;

        botao.disabled = false;

        botao.textContent = textoOriginal;

    }

});

// RENDERIZAR VENDAS DIÁRIAS

function renderizarVendas() {

    const tabela = $("tabela-vendas");

    const resumo = $("resumo-pagamentos");

    tabela.replaceChildren();

    resumo.replaceChildren();

    if (erroVendas) {

        $("total-dia").textContent = "—";
        $("quantidade-vendas").textContent = "—";
        $("aparelhos-vendidos").textContent = "—";
        $("outras-vendas").textContent = "—";

        const celula = tabela.insertRow().insertCell();

        celula.colSpan = 6;
        celula.className = "empty-state";
        celula.textContent = erroVendas;

        return;

    }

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

    $("outras-vendas").textContent =
        vendasHoje.length - aparelhos;

    formas.forEach(forma => {

        const valor = vendasHoje.reduce(
            (soma, venda) =>
                soma + emCentavos(venda.pagamentos?.[forma] || 0),
            0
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

    if (vendasHoje.length === 0) {

        const celula = tabela.insertRow().insertCell();

        celula.colSpan = 6;

        celula.className = "empty-state";

        celula.textContent = "Nenhuma venda registrada hoje.";

        return;

    }

    vendasHoje.forEach(venda => {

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

// INICIAR PÁGINA

async function iniciarVendas() {

    $("nova-venda").disabled = true;

    const { data, error } = await db.auth.getUser();

    if (error || !data.user) return;

    const acesso = await db.rpc("usuario_autorizado");

    if (acesso.error || acesso.data !== true) return;

    await carregarVendas();

    $("nova-venda").disabled = false;

    const parametros = new URLSearchParams(
        window.location.search
    );

    const aparelhoId = parametros.get("aparelho");

    if (aparelhoId) {

        await abrirVenda(aparelhoId);

        window.history.replaceState(
            {}, "", "vendas.html"
        );

    }

    window.addEventListener("focus", carregarVendas);

    setInterval(carregarVendas, 30000);

}

iniciarVendas();