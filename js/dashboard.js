const $ = id => document.getElementById(id);

let carregandoDashboard = false;

const moeda = valor => Number(valor || 0)
    .toLocaleString("pt-BR", {

        style: "currency",

        currency: "BRL"

    });

function emCentavos(valor) {

    return Math.round(Number(valor || 0) * 100);

}

function dataBrasil(data) {

    return new Date(data).toLocaleDateString("pt-BR", {

        timeZone: "America/Sao_Paulo"

    });

}

// OBTER PERÍODO DO DIA

function periodoHoje() {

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

    return {

        inicio: inicio.toISOString(),

        fim: fim.toISOString()

    };

}

// CARREGAR VENDAS DO DIA

async function carregarVendasHoje() {

    const { inicio, fim } = periodoHoje();

    let registros = [];

    let pagina = 0;

    const limite = 500;

    while (true) {

        const { data, error } = await db
            .from("vendas")
            .select(`
                id,
                total,
                data,
                pix,
                dinheiro,
                credito,
                debito,
                valor_sinal,
                tratamento_sinal
            `)
            .gte("data", inicio)
            .lt("data", fim)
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

        registros.push(...data);

        if (data.length < limite) break;

        pagina++;

    }

    return registros;

}

// CARREGAR RESERVAS ATIVAS

async function carregarReservas() {

    let registros = [];

    let pagina = 0;

    const limite = 500;

    while (true) {

        const { data, error } = await db
            .from("estoque")
            .select("id, reserva_sinal")
            .eq("status", "reservado")
            .order("id")
            .range(

                pagina * limite,

                (pagina + 1) * limite - 1

            );

        if (error) throw error;

        registros.push(...data);

        if (data.length < limite) break;

        pagina++;

    }

    return registros;

}

// ATUALIZAR RESUMO FINANCEIRO

function atualizarFinanceiro(vendasHoje) {

    const totais = {

        faturamento: 0,

        pix: 0,

        dinheiro: 0,

        credito: 0,

        debito: 0,

        abatidos: 0,

        devolvidos: 0

    };

    vendasHoje.forEach(venda => {

        totais.faturamento +=
            emCentavos(venda.total);

        totais.pix +=
            emCentavos(venda.pix);

        totais.dinheiro +=
            emCentavos(venda.dinheiro);

        totais.credito +=
            emCentavos(venda.credito);

        totais.debito +=
            emCentavos(venda.debito);

        if (venda.tratamento_sinal === "abatido") {

            totais.abatidos +=
                emCentavos(venda.valor_sinal);

        }

        if (venda.tratamento_sinal === "devolvido") {

            totais.devolvidos +=
                emCentavos(venda.valor_sinal);

        }

    });

    const totalFinalizacao =

        totais.pix +

        totais.dinheiro +

        totais.credito +

        totais.debito;

    $("total-vendas").textContent =
        vendasHoje.length;

    $("faturamento").textContent =
        moeda(totais.faturamento / 100);

    $("total-pix").textContent =
        moeda(totais.pix / 100);

    $("total-dinheiro").textContent =
        moeda(totais.dinheiro / 100);

    $("total-credito").textContent =
        moeda(totais.credito / 100);

    $("total-debito").textContent =
        moeda(totais.debito / 100);

    $("sinais-abatidos").textContent =
        moeda(totais.abatidos / 100);

    $("sinais-devolvidos").textContent =
        moeda(totais.devolvidos / 100);

    $("total-finalizacao").textContent =
        moeda(totalFinalizacao / 100);

}

// RENDERIZAR ÚLTIMAS VENDAS

function renderizarUltimasVendas(vendas) {

    const tabela = $("lista-vendas");

    tabela.replaceChildren();

    if (vendas.length === 0) {

        const celula = tabela.insertRow().insertCell();

        celula.colSpan = 6;

        celula.className = "empty-state";

        celula.textContent =
            "Nenhuma venda registrada.";

        return;

    }

    vendas.forEach(venda => {

        const linha = tabela.insertRow();

        let pagamento = venda.pagamento || "—";

        if (venda.tratamento_sinal === "abatido") {

            pagamento +=

                " + sinal de " +

                moeda(venda.valor_sinal);

        }

        if (venda.tratamento_sinal === "devolvido") {

            pagamento +=

                " (sinal devolvido: " +

                moeda(venda.valor_sinal) +

                ")";

        }

        const valores = [

            venda.produto,

            venda.vendedor,

            venda.nome_cliente || "—",

            pagamento,

            moeda(venda.total),

            dataBrasil(venda.data)

        ];

        valores.forEach(valor => {

            linha.insertCell().textContent =
                valor ?? "—";

        });

    });

}

// ATUALIZAR ESTOQUE

async function atualizarEstoque() {

    try {

        const [

            lacrados,

            seminovos,

            reservas

        ] = await Promise.all([

            db.from("estoque")
                .select("id", {

                    count: "exact",

                    head: true

                })
                .eq("tipo", "lacrado")
                .eq("status", "disponivel"),

            db.from("estoque")
                .select("id", {

                    count: "exact",

                    head: true

                })
                .eq("tipo", "seminovo")
                .eq("status", "disponivel"),

            carregarReservas()

        ]);

        if (lacrados.error) throw lacrados.error;

        if (seminovos.error) throw seminovos.error;

        const totalSinais = reservas.reduce(

            (soma, reserva) =>

                soma + emCentavos(
                    reserva.reserva_sinal
                ),

            0

        );

        $("total-lacrados").textContent =
            lacrados.count ?? 0;

        $("total-seminovos").textContent =
            seminovos.count ?? 0;

        $("total-reservados").textContent =
            reservas.length;

        $("total-sinais").textContent =
            moeda(totalSinais / 100);

    } catch (error) {

        console.error(
            "Erro ao carregar estoque:", error
        );

        [

            "total-lacrados",

            "total-seminovos",

            "total-reservados",

            "total-sinais"

        ].forEach(id => {

            $(id).textContent = "—";

        });

    }

}

// ATUALIZAR MANUTENÇÕES

async function atualizarManutencoes() {

    try {

        const [

            pendentes,

            prontas

        ] = await Promise.all([

            db.from("manutencoes")
                .select("id", {

                    count: "exact",

                    head: true

                })
                .in("status", [

                    "em_aberto",

                    "em_manutencao"

                ]),

            db.from("manutencoes")
                .select("id", {

                    count: "exact",

                    head: true

                })
                .eq("status", "pronto")

        ]);

        if (pendentes.error) throw pendentes.error;

        if (prontas.error) throw prontas.error;

        $("total-manutencoes").textContent =
            pendentes.count ?? 0;

        $("total-prontas").textContent =
            prontas.count ?? 0;

    } catch (error) {

        console.error(
            "Erro ao carregar manutenções:", error
        );

        $("total-manutencoes").textContent = "—";

        $("total-prontas").textContent = "—";

    }

}

// ATUALIZAR VENDAS

async function atualizarVendas() {

    try {

        const [

            vendasHoje,

            ultimas

        ] = await Promise.all([

            carregarVendasHoje(),

            db.from("vendas")
                .select(`
                    id,
                    produto,
                    vendedor,
                    nome_cliente,
                    pagamento,
                    total,
                    data,
                    valor_sinal,
                    tratamento_sinal
                `)
                .order("data", {

                    ascending: false

                })
                .order("id", {

                    ascending: false

                })
                .limit(5)

        ]);

        if (ultimas.error) throw ultimas.error;

        atualizarFinanceiro(vendasHoje);

        renderizarUltimasVendas(
            ultimas.data || []
        );

    } catch (error) {

        console.error(
            "Erro ao carregar vendas:", error
        );

        [

            "total-vendas",

            "faturamento",

            "total-pix",

            "total-dinheiro",

            "total-credito",

            "total-debito",

            "sinais-abatidos",

            "sinais-devolvidos",

            "total-finalizacao"

        ].forEach(id => {

            $(id).textContent = "—";

        });

        const tabela = $("lista-vendas");

        tabela.replaceChildren();

        const celula = tabela.insertRow().insertCell();

        celula.colSpan = 6;

        celula.className = "empty-state";

        celula.textContent =
            "Não foi possível carregar as vendas.";

    }

}

// ATUALIZAR DASHBOARD ONLINE

async function atualizarDashboard() {

    if (carregandoDashboard) return;

    carregandoDashboard = true;

    $("data-atual").textContent =
        new Date().toLocaleDateString("pt-BR", {

            weekday: "long",

            day: "numeric",

            month: "long",

            year: "numeric",

            timeZone: "America/Sao_Paulo"

        });

    try {

        await Promise.all([

            atualizarEstoque(),

            atualizarManutencoes(),

            atualizarVendas()

        ]);

    } finally {

        carregandoDashboard = false;

    }

}

// INICIAR DASHBOARD

async function iniciarDashboard() {

    try {

        const { data, error } =
            await db.auth.getUser();

        if (error || !data.user) return;

        const acesso = await db.rpc(
            "usuario_autorizado"
        );

        if (acesso.error || acesso.data !== true) {

            return;

        }

        await atualizarDashboard();

        window.addEventListener(

            "focus",

            atualizarDashboard

        );

        window.addEventListener(

            "pageshow",

            atualizarDashboard

        );

        setInterval(

            atualizarDashboard,

            30000

        );

    } catch (error) {

        console.error(
            "Erro ao iniciar dashboard:", error
        );

    }

}

iniciarDashboard();