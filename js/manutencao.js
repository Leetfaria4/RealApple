const $ = id => document.getElementById(id);

const modal = $("modal-manutencao");

const form = $("form-manutencao");

let manutencoes = [];

let editandoId = null;

let salvando = false;

let carregando = false;

let erroManutencoes = "";

let autorizado = false;

const statusManutencao = {

    em_aberto: "Em aberto",

    em_manutencao: "Em manutenção",

    pronto: "Pronto",

    entregue: "Entregue",

    cancelado: "Cancelado"

};

const moeda = valor => Number(valor || 0)
    .toLocaleString("pt-BR", {

        style: "currency",

        currency: "BRL"

    });

function dataBrasil(data) {

    return new Date(data).toLocaleDateString("pt-BR", {

        timeZone: "America/Sao_Paulo"

    });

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

// CARREGAR MANUTENÇÕES

async function carregarManutencoes() {

    if (!autorizado || carregando || salvando) return;

    carregando = true;

    try {

        let registros = [];

        let pagina = 0;

        const limite = 500;

        while (true) {

            const { data, error } = await db
                .from("manutencoes")
                .select("*")
                .order("criado_em", {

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

        manutencoes = registros;

        erroManutencoes = "";

    } catch (error) {

        console.error(error);

        manutencoes = [];

        erroManutencoes =
            "Não foi possível carregar as manutenções.";

    } finally {

        carregando = false;

    }

    atualizarResumo();

    renderizarManutencoes();

}

// ATUALIZAR CARDS

function atualizarResumo() {

    const cards = {

        "total-aberto": "em_aberto",

        "total-manutencao": "em_manutencao",

        "total-pronto": "pronto",

        "total-entregue": "entregue"

    };

    Object.entries(cards).forEach(([id, status]) => {

        $(id).textContent = erroManutencoes

            ? "—"

            : manutencoes.filter(
                item => item.status === status
            ).length;

    });

}

// FILTRAR MANUTENÇÕES

function filtrarManutencoes() {

    const pesquisa = normalizar(

        $("pesquisa-manutencao").value

    );

    const numeros = somenteNumeros(pesquisa);

    const status = $("filtro-status").value;

    return manutencoes.filter(item => {

        if (status && item.status !== status) {

            return false;

        }

        if (!pesquisa) return true;

        const texto = normalizar([

            item.nome_cliente,

            item.telefone_cliente,

            item.aparelho,

            item.imei,

            item.problema,

            item.observacoes

        ].join(" "));

        if (texto.includes(pesquisa)) {

            return true;

        }

        const pesquisaNumerica =
            /^[\d\s()+.-]+$/.test(pesquisa);

        if (pesquisaNumerica && numeros) {

            return (

                somenteNumeros(
                    item.telefone_cliente
                ).includes(numeros) ||

                somenteNumeros(
                    item.imei
                ).includes(numeros)

            );

        }

        return false;

    });

}

// RENDERIZAR TABELA

function renderizarManutencoes() {

    const tabela = $("manutencao-body");

    tabela.replaceChildren();

    const registros = filtrarManutencoes();

    if (erroManutencoes || registros.length === 0) {

        const celula = tabela.insertRow().insertCell();

        celula.colSpan = 10;

        celula.className = "empty-state";

        celula.textContent = erroManutencoes ||

            "Nenhuma manutenção encontrada.";

        return;

    }

    registros.forEach(item => {

        const linha = tabela.insertRow();

        const valores = [

            dataBrasil(item.criado_em),

            item.nome_cliente,

            item.telefone_cliente || "—",

            item.aparelho,

            item.imei || "—",

            item.problema,

            moeda(item.valor)

        ];

        valores.forEach(valor => {

            linha.insertCell().textContent =
                valor ?? "—";

        });

        // STATUS

        const celulaStatus = linha.insertCell();

        const status = document.createElement("span");

        status.className =

            "manutencao-status manutencao-" +
            item.status;

        status.textContent =

            statusManutencao[item.status] ||
            item.status;

        celulaStatus.appendChild(status);

        // OBSERVAÇÕES

        linha.insertCell().textContent =

            item.observacoes || "—";

        // AÇÕES

        const acoes = linha.insertCell();

        const grupo = document.createElement("div");

        grupo.className = "manutencao-acoes";

        const editar = document.createElement("button");

        editar.type = "button";

        editar.textContent = "Editar / Status";

        editar.addEventListener("click", () => {

            editarManutencao(item.id);

        });

        grupo.appendChild(editar);

        acoes.appendChild(grupo);

    });

}

// NOVA MANUTENÇÃO

function novaManutencao() {

    if (!autorizado || salvando || modal.open) return;

    editandoId = null;

    form.reset();

    $("titulo-manutencao").textContent =

        "Nova manutenção";

    $("salvar-manutencao").textContent =

        "Cadastrar manutenção";

    $("status").value = "em_aberto";

    $("valor").value = "0";

    modal.showModal();

}

// EDITAR MANUTENÇÃO

function editarManutencao(id) {

    if (!autorizado || salvando || modal.open) return;

    const item = manutencoes.find(

        manutencao => manutencao.id === id

    );

    if (!item) {

        alert("Manutenção não encontrada.");

        return;

    }

    editandoId = id;

    form.reset();

    $("titulo-manutencao").textContent =

        "Editar manutenção";

    $("salvar-manutencao").textContent =

        "Salvar alterações";

    $("nome-cliente").value =

        item.nome_cliente || "";

    $("telefone-cliente").value =

        item.telefone_cliente || "";

    $("aparelho").value =

        item.aparelho || "";

    $("imei").value =

        item.imei || "";

    $("problema").value =

        item.problema || "";

    $("valor").value =

        item.valor ?? 0;

    $("status").value =

        item.status;

    $("observacoes").value =

        item.observacoes || "";

    modal.showModal();

}

// SALVAR MANUTENÇÃO

form.addEventListener("submit", async event => {

    event.preventDefault();

    if (!autorizado || salvando) return;

    const dados = {

        nome_cliente:

            $("nome-cliente").value.trim(),

        telefone_cliente:

            $("telefone-cliente").value.trim() || null,

        aparelho:

            $("aparelho").value.trim(),

        imei:

            $("imei").value.trim() || null,

        problema:

            $("problema").value.trim(),

        valor:

            Number($("valor").value || 0),

        status:

            $("status").value,

        observacoes:

            $("observacoes").value.trim() || null

    };

    if (

        !dados.nome_cliente ||

        !dados.aparelho ||

        !dados.problema

    ) {

        alert(
            "Preencha o nome do cliente, aparelho e problema."
        );

        return;

    }

    if (

        dados.imei &&

        !/^[0-9]{15}$/.test(dados.imei)

    ) {

        alert("O IMEI deve conter 15 números.");

        return;

    }

    if (

        !Number.isFinite(dados.valor) ||

        dados.valor < 0 ||

        dados.valor > 9999999999.99

    ) {

        alert("Informe um valor válido.");

        return;

    }

    if (

        !Object.prototype.hasOwnProperty.call(
            statusManutencao,
            dados.status
        )

    ) {

        alert("Selecione um status válido.");

        return;

    }

    dados.valor =

        Math.round(dados.valor * 100) / 100;

    if (

        dados.status === "cancelado" &&

        !confirm("Confirma o cancelamento desta manutenção?")

    ) {

        return;

    }

    const botao = $("salvar-manutencao");

    const textoOriginal = botao.textContent;

    const eraEdicao = Boolean(editandoId);

    salvando = true;

    botao.disabled = true;

    botao.textContent = "Salvando...";

    let sucesso = false;

    try {

        let resultado;

        if (editandoId) {

            resultado = await db

                .from("manutencoes")

                .update(dados)

                .eq("id", editandoId)

                .select("id")

                .single();

        } else {

            resultado = await db

                .from("manutencoes")

                .insert(dados)

                .select("id")

                .single();

        }

        if (resultado.error) {

            throw resultado.error;

        }

        if (!resultado.data?.id) {

            throw new Error(
                "O registro não foi confirmado."
            );

        }

        sucesso = true;

        modal.close();

        form.reset();

        editandoId = null;

        alert(

            eraEdicao

                ? "Manutenção atualizada com sucesso!"

                : "Manutenção cadastrada com sucesso!"

        );

    } catch (error) {

        console.error(error);

        alert(

            "Não foi possível confirmar o salvamento.\n" +

            "Confira os registros antes de tentar novamente.\n\n" +

            (error.message || "")

        );

        modal.close();

    } finally {

        salvando = false;

        botao.disabled = false;

        botao.textContent = textoOriginal;

    }

    await carregarManutencoes();

    if (!sucesso) {

        editandoId = null;

    }

});

// EVENTOS

$("nova-manutencao").addEventListener(

    "click", novaManutencao

);

$("fechar-manutencao").addEventListener(

    "click", () => {

        if (!salvando) modal.close();

    }

);

$("cancelar-manutencao").addEventListener(

    "click", () => {

        if (!salvando) modal.close();

    }

);

modal.addEventListener("cancel", event => {

    if (salvando) event.preventDefault();

});

$("pesquisa-manutencao").addEventListener(

    "input", renderizarManutencoes

);

$("filtro-status").addEventListener(

    "change", renderizarManutencoes

);

$("imei").addEventListener("input", () => {

    $("imei").value = somenteNumeros(

        $("imei").value

    ).slice(0, 15);

});

// INICIAR PÁGINA

async function iniciarManutencoes() {

    $("nova-manutencao").disabled = true;

    try {

        const { data, error } = await db.auth.getUser();

        if (error || !data.user) {

            throw new Error("Usuário não autenticado.");

        }

        const acesso = await db.rpc(

            "usuario_autorizado"

        );

        if (acesso.error || acesso.data !== true) {

            throw new Error("Acesso não autorizado.");

        }

        autorizado = true;

        await carregarManutencoes();

        $("nova-manutencao").disabled = false;

        window.addEventListener("focus", () => {

            if (!modal.open) {

                carregarManutencoes();

            }

        });

        setInterval(() => {

            if (!modal.open) {

                carregarManutencoes();

            }

        }, 30000);

    } catch (error) {

        console.error(error);

        erroManutencoes =

            "Não foi possível acessar as manutenções.";

        atualizarResumo();

        renderizarManutencoes();

    }

}

iniciarManutencoes();