const $ = id => document.getElementById(id);

const modal = $("modal-venda");
const form = $("form-venda");

let estoque = [];
let vendas = [];
let vendedores = [];

let salvando = false;
let abrindo = false;
let carregandoVendas = false;
let erroVendas = "";
let reservaAtual = null;

const formas = [
    "Pix",
    "Dinheiro",
    "Crédito",
    "Débito"
];

const camposEntrada = [
    "entrada-modelo",
    "entrada-armazenamento",
    "entrada-cor",
    "entrada-imei",
    "entrada-bateria",
    "entrada-pecas",
    "entrada-observacoes",
    "valor-entrada"
];

const camposEntradaObrigatorios = [
    "entrada-modelo",
    "entrada-armazenamento",
    "entrada-cor",
    "entrada-imei",
    "valor-entrada"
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

function somenteNumeros(valor) {

    return String(valor || "").replace(/\D/g, "");

}

function vendaDeAparelho() {

    return ["lacrado", "seminovo"].includes(
        $("categoria-venda").value
    );

}

function possuiTroca() {

    return vendaDeAparelho() &&
        $("possui-troca").value === "sim";

}

// CARREGAR ESTOQUE

async function carregarEstoque(aparelhoReservadoId = null) {

    let consulta = db.from("estoque").select("*");

    if (aparelhoReservadoId) {

        consulta = consulta
            .eq("id", aparelhoReservadoId)
            .eq("status", "reservado");

    } else {

        consulta = consulta.eq("status", "disponivel");

    }

    const { data, error } = await consulta.order("modelo");

    if (error) throw error;

    estoque = data || [];

}

// CARREGAR VENDEDORES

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

    if (carregandoVendas) return;

    carregandoVendas = true;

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

            registros.push(...(data || []));

            if (!data || data.length < limite) break;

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

        erroVendas =
            "Não foi possível carregar as vendas.";

    } finally {

        carregandoVendas = false;

    }

    renderizarVendas();

}

// ATUALIZAR CAMPOS DE TROCA

function atualizarTroca() {

    const aparelho = vendaDeAparelho();

    $("campo-troca").hidden = !aparelho;

    if (!aparelho) {

        $("possui-troca").value = "nao";

    }

    const troca = possuiTroca();

    $("campos-troca").hidden = !troca;

    camposEntrada.forEach(id => {

        $(id).disabled = !troca;

        $(id).required =
            troca &&
            camposEntradaObrigatorios.includes(id);

    });

    $("nome-cliente").required = troca;
    $("telefone-cliente").required = troca;
    $("cpf-cliente").required = troca;

    atualizarTotal();

}

// ATUALIZAR CAMPOS DA VENDA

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

            item.bateria != null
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

    atualizarTroca();

}

// CALCULAR VALORES

function calcularValores() {

    const quantidade = Number(
        $("quantidade").value
    );

    const valorUnitario = emCentavos(
        $("valor-venda").value
    );

    const total = quantidade * valorUnitario;

    const entrada = possuiTroca()

        ? emCentavos($("valor-entrada").value)

        : 0;

    const sinal = reservaAtual

        ? emCentavos(reservaAtual.reserva_sinal || 0)

        : 0;

    const tratamentoSinal = reservaAtual

        ? $("tratamento-sinal").value

        : null;

    const sinalAbatido =
        tratamentoSinal === "abatido" ? sinal : 0;

    const sinalDevolvido =
        tratamentoSinal === "devolvido" ? sinal : 0;

    const restante =
        total - entrada - sinalAbatido;

    return {

        quantidade,
        valorUnitario,
        total,
        entrada,
        sinal,
        tratamentoSinal,
        sinalAbatido,
        sinalDevolvido,
        restante

    };

}

// ATUALIZAR RESUMO FINANCEIRO

function atualizarTotal() {

    const valores = calcularValores();

    $("preview-total").textContent =
        moeda(valores.total / 100);

    $("resumo-integral").textContent =
        moeda(valores.total / 100);

    $("linha-resumo-entrada").hidden =
        !possuiTroca();

    $("resumo-entrada").textContent =
        "- " + moeda(valores.entrada / 100);

    $("linha-resumo-sinal").hidden =
        valores.sinalAbatido <= 0;

    $("resumo-sinal").textContent =
        "- " + moeda(valores.sinalAbatido / 100);

    $("linha-resumo-devolucao").hidden =
        valores.sinalDevolvido <= 0;

    $("resumo-devolucao").textContent =
        moeda(valores.sinalDevolvido / 100);

    const restanteValido =
        Number.isSafeInteger(valores.restante) &&
        valores.restante >= 0;

    const textoRestante = restanteValido

        ? moeda(valores.restante / 100)

        : "Confira os valores";

    $("valor-a-cobrar").textContent =
        textoRestante;

    $("valor-a-cobrar").style.color =
        restanteValido ? "#15803d" : "#dc2626";

    if (reservaAtual) {

        $("valor-restante-reserva").textContent =
            textoRestante;

        $("aviso-devolucao-sinal").hidden =
            valores.tratamentoSinal !== "devolvido";

    }

}

// EVENTOS DO FORMULARIO

$("categoria-venda").addEventListener(
    "change", atualizarCampos
);

$("possui-troca").addEventListener(
    "change", atualizarTroca
);

$("quantidade").addEventListener(
    "input", atualizarTotal
);

$("valor-venda").addEventListener(
    "input", atualizarTotal
);

$("valor-entrada").addEventListener(
    "input", atualizarTotal
);

$("tratamento-sinal").addEventListener(
    "change", atualizarTotal
);

$("pagamento").addEventListener("change", () => {

    $("campos-misto").hidden =
        $("pagamento").value !== "Misto";

});

$("entrada-imei").addEventListener("input", event => {

    event.target.value = somenteNumeros(
        event.target.value
    ).slice(0, 15);

});

// IMPEDE QUE O ENTER DO LEITOR DE CODIGO
// CONFIRME A VENDA ACIDENTALMENTE

$("entrada-imei").addEventListener("keydown", event => {

    if (event.key === "Enter") {

        event.preventDefault();

        $("entrada-bateria").focus();

    }

});

// FORMATAR CPF

$("cpf-cliente").addEventListener("input", event => {

    let cpf = somenteNumeros(
        event.target.value
    ).slice(0, 11);

    cpf = cpf.replace(/^(\d{3})(\d)/, "$1.$2");

    cpf = cpf.replace(
        /^(\d{3}\.\d{3})(\d)/,
        "$1.$2"
    );

    cpf = cpf.replace(
        /(\d{3})(\d{1,2})$/,
        "$1-$2"
    );

    event.target.value = cpf;

});

// FORMATAR TELEFONE

$("telefone-cliente").addEventListener("input", event => {

    const numero = somenteNumeros(
        event.target.value
    ).slice(0, 11);

    if (numero.length <= 2) {

        event.target.value = numero;

        return;

    }

    const ddd = numero.slice(0, 2);
    const restante = numero.slice(2);

    const divisao = numero.length === 11 ? 5 : 4;

    event.target.value =

        "(" + ddd + ") " +

        restante.slice(0, divisao) +

        (
            restante.length > divisao
                ? "-" + restante.slice(divisao)
                : ""
        );

});

// LIMPAR FORMULARIO

function limparFormulario() {

    form.reset();

    reservaAtual = null;

    $("campo-reserva").hidden = true;

    $("categoria-venda").disabled = false;

    $("aparelho-venda").disabled = false;

    $("tratamento-sinal").value = "abatido";

    $("aviso-devolucao-sinal").hidden = true;

    $("campos-misto").hidden = true;

    $("possui-troca").value = "nao";

    atualizarCampos();

}

// ABRIR NOVA VENDA

async function abrirVenda(
    aparelhoId = null,
    modoReserva = false
) {

    if (salvando || abrindo || modal.open) return;

    abrindo = true;

    $("nova-venda").disabled = true;

    try {

        await Promise.all([

            carregarEstoque(
                modoReserva ? aparelhoId : null
            ),

            carregarVendedores()

        ]);

        if (vendedores.length === 0) {

            alert(
                "Cadastre um vendedor ativo nas Configurações."
            );

            return;

        }

        limparFormulario();

        if (aparelhoId) {

            const aparelho = estoque.find(
                item => item.id === aparelhoId
            );

            if (!aparelho) {

                alert(
                    "Este aparelho não está mais disponível para esta venda."
                );

                return;

            }

            $("categoria-venda").value =
                aparelho.tipo;

            atualizarCampos();

            $("aparelho-venda").value =
                aparelho.id;

            if (
                modoReserva &&
                aparelho.status === "reservado"
            ) {

                reservaAtual = aparelho;

                $("campo-reserva").hidden = false;

                $("nome-cliente").value =
                    aparelho.reserva_nome || "";

                $("telefone-cliente").value =
                    aparelho.reserva_telefone || "";

                $("sinal-recebido").textContent =
                    moeda(aparelho.reserva_sinal || 0);

                $("categoria-venda").disabled = true;

                $("aparelho-venda").disabled = true;

            }

        }

        atualizarTotal();

        modal.showModal();

    } catch (error) {

        console.error(error);

        alert(
            "Não foi possível carregar os dados da venda."
        );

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

// REGISTRAR VENDA

form.addEventListener("submit", async event => {

    event.preventDefault();

    if (salvando) return;

    const categoria = $("categoria-venda").value;

    const vendedorId = $("vendedor").value;

    const pagamento = $("pagamento").value;

    const troca = possuiTroca();

    const valores = calcularValores();

    const {

        quantidade,
        valorUnitario,
        total,
        entrada,
        sinal,
        tratamentoSinal,
        restante

    } = valores;

    if (

        !vendedorId ||

        !Number.isInteger(quantidade) ||

        quantidade < 1 ||

        !Number.isSafeInteger(total) ||

        total <= 0 ||

        valorUnitario <= 0 ||

        valorUnitario > 999999999999

    ) {

        alert("Confira os dados da venda.");

        return;

    }

    if (![...formas, "Misto"].includes(pagamento)) {

        alert("Selecione uma forma de pagamento.");

        return;

    }

    let produto = $("produto").value.trim();

    let aparelhoId = null;

    let aparelhoVendido = null;

    if (vendaDeAparelho()) {

        aparelhoVendido = estoque.find(item =>

            item.id === $("aparelho-venda").value &&

            item.tipo === categoria

        );

        if (!aparelhoVendido || quantidade !== 1) {

            alert("Selecione um aparelho válido.");

            return;

        }

        if (

            reservaAtual &&

            (

                aparelhoVendido.id !== reservaAtual.id ||

                aparelhoVendido.status !== "reservado"

            )

        ) {

            alert("A reserva não está mais disponível.");

            return;

        }

        if (

            !reservaAtual &&

            aparelhoVendido.status !== "disponivel"

        ) {

            alert("Este aparelho não está disponível.");

            return;

        }

        aparelhoId = aparelhoVendido.id;

        produto = [

            aparelhoVendido.modelo,
            aparelhoVendido.armazenamento,
            aparelhoVendido.cor

        ].join(" - ");

    }

    if (!produto) {

        alert("Informe o produto.");

        return;

    }

    // VALIDAR CLIENTE

    const nomeCliente =
        $("nome-cliente").value.trim();

    const telefoneCliente = somenteNumeros(
        $("telefone-cliente").value
    );

    const cpfCliente = somenteNumeros(
        $("cpf-cliente").value
    );

    let dadosEntrada = null;

    // VALIDAR TROCA

    if (troca) {

        if (

            !nomeCliente ||

            ![10, 11].includes(telefoneCliente.length) ||

            cpfCliente.length !== 11

        ) {

            alert(
                "Para registrar uma troca, informe nome, telefone e CPF do cliente."
            );

            return;

        }

        const modelo =
            $("entrada-modelo").value.trim();

        const armazenamento =
            $("entrada-armazenamento").value.trim();

        const cor =
            $("entrada-cor").value.trim();

        const imei =
            $("entrada-imei").value.trim();

        const bateriaTexto =
            $("entrada-bateria").value;

        const bateria = bateriaTexto === ""

            ? null

            : Number(bateriaTexto);

        if (!modelo || !armazenamento || !cor) {

            alert(
                "Preencha modelo, armazenamento e cor do aparelho recebido."
            );

            return;

        }

        if (!/^\d{15}$/.test(imei)) {

            alert("O IMEI deve conter 15 números.");

            return;

        }

        if (aparelhoVendido?.imei === imei) {

            alert(
                "O aparelho recebido não pode ser o mesmo aparelho vendido."
            );

            return;

        }

        if (

            bateria !== null &&

            (

                !Number.isInteger(bateria) ||

                bateria < 0 ||

                bateria > 100

            )

        ) {

            alert("Informe uma bateria entre 0 e 100%.");

            return;

        }

        if (

            !Number.isSafeInteger(entrada) ||

            entrada <= 0 ||

            entrada > total

        ) {

            alert(
                "Confira o valor de avaliação do aparelho recebido."
            );

            return;

        }

        dadosEntrada = {

            p_entrada_modelo: modelo,

            p_entrada_armazenamento: armazenamento,

            p_entrada_cor: cor,

            p_entrada_imei: imei,

            p_entrada_bateria: bateria,

            p_entrada_pecas:
                $("entrada-pecas").value.trim() || null,

            p_entrada_observacoes:
                $("entrada-observacoes").value.trim() || null,

            p_valor_entrada: entrada / 100

        };

    }

    // VALIDAR RESERVA

    if (

        reservaAtual &&

        !["abatido", "devolvido"].includes(tratamentoSinal)

    ) {

        alert("Selecione o tratamento do sinal.");

        return;

    }

    if (!Number.isSafeInteger(sinal) || sinal < 0) {

        alert("Valor do sinal inválido.");

        return;

    }

    // VALIDAR VALOR RESTANTE

    if (!Number.isSafeInteger(restante) || restante < 0) {

        alert(
            "O valor da entrada e do sinal abatido não pode ultrapassar o valor da venda."
        );

        return;

    }

    if (restante === 0) {

        alert(
            "Vendas sem valor restante a pagar ainda não são suportadas."
        );

        return;

    }

    // FORMAS DE PAGAMENTO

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

        const listaValores = Object.values(pagamentos);

        if (listaValores.some(valor =>

            !Number.isSafeInteger(valor) || valor < 0

        )) {

            alert(
                "Informe valores de pagamento válidos."
            );

            return;

        }

        const soma = listaValores.reduce(
            (a, b) => a + b, 0
        );

        if (soma !== restante) {

            alert(

                "A soma dos pagamentos deve ser igual a " +

                moeda(restante / 100) + "."

            );

            return;

        }

        if (

            listaValores.filter(valor => valor > 0).length < 2

        ) {

            alert(
                "O pagamento misto precisa de pelo menos duas formas de pagamento."
            );

            return;

        }

    } else {

        pagamentos[pagamento] = restante;

    }

    // CONFIRMAR TROCA

    if (troca) {

        const confirmou = confirm(

            "Confirma a venda com troca?\n\n" +

            "Aparelho vendido: " + produto + "\n" +

            "Valor integral: " + moeda(total / 100) + "\n\n" +

            "Aparelho recebido: " +

            dadosEntrada.p_entrada_modelo + "\n" +

            "IMEI: " + dadosEntrada.p_entrada_imei + "\n" +

            "Valor da entrada: " + moeda(entrada / 100) + "\n\n" +

            "Valor restante: " + moeda(restante / 100) + "\n\n" +

            "O aparelho recebido será cadastrado no estoque de seminovos."

        );

        if (!confirmou) return;

    }

    // CONFIRMAR DEVOLUCAO DO SINAL

    if (

        reservaAtual &&

        tratamentoSinal === "devolvido" &&

        sinal > 0

    ) {

        const confirmou = confirm(

            "Confirma que o sinal de " +

            moeda(sinal / 100) +

            " foi devolvido ao cliente?\n\n" +

            "O sistema apenas registra a devolução."

        );

        if (!confirmou) return;

    }

    // PREPARAR REGISTRO

    const botao = form.querySelector(
        'button[type="submit"]'
    );

    const textoOriginal = botao.textContent;

    salvando = true;

    botao.disabled = true;

    botao.textContent = "Registrando venda...";

    try {

        const dadosVenda = {

            p_vendedor_id: vendedorId,

            p_valor_unitario: valorUnitario / 100,

            p_pagamento: pagamento,

            p_pix: pagamentos.Pix / 100,

            p_dinheiro: pagamentos.Dinheiro / 100,

            p_credito: pagamentos.Crédito / 100,

            p_debito: pagamentos.Débito / 100,

            p_aparelho_id: aparelhoId,

            p_observacoes:
                $("observacao-venda").value.trim() || null,

            p_nome_cliente:
                nomeCliente || null,

            p_telefone_cliente:
                telefoneCliente || null,

            p_cpf_cliente:
                cpfCliente || null

        };

        let funcaoVenda;

        // VENDA COM TROCA

        if (troca) {

            funcaoVenda =
                "registrar_venda_com_troca";

            Object.assign(
                dadosVenda,
                dadosEntrada
            );

            dadosVenda.p_tratamento_sinal =
                tratamentoSinal;

            dadosVenda.p_reserva_data =

                reservaAtual

                    ? reservaAtual.reserva_data

                    : null;

        // VENDA RESERVADA SEM TROCA

        } else if (reservaAtual) {

            funcaoVenda =
                "registrar_venda_reservada";

            dadosVenda.p_tratamento_sinal =
                tratamentoSinal;

        // VENDA NORMAL

        } else {

            funcaoVenda =
                "registrar_venda_com_cliente";

            dadosVenda.p_categoria = categoria;

            dadosVenda.p_produto = produto;

            dadosVenda.p_quantidade = quantidade;

        }

        const { error } = await db.rpc(

            funcaoVenda,

            dadosVenda

        );

        if (error) throw error;

        modal.close();

        limparFormulario();

        if (troca) {

            alert(

                "Venda registrada com sucesso!\n\n" +

                "O aparelho recebido foi cadastrado no estoque de seminovos e sua procedência foi registrada."

            );

        } else {

            alert("Venda registrada com sucesso!");

        }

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

            await carregarEstoque(

                reservaAtual ? reservaAtual.id : null

            );

            if (reservaAtual) {

                modal.close();

                limparFormulario();

                alert(

                    "Volte ao estoque e confira a reserva antes de tentar novamente."

                );

            } else {

                atualizarCampos();

            }

        } catch (erro) {

            console.error(erro);

            modal.close();

        }

    } finally {

        salvando = false;

        botao.disabled = false;

        botao.textContent = textoOriginal;

    }

});

// RENDERIZAR VENDAS DIARIAS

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

        (soma, venda) =>
            soma + emCentavos(venda.total),

        0

    );

    const aparelhos = vendasHoje.filter(venda =>

        ["lacrado", "seminovo"].includes(venda.categoria)

    ).length;

    $("total-dia").textContent =
        moeda(total / 100);

    $("quantidade-vendas").textContent =
        vendasHoje.length;

    $("aparelhos-vendidos").textContent =
        aparelhos;

    $("outras-vendas").textContent =
        vendasHoje.length - aparelhos;

    // CRIAR CARD DE PAGAMENTO

    function criarCardPagamento(tituloCard, valor) {

        const card = document.createElement("div");

        card.className = "pagamento-card";

        const titulo = document.createElement("p");

        titulo.textContent = tituloCard;

        const totalPagamento =
            document.createElement("strong");

        totalPagamento.textContent =
            moeda(valor / 100);

        card.append(titulo, totalPagamento);

        resumo.appendChild(card);

    }

    let totalPagamentos = 0;

    formas.forEach(forma => {

        const valor = vendasHoje.reduce(

            (soma, venda) =>

                soma + emCentavos(
                    venda.pagamentos?.[forma] || 0
                ),

            0

        );

        totalPagamentos += valor;

        criarCardPagamento(forma, valor);

    });

    // RESUMO DE TROCAS

    const totalEntradas = vendasHoje.reduce(

        (soma, venda) =>

            soma + emCentavos(venda.valor_entrada || 0),

        0

    );

    if (totalEntradas > 0) {

        criarCardPagamento(
            "Aparelhos recebidos na troca",
            totalEntradas
        );

    }

    // RESUMO DOS SINAIS

    const sinaisAbatidos = vendasHoje.reduce(

        (soma, venda) => {

            if (venda.tratamento_sinal === "abatido") {

                return soma + emCentavos(
                    venda.valor_sinal || 0
                );

            }

            return soma;

        },

        0

    );

    const sinaisDevolvidos = vendasHoje.reduce(

        (soma, venda) => {

            if (venda.tratamento_sinal === "devolvido") {

                return soma + emCentavos(
                    venda.valor_sinal || 0
                );

            }

            return soma;

        },

        0

    );

    if (sinaisAbatidos > 0) {

        criarCardPagamento(

            "Sinais abatidos nas vendas",

            sinaisAbatidos

        );

    }

    if (sinaisDevolvidos > 0) {

        criarCardPagamento(

            "Sinais devolvidos",

            sinaisDevolvidos

        );

    }

    criarCardPagamento(

        "Total pago na finalização",

        totalPagamentos

    );

    // TABELA DE VENDAS

    if (vendasHoje.length === 0) {

        const celula = tabela.insertRow().insertCell();

        celula.colSpan = 6;

        celula.className = "empty-state";

        celula.textContent =
            "Nenhuma venda registrada hoje.";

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

        let descricaoPagamento = venda.pagamento;

        if (Number(venda.valor_entrada || 0) > 0) {

            descricaoPagamento +=

                " + troca de " +

                moeda(venda.valor_entrada);

        }

        if (venda.tratamento_sinal === "abatido") {

            descricaoPagamento +=

                " + sinal de " +

                moeda(venda.valor_sinal || 0);

        }

        if (venda.tratamento_sinal === "devolvido") {

            descricaoPagamento +=

                " (sinal devolvido: " +

                moeda(venda.valor_sinal || 0) +

                ")";

        }

        const valores = [

            horario,

            venda.produto,

            venda.vendedor,

            venda.quantidade,

            descricaoPagamento,

            moeda(venda.total)

        ];

        valores.forEach(valor => {

            linha.insertCell().textContent = valor;

        });

    });

}

// INICIAR PAGINA

async function iniciarVendas() {

    $("nova-venda").disabled = true;

    try {

        const { data, error } = await db.auth.getUser();

        if (error || !data.user) return;

        const acesso = await db.rpc(
            "usuario_autorizado"
        );

        if (acesso.error || acesso.data !== true) return;

        await carregarVendas();

        $("nova-venda").disabled = false;

        const parametros = new URLSearchParams(
            window.location.search
        );

        const aparelhoId = parametros.get("aparelho");

        const modoReserva =
            parametros.get("reserva") === "true";

        if (aparelhoId) {

            await abrirVenda(
                aparelhoId,
                modoReserva
            );

            window.history.replaceState(
                {}, "", "vendas.html"
            );

        }

        window.addEventListener(
            "focus", carregarVendas
        );

        setInterval(carregarVendas, 30000);

    } catch (error) {

        console.error(error);

    }

}

iniciarVendas();