const $ = id => document.getElementById(id);

let carregandoDashboard = false;

const moeda = valor => Number(valor).toLocaleString("pt-BR", {

    style: "currency",

    currency: "BRL"

});

function dataBrasil(data) {

    return new Date(data).toLocaleDateString("pt-BR", {

        timeZone: "America/Sao_Paulo"

    });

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

        // CONSULTAR ESTOQUE E ÚLTIMAS VENDAS

        const [
            lacrados,
            seminovos,
            ultimas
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

            db.from("vendas")
                .select("*")
                .order("data", { ascending: false })
                .order("id", { ascending: false })
                .limit(5)

        ]);

        if (lacrados.error) throw lacrados.error;

        if (seminovos.error) throw seminovos.error;

        if (ultimas.error) throw ultimas.error;

        // CONSULTAR VENDAS DO DIA

        let vendasHoje = [];

        let pagina = 0;

        const limite = 500;

        while (true) {

            const { data, error } = await db
                .from("vendas")
                .select("id, total, data")
                .gte("data", inicio.toISOString())
                .lt("data", fim.toISOString())
                .order("data", { ascending: false })
                .order("id", { ascending: false })
                .range(
                    pagina * limite,
                    (pagina + 1) * limite - 1
                );

            if (error) throw error;

            vendasHoje.push(...data);

            if (data.length < limite) break;

            pagina++;

        }

        // CALCULAR FATURAMENTO

        const faturamento = vendasHoje.reduce(

            (total, venda) =>
                total + Math.round(Number(venda.total) * 100),

            0

        ) / 100;

        // ATUALIZAR INDICADORES

        $("total-lacrados").textContent =
            lacrados.count ?? 0;

        $("total-seminovos").textContent =
            seminovos.count ?? 0;

        $("total-vendas").textContent =
            vendasHoje.length;

        $("faturamento").textContent =
            moeda(faturamento);

        // ÚLTIMAS VENDAS

        const tabela = $("lista-vendas");

        tabela.replaceChildren();

        const ultimasVendas = ultimas.data || [];

        if (ultimasVendas.length === 0) {

            const celula = tabela.insertRow().insertCell();

            celula.colSpan = 5;

            celula.className = "empty-state";

            celula.textContent =
                "Nenhuma venda registrada.";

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

    } catch (error) {

        console.error(error);

        $("total-lacrados").textContent = "—";

        $("total-seminovos").textContent = "—";

        $("total-vendas").textContent = "—";

        $("faturamento").textContent = "—";

        const tabela = $("lista-vendas");

        tabela.replaceChildren();

        const celula = tabela.insertRow().insertCell();

        celula.colSpan = 5;

        celula.className = "empty-state";

        celula.textContent =
            "Não foi possível carregar os dados.";

    } finally {

        carregandoDashboard = false;

    }

}

// INICIAR DASHBOARD

async function iniciarDashboard() {

    const { data, error } = await db.auth.getUser();

    if (error || !data.user) return;

    const acesso = await db.rpc("usuario_autorizado");

    if (acesso.error || acesso.data !== true) return;

    await atualizarDashboard();

    window.addEventListener("focus", atualizarDashboard);

    window.addEventListener("pageshow", atualizarDashboard);

    setInterval(atualizarDashboard, 30000);

}

iniciarDashboard();