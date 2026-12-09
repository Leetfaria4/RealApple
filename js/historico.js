const $ = id => document.getElementById(id);

let vendas = [];
let vendasFiltradas = [];

let carregandoHistorico = false;
let erroHistorico = "";

let acessoLiberado = false;
let consultaAtual = 0;

const moeda = valor => Number(valor || 0).toLocaleString("pt-BR", {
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

const formas = [

    "Pix",
    "Dinheiro",
    "Crédito",
    "Débito"

];

const filtros = [

    "data-inicial",
    "data-final",
    "filtro-vendedor",
    "filtro-categoria",
    "filtro-pagamento",
    "filtro-produto",
    "filtro-cliente",
    "filtro-imei",
    "filtro-reserva",
    "filtro-troca"

];

const indicadores = [

    "historico-total",
    "historico-quantidade",
    "historico-aparelhos",
    "historico-media",
    "historico-trocas",
    "historico-entradas"

];

// FUNÇÕES AUXILIARES

function emCentavos(valor) {

    return Math.round(Number(valor || 0) * 100);

}

function normalizar(texto) {

    return String(texto || "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .trim();

}

function somenteNumeros(texto) {

    return String(texto || "").replace(/\D/g, "");

}

function dataBrasil(data) {

    if (!data) return "—";

    return new Date(data).toLocaleDateString("pt-BR", {

        timeZone: "America/Sao_Paulo"

    });

}

function dataISO(data) {

    const partes = dataBrasil(data).split("/");

    return `${partes[2]}-${partes[1]}-${partes[0]}`;

}

function horarioBrasil(data) {

    if (!data) return "—";

    return new Date(data).toLocaleTimeString("pt-BR", {

        hour: "2-digit",

        minute: "2-digit",

        timeZone: "America/Sao_Paulo"

    });

}

// OBTER IMEI DO APARELHO VENDIDO

function obterIMEI(venda) {

    let aparelho = venda.aparelho;

    if (typeof aparelho === "string") {

        try {

            aparelho = JSON.parse(aparelho);

        } catch {

            return "";

        }

    }

    return aparelho?.imei || "";

}

// TRATAMENTO DO SINAL

function descricaoSinal(venda) {

    if (venda.tratamento_sinal === "abatido") {

        return "Abatido";

    }

    if (venda.tratamento_sinal === "devolvido") {

        return "Devolvido";

    }

    return "—";

}

// VALOR PAGO NA FINALIZAÇÃO

function valorFinalizacao(venda) {

    return formas.reduce(

        (soma, forma) =>

            soma + emCentavos(
                venda.pagamentos?.[forma]
            ),

        0

    ) / 100;

}

// VERIFICAR VENDA COM TROCA

function vendaComTroca(venda) {

    return Number(venda.valor_entrada || 0) > 0;

}

// CARREGAR VENDEDORES

function carregarVendedores() {

    const vendedores = [...new Set(

        vendas.map(venda => venda.vendedor)
            .filter(Boolean)

    )].sort((a, b) =>

        a.localeCompare(b, "pt-BR")

    );

    const select = $("filtro-vendedor");

    const anterior = select.value;

    select.replaceChildren(
        new Option("Todos", "")
    );

    vendedores.forEach(vendedor => {

        select.add(
            new Option(vendedor, vendedor)
        );

    });

    select.value = anterior;

    if (!select.value) select.value = "";

}

// FILTRAR VENDAS

function filtrarVendas() {

    if (
        !acessoLiberado ||
        carregandoHistorico ||
        erroHistorico
    ) return;

    const inicio = $("data-inicial").value;

    const fim = $("data-final").value;

    const vendedor = $("filtro-vendedor").value;

    const categoria = $("filtro-categoria").value;

    const pagamento = $("filtro-pagamento").value;

    const reserva = $("filtro-reserva").value;

    const troca = $("filtro-troca").value;

    const produto = normalizar(
        $("filtro-produto").value
    );

    const cliente = normalizar(
        $("filtro-cliente").value
    );

    const clienteNumeros =
        somenteNumeros(cliente);

    const imeiDigitado =
        $("filtro-imei").value.trim();

    const imei = somenteNumeros(imeiDigitado);

    if (inicio && fim && inicio > fim) {

        vendasFiltradas = [];

        renderizarHistorico();

        $("exportar-excel").disabled = true;

        alert(
            "A data inicial não pode ser maior que a final."
        );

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

                Number(
                    venda.pagamentos?.[pagamento] || 0
                ) > 0;

            if (!incluiPagamento) return false;

        }

        if (

            produto &&

            !normalizar(venda.produto).includes(produto)

        ) {

            return false;

        }

        // FILTRO POR CLIENTE

        if (cliente) {

            const nome = normalizar(
                venda.nome_cliente
            );

            const telefone = somenteNumeros(
                venda.telefone_cliente
            );

            const cpf = somenteNumeros(
                venda.cpf_cliente
            );

            const pesquisaNumerica =
                /^[\d\s().+-]+$/.test(cliente);

            const encontrou =

                nome.includes(cliente) ||

                (

                    pesquisaNumerica &&

                    clienteNumeros &&

                    (

                        telefone.includes(clienteNumeros) ||

                        cpf.includes(clienteNumeros)

                    )

                );

            if (!encontrou) return false;

        }

        // FILTRO POR IMEI VENDIDO

        if (imeiDigitado) {

            if (!imei) return false;

            const imeiVenda = somenteNumeros(
                obterIMEI(venda)
            );

            if (!imeiVenda.includes(imei)) {

                return false;

            }

        }

        // FILTRO DE RESERVAS

        if (reserva === "normal") {

            if (venda.tratamento_sinal) {

                return false;

            }

        } else if (reserva) {

            if (venda.tratamento_sinal !== reserva) {

                return false;

            }

        }

        // FILTRO DE TROCAS

        if (troca === "sim" && !vendaComTroca(venda)) {

            return false;

        }

        if (troca === "nao" && vendaComTroca(venda)) {

            return false;

        }

        return true;

    }).sort((a, b) =>

        new Date(b.data) - new Date(a.data)

    );

    renderizarHistorico();

    $("exportar-excel").disabled =
        vendasFiltradas.length === 0;

}

// RENDERIZAR HISTÓRICO

function renderizarHistorico() {

    const totalCentavos = vendasFiltradas.reduce(

        (soma, venda) =>
            soma + emCentavos(venda.total),

        0

    );

    const total = totalCentavos / 100;

    const quantidade = vendasFiltradas.length;

    const aparelhos = vendasFiltradas.filter(venda =>

        ["lacrado", "seminovo"].includes(venda.categoria)

    ).length;

    const trocas = vendasFiltradas.filter(
        vendaComTroca
    ).length;

    const totalEntradas = vendasFiltradas.reduce(

        (soma, venda) =>
            soma + emCentavos(venda.valor_entrada),

        0

    );

    $("historico-total").textContent =
        moeda(total);

    $("historico-quantidade").textContent =
        quantidade;

    $("historico-aparelhos").textContent =
        aparelhos;

    $("historico-media").textContent =
        moeda(quantidade ? total / quantidade : 0);

    $("historico-trocas").textContent =
        trocas;

    $("historico-entradas").textContent =
        moeda(totalEntradas / 100);

    renderizarPagamentos();

    const tabela = $("historico-body");

    tabela.replaceChildren();

    if (vendasFiltradas.length === 0) {

        const celula = tabela.insertRow().insertCell();

        celula.colSpan = 17;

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

            categorias[venda.categoria] ||
            venda.categoria,

            obterIMEI(venda) || "—",

            venda.vendedor,

            venda.quantidade,

            venda.pagamento,

            moeda(venda.total),

            vendaComTroca(venda)

                ? moeda(venda.valor_entrada)

                : "—",

            venda.tratamento_sinal

                ? moeda(venda.valor_sinal)

                : "—",

            descricaoSinal(venda),

            moeda(valorFinalizacao(venda)),

            venda.observacoes || "—",

            venda.nome_cliente || "—",

            venda.telefone_cliente || "—",

            venda.cpf_cliente || "—"

        ];

        valores.forEach(valor => {

            linha.insertCell().textContent =
                valor ?? "—";

        });

    });

}

// RESUMO FINANCEIRO

function renderizarPagamentos() {

    const container = $("historico-pagamentos");

    container.replaceChildren();

    function criarCard(tituloCard, totalCentavos) {

        const card = document.createElement("div");

        card.className = "pagamento-card";

        const titulo = document.createElement("p");

        titulo.textContent = tituloCard;

        const valor = document.createElement("strong");

        valor.textContent =
            moeda(totalCentavos / 100);

        card.append(titulo, valor);

        container.appendChild(card);

    }

    formas.forEach(forma => {

        const total = vendasFiltradas.reduce(

            (soma, venda) =>

                soma + emCentavos(
                    venda.pagamentos?.[forma]
                ),

            0

        );

        criarCard(forma, total);

    });

    const totalEntradas = vendasFiltradas.reduce(

        (soma, venda) =>

            soma + emCentavos(venda.valor_entrada),

        0

    );

    const sinaisAbatidos = vendasFiltradas.reduce(

        (soma, venda) => {

            if (venda.tratamento_sinal === "abatido") {

                return soma + emCentavos(
                    venda.valor_sinal
                );

            }

            return soma;

        },

        0

    );

    const sinaisDevolvidos = vendasFiltradas.reduce(

        (soma, venda) => {

            if (venda.tratamento_sinal === "devolvido") {

                return soma + emCentavos(
                    venda.valor_sinal
                );

            }

            return soma;

        },

        0

    );

    const totalFinalizacao = vendasFiltradas.reduce(

        (soma, venda) =>

            soma + emCentavos(
                valorFinalizacao(venda)
            ),

        0

    );

    criarCard(
        "Aparelhos recebidos na troca",
        totalEntradas
    );

    criarCard(
        "Sinais abatidos",
        sinaisAbatidos
    );

    criarCard(
        "Sinais devolvidos",
        sinaisDevolvidos
    );

    criarCard(
        "Pago na finalização",
        totalFinalizacao
    );

}

// CONSULTA DE PROCEDÊNCIA

function criarDetalhe(container, titulo, valor) {

    const campo = document.createElement("div");

    campo.className = "procedencia-campo";

    const label = document.createElement("span");

    label.textContent = titulo;

    const texto = document.createElement("strong");

    texto.textContent =

        valor === null ||
            valor === undefined ||
            valor === ""

            ? "Não informado"

            : String(valor);

    campo.append(label, texto);

    container.appendChild(campo);

}

// EXIBIR PROCEDÊNCIA

function renderizarProcedencia(entradas, vendasOriginais) {

    const resultado = $("resultado-procedencia");

    resultado.replaceChildren();

    resultado.hidden = false;

    entradas.forEach((entrada, indice) => {

        const vendaOriginal = vendasOriginais.find(

            venda => venda.id === entrada.venda_id

        );

        const card = document.createElement("article");

        card.className = "procedencia-card";

        const titulo = document.createElement("h3");

        titulo.textContent = [

            entrada.modelo,

            entrada.armazenamento,

            entrada.cor

        ].filter(Boolean).join(" - ");

        const subtitulo = document.createElement("p");

        subtitulo.className = "procedencia-subtitulo";

        subtitulo.textContent =

            "Registro de entrada " + (indice + 1);

        card.append(titulo, subtitulo);

        const dados = document.createElement("div");

        dados.className = "procedencia-grid";

        criarDetalhe(
            dados,
            "IMEI",
            entrada.imei
        );

        criarDetalhe(
            dados,
            "Valor de aquisição",
            moeda(entrada.valor_entrada)
        );

        criarDetalhe(
            dados,
            "Data da entrada",
            vendaOriginal?.data

                ? dataBrasil(vendaOriginal.data)

                : null
        );

        criarDetalhe(
            dados,
            "Cliente que entregou o aparelho",
            entrada.nome_cliente
        );

        criarDetalhe(
            dados,
            "Telefone",
            entrada.telefone_cliente
        );

        criarDetalhe(
            dados,
            "CPF",
            entrada.cpf_cliente
        );

        criarDetalhe(
            dados,
            "Saúde da bateria na entrada",
            entrada.bateria != null

                ? entrada.bateria + "%"

                : null
        );

        criarDetalhe(
            dados,
            "Peças",
            entrada.pecas
        );

        criarDetalhe(
            dados,
            "Aparelho vendido na troca",
            vendaOriginal?.produto
        );

        criarDetalhe(
            dados,
            "Vendedor responsável",
            vendaOriginal?.vendedor
        );

        criarDetalhe(
            dados,
            "Valor integral da venda",
            vendaOriginal

                ? moeda(vendaOriginal.total)

                : null
        );

        criarDetalhe(
            dados,
            "Código da venda",
            entrada.venda_id
        );

        criarDetalhe(
            dados,
            "Observações do aparelho",
            entrada.observacoes
        );

        card.appendChild(dados);

        resultado.appendChild(card);

    });

}

// PESQUISAR IMEI NO BANCO

$("form-procedencia").addEventListener(

    "submit",

    async event => {

        event.preventDefault();

        if (!acessoLiberado) return;

        const imei = somenteNumeros(
            $("procedencia-imei").value
        );

        if (!/^\d{15}$/.test(imei)) {

            alert(
                "Digite um IMEI com 15 números."
            );

            return;

        }

        const numeroConsulta = ++consultaAtual;

        const botao = $("consultar-procedencia");

        const mensagem = $("mensagem-procedencia");

        const resultado = $("resultado-procedencia");

        resultado.replaceChildren();

        resultado.hidden = true;

        botao.disabled = true;

        botao.textContent = "Consultando...";

        mensagem.textContent =
            "Pesquisando a procedência do aparelho...";

        try {

            let entradas = [];

            let pagina = 0;

            const limite = 100;

            while (true) {

                const { data, error } = await db

                    .from("entradas_aparelhos")

                    .select(`

                        venda_id,
                        aparelho_id,
                        modelo,
                        armazenamento,
                        cor,
                        imei,
                        bateria,
                        pecas,
                        observacoes,
                        valor_entrada,
                        nome_cliente,
                        telefone_cliente,
                        cpf_cliente

                    `)

                    .eq("imei", imei)

                    .order("venda_id")

                    .order("aparelho_id")

                    .range(

                        pagina * limite,

                        (pagina + 1) * limite - 1

                    );

                if (error) throw error;

                if (numeroConsulta !== consultaAtual) return;

                entradas.push(...(data || []));

                if (!data || data.length < limite) break;

                pagina++;

            }

            if (numeroConsulta !== consultaAtual) return;

            if (entradas.length === 0) {

                mensagem.textContent =

                    "Nenhum registro de entrada encontrado para este IMEI. " +

                    "O aparelho pode não ter sido recebido por troca registrada no sistema.";

                return;

            }

            const ids = [...new Set(

                entradas.map(entrada => entrada.venda_id)
                    .filter(Boolean)

            )];

            let vendasOriginais = [];

            // CONSULTAR AS VENDAS VINCULADAS

            for (let i = 0; i < ids.length; i += 100) {

                const { data, error } = await db

                    .from("vendas")

                    .select("id, data, produto, vendedor, total")

                    .in("id", ids.slice(i, i + 100));

                if (error) throw error;

                if (numeroConsulta !== consultaAtual) return;

                vendasOriginais.push(...(data || []));

            }

            const datas = new Map(

                vendasOriginais.map(venda => [

                    venda.id,

                    new Date(venda.data).getTime()

                ])

            );

            entradas.sort((a, b) =>

                (datas.get(b.venda_id) || 0) -

                (datas.get(a.venda_id) || 0)

            );

            if (numeroConsulta !== consultaAtual) return;

            mensagem.textContent =

                entradas.length === 1

                    ? "1 registro de entrada encontrado."

                    : entradas.length +

                    " registros de entrada encontrados para este IMEI.";

            renderizarProcedencia(
                entradas,
                vendasOriginais
            );

        } catch (error) {

            if (numeroConsulta !== consultaAtual) return;

            console.error(error);

            resultado.replaceChildren();

            resultado.hidden = true;

            mensagem.textContent =

                "Não foi possível consultar a procedência. " +

                "Confira a conexão e as permissões do banco.";

        } finally {

            if (numeroConsulta === consultaAtual) {

                botao.disabled = false;

                botao.textContent =
                    "Consultar procedência";

            }

        }

    }

);

// PERMITIR APENAS NÚMEROS NO IMEI

$("procedencia-imei").addEventListener(

    "input",

    event => {

        event.target.value = somenteNumeros(

            event.target.value

        ).slice(0, 15);

        limparResultadoProcedencia();

    }

);

// LIMPAR CONSULTA

function limparResultadoProcedencia() {

    consultaAtual++;

    $("mensagem-procedencia").textContent = "";

    $("resultado-procedencia").replaceChildren();

    $("resultado-procedencia").hidden = true;

    $("consultar-procedencia").disabled =
        !acessoLiberado;

    $("consultar-procedencia").textContent =
        "Consultar procedência";

}

$("limpar-procedencia").addEventListener(

    "click",

    () => {

        $("form-procedencia").reset();

        limparResultadoProcedencia();

    }

);

// EVENTOS DOS FILTROS

$("filtrar-vendas").addEventListener(

    "click", filtrarVendas

);

$("limpar-filtros").addEventListener("click", () => {

    filtros.forEach(id => {

        $(id).value = "";

    });

    filtrarVendas();

});

[

    "filtro-produto",
    "filtro-cliente",
    "filtro-imei"

].forEach(id => {

    $(id).addEventListener(

        "input", filtrarVendas

    );

});

[

    "filtro-vendedor",
    "filtro-categoria",
    "filtro-pagamento",
    "filtro-reserva",
    "filtro-troca"

].forEach(id => {

    $(id).addEventListener(

        "change", filtrarVendas

    );

});

// EXPORTAÇÃO DO HISTÓRICO

function escaparCSV(valor) {

    let texto = String(valor ?? "");

    // PROTEÇÃO CONTRA FÓRMULAS NO EXCEL

    if (

        /^[\s]*[=+\-@]/.test(texto) ||

        /^[\t\r\n]/.test(texto)

    ) {

        texto = "'" + texto;

    }

    return '"' + texto.replace(/"/g, '""') + '"';

}

function valorCSV(valor) {

    return Number(valor || 0)

        .toFixed(2)

        .replace(".", ",");

}

$("exportar-excel").addEventListener("click", () => {

    if (

        !acessoLiberado ||

        carregandoHistorico ||

        erroHistorico

    ) return;

    // APLICAR OS FILTROS ANTES DE EXPORTAR

    filtrarVendas();

    if (vendasFiltradas.length === 0) {

        alert("Não existem vendas para exportar.");

        return;

    }

    const cabecalho = [

        "Data",
        "Horário",
        "Produto",
        "Categoria",
        "IMEI",
        "Vendedor",
        "Quantidade",
        "Valor unitário",
        "Valor total",
        "Pagamento",
        "Pix",
        "Dinheiro",
        "Crédito",
        "Débito",
        "Venda com troca",
        "Valor da entrada",
        "Valor do sinal",
        "Tratamento do sinal",
        "Pago na finalização",
        "Data da reserva",
        "Observações"

    ];

    const linhas = vendasFiltradas.map(venda => [

        dataBrasil(venda.data),

        horarioBrasil(venda.data),

        venda.produto,

        categorias[venda.categoria] ||
        venda.categoria,

        obterIMEI(venda)

            ? "'" + obterIMEI(venda)

            : "",

        venda.vendedor,

        venda.quantidade,

        valorCSV(venda.valorUnitario),

        valorCSV(venda.total),

        venda.pagamento,

        valorCSV(venda.pagamentos?.Pix),

        valorCSV(venda.pagamentos?.Dinheiro),

        valorCSV(venda.pagamentos?.Crédito),

        valorCSV(venda.pagamentos?.Débito),

        vendaComTroca(venda) ? "Sim" : "Não",

        valorCSV(venda.valor_entrada),

        valorCSV(venda.valor_sinal),

        descricaoSinal(venda),

        valorCSV(valorFinalizacao(venda)),

        venda.reserva_data

            ? dataBrasil(venda.reserva_data)

            : "",

        venda.observacoes || ""

    ]);

    const csv = [cabecalho, ...linhas]

        .map(linha =>

            linha.map(escaparCSV).join(";")

        )

        .join("\r\n");

    const arquivo = new Blob(

        ["\uFEFF" + csv],

        {

            type: "text/csv;charset=utf-8;"

        }

    );

    const url = URL.createObjectURL(arquivo);

    const link = document.createElement("a");

    link.href = url;

    link.download =

        "Real_Apple_Vendas_" +

        dataISO(new Date()) +

        ".csv";

    document.body.appendChild(link);

    link.click();

    link.remove();

    setTimeout(

        () => URL.revokeObjectURL(url),

        1000

    );

});

// CARREGAR HISTÓRICO ONLINE

async function carregarHistorico() {

    if (!acessoLiberado || carregandoHistorico) return;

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

                .order("data", {

                    ascending: false

                })

                .order("id", {

                    ascending: false

                })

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

            valorUnitario: Number(
                venda.valor_unitario
            ),

            total: Number(venda.total),

            valor_sinal: Number(
                venda.valor_sinal || 0
            ),

            valor_entrada: Number(
                venda.valor_entrada || 0
            ),

            pagamentos: {

                Pix: Number(venda.pix),

                Dinheiro: Number(venda.dinheiro),

                Crédito: Number(venda.credito),

                Débito: Number(venda.debito)

            }

        }));

        carregarVendedores();

        erroHistorico = "";

        carregandoHistorico = false;

        if (

            $("data-inicial").value &&

            $("data-final").value &&

            $("data-inicial").value >
            $("data-final").value

        ) {

            vendasFiltradas = [];

            renderizarHistorico();

            $("exportar-excel").disabled = true;

            return;

        }

        filtrarVendas();

    } catch (error) {

        console.error(error);

        erroHistorico =
            "Não foi possível carregar o histórico.";

        vendas = [];

        vendasFiltradas = [];

        indicadores.forEach(id => {

            $(id).textContent = "—";

        });

        $("historico-pagamentos").replaceChildren();

        const tabela = $("historico-body");

        tabela.replaceChildren();

        const celula = tabela.insertRow().insertCell();

        celula.colSpan = 17;

        celula.className = "empty-state";

        celula.textContent = erroHistorico;

        $("exportar-excel").disabled = true;

    } finally {

        carregandoHistorico = false;

    }

}

// INICIAR HISTÓRICO

async function iniciarHistorico() {

    $("exportar-excel").disabled = true;

    $("consultar-procedencia").disabled = true;

    try {

        const { data, error } = await db.auth.getUser();

        if (error || !data.user) return;

        const acesso = await db.rpc(
            "usuario_autorizado"
        );

        if (acesso.error || acesso.data !== true) return;

        acessoLiberado = true;

        $("consultar-procedencia").disabled = false;

        await carregarHistorico();

        window.addEventListener(

            "focus", carregarHistorico

        );

        setInterval(

            carregarHistorico,

            30000

        );

    } catch (error) {

        console.error(error);

    }

}

// ORGANIZAÇÃO MENSAL DO HISTÓRICO

const mesesHistorico = [

    "Janeiro",
    "Fevereiro",
    "Março",
    "Abril",
    "Maio",
    "Junho",
    "Julho",
    "Agosto",
    "Setembro",
    "Outubro",
    "Novembro",
    "Dezembro"

];

let acompanharMesAtual = true;

function obterMesAtual() {

    const partes = new Intl.DateTimeFormat("pt-BR", {

        timeZone: "America/Sao_Paulo",
        month: "numeric",
        year: "numeric"

    }).formatToParts(new Date());

    return {

        mes: Number(
            partes.find(p => p.type === "month").value
        ),

        ano: Number(
            partes.find(p => p.type === "year").value
        )

    };

}

function carregarAnosHistorico() {

    const atual = obterMesAtual();

    const select = $("ano-historico");

    const anterior = Number(select.value);

    const anos = new Set([atual.ano]);

    vendas.forEach(venda => {

        const ano = Number(
            dataISO(venda.data).slice(0, 4)
        );

        if (Number.isInteger(ano) && ano > 0) {

            anos.add(ano);

        }

    });

    if (anterior > 0) anos.add(anterior);

    select.replaceChildren();

    [...anos].sort((a, b) => b - a)
        .forEach(ano => {

            select.add(
                new Option(ano, ano)
            );

        });

    select.value = String(
        anterior || atual.ano
    );

}

function atualizarTituloPeriodo() {

    const inicio = $("data-inicial").value;

    const fim = $("data-final").value;

    const mes = Number(
        $("mes-historico").value
    );

    const ano = Number(
        $("ano-historico").value
    );

    const ultimoDia = new Date(
        ano, mes, 0
    ).getDate();

    const mesFormatado = String(mes)
        .padStart(2, "0");

    const inicioMes =
        `${ano}-${mesFormatado}-01`;

    const fimMes =
        `${ano}-${mesFormatado}-${ultimoDia}`;

    let periodo;

    if (inicio === inicioMes && fim === fimMes) {

        periodo =
            mesesHistorico[mes - 1] + " de " + ano;

    } else {

        const formatar = data =>
            data ? data.split("-").reverse().join("/") : "";

        periodo = inicio && fim

            ? formatar(inicio) + " até " + formatar(fim)

            : inicio

                ? "A partir de " + formatar(inicio)

                : fim

                    ? "Até " + formatar(fim)

                    : "Todos os períodos";

    }

    $("titulo-periodo").textContent =
        "Resumo — " + periodo;

    const tituloPagamento = $("historico-pagamentos")
        .closest("section")
        .querySelector("h2");

    tituloPagamento.textContent =
        "Resumo por pagamento — " + periodo;

    const tituloRegistros = $("historico-body")
        .closest("section")
        .querySelector("h2");

    tituloRegistros.textContent =
        "Registros de vendas — " + periodo;

}

function aplicarPeriodoMensal() {

    const mes = Number(
        $("mes-historico").value
    );

    const ano = Number(
        $("ano-historico").value
    );

    const ultimoDia = new Date(
        ano, mes, 0
    ).getDate();

    const mesFormatado = String(mes)
        .padStart(2, "0");

    $("data-inicial").value =
        `${ano}-${mesFormatado}-01`;

    $("data-final").value =
        `${ano}-${mesFormatado}-${ultimoDia}`;

    atualizarTituloPeriodo();

    filtrarVendas();

}

function selecionarMesAtual() {

    acompanharMesAtual = true;

    const atual = obterMesAtual();

    carregarAnosHistorico();

    $("mes-historico").value =
        String(atual.mes);

    $("ano-historico").value =
        String(atual.ano);

    aplicarPeriodoMensal();

}

// ALTERAR MÊS OU ANO MANUALMENTE

[
    "mes-historico",
    "ano-historico"
].forEach(id => {

    $(id).addEventListener("change", () => {

        acompanharMesAtual = false;

        aplicarPeriodoMensal();

    });

});

// VOLTAR AO MÊS ATUAL

$("mes-atual").addEventListener(

    "click", selecionarMesAtual

);

// PERÍODO PERSONALIZADO

[
    "data-inicial",
    "data-final"
].forEach(id => {

    $(id).addEventListener("change", () => {

        acompanharMesAtual = false;

        atualizarTituloPeriodo();

        filtrarVendas();

    });

});

// LIMPAR FILTROS E VOLTAR AO MÊS ATUAL

$("limpar-filtros").addEventListener(

    "click",

    selecionarMesAtual

);

// ATUALIZAR ANOS APÓS CARREGAR AS VENDAS

const carregarHistoricoOriginal =
    carregarHistorico;

carregarHistorico = async function () {

    await carregarHistoricoOriginal();

    carregarAnosHistorico();

    atualizarTituloPeriodo();

};

// VERIFICAR A VIRADA DO MÊS

function verificarViradaMes() {

    if (!acompanharMesAtual) return;

    const atual = obterMesAtual();

    if (

        Number($("mes-historico").value) !== atual.mes ||

        Number($("ano-historico").value) !== atual.ano

    ) {

        selecionarMesAtual();

        carregarHistorico();

    }

}

selecionarMesAtual();

setInterval(verificarViradaMes, 30000);

window.addEventListener(
    "focus", verificarViradaMes
);

iniciarHistorico();