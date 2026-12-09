const modal = document.getElementById("modal-cadastro");
const form = document.getElementById("form-estoque");
const tipo = document.getElementById("tipo");
const camposSeminovo = document.getElementById("campos-seminovo");
const pesquisa = document.getElementById("pesquisa");

let categoriaAtual = "lacrado";
let editandoId = null;
let aparelhos = [];
let salvando = false;
let erroEstoque = "";

// CONSULTAR ESTOQUE ONLINE

async function carregarEstoque() {

    try {

        const { data, error } = await db
            .from("estoque")
            .select("*")
            .eq("status", "disponivel")
            .order("criado_em", { ascending: false });

        if (error) throw error;

        aparelhos = data || [];
        erroEstoque = "";

    } catch (error) {

        console.error(error);

        erroEstoque =
            "Não foi possível carregar o estoque.";

    }

    renderizarEstoque();

}

// CAMPOS DOS SEMINOVOS

function atualizarCampos() {

    camposSeminovo.hidden = tipo.value !== "seminovo";

}

tipo.addEventListener("change", atualizarCampos);

// ABRIR CADASTRO

document.getElementById("abrir-cadastro")
    .addEventListener("click", () => {

        if (salvando) return;

        form.reset();
        editandoId = null;

        tipo.value = categoriaAtual;

        document.getElementById("modal-titulo")
            .textContent = "Cadastrar aparelho";

        document.getElementById("salvar-aparelho")
            .textContent = "Cadastrar aparelho";

        atualizarCampos();

        modal.showModal();

    });

document.getElementById("fechar-cadastro")
    .addEventListener("click", () => {

        if (!salvando) modal.close();

    });

modal.addEventListener("cancel", event => {

    if (salvando) event.preventDefault();

});

// ABAS LACRADOS E SEMINOVOS

document.querySelectorAll(".tab").forEach(tab => {

    tab.addEventListener("click", () => {

        categoriaAtual = tab.dataset.tipo;

        document.querySelectorAll(".tab").forEach(t => {
            t.classList.remove("active");
        });

        tab.classList.add("active");

        renderizarEstoque();

    });

});

// CADASTRAR OU EDITAR APARELHO

form.addEventListener("submit", async event => {

    event.preventDefault();

    if (salvando) return;

    const seminovo = tipo.value === "seminovo";

    const bateria = document.getElementById("bateria").value;

    const imei = document.getElementById("imei").value.trim();

    const aparelho = {

        tipo: tipo.value,

        modelo: document.getElementById("modelo").value.trim(),

        armazenamento:
            document.getElementById("armazenamento").value,

        cor: document.getElementById("cor").value.trim(),

        bateria: seminovo && bateria !== ""
            ? Number(bateria)
            : null,

        pecas: seminovo
            ? document.getElementById("pecas").value.trim() || null
            : null,

        imei: seminovo
            ? imei || null
            : null,

        observacoes: seminovo
            ? document.getElementById("observacoes").value.trim() || null
            : null

    };

    if (!aparelho.modelo || !aparelho.cor ||
        !aparelho.armazenamento) {

        alert("Preencha os campos obrigatórios.");
        return;

    }

    if (seminovo && imei && !/^\d{15}$/.test(imei)) {

        alert("O IMEI deve conter exatamente 15 números.");
        return;

    }

    if (aparelho.bateria !== null &&
        (!Number.isInteger(aparelho.bateria) ||
        aparelho.bateria < 0 ||
        aparelho.bateria > 100)) {

        alert("Informe uma porcentagem de bateria válida.");
        return;

    }

    const botao = document.getElementById("salvar-aparelho");

    salvando = true;
    botao.disabled = true;
    botao.textContent = "Salvando...";

    try {

        let resultado;

        if (editandoId) {

            resultado = await db
                .from("estoque")
                .update(aparelho)
                .eq("id", editandoId)
                .eq("status", "disponivel")
                .select("id")
                .single();

        } else {

            resultado = await db
                .from("estoque")
                .insert(aparelho)
                .select("id")
                .single();

        }

        if (resultado.error) throw resultado.error;

        categoriaAtual = aparelho.tipo;

        document.querySelectorAll(".tab").forEach(tab => {

            tab.classList.toggle(
                "active",
                tab.dataset.tipo === categoriaAtual
            );

        });

        modal.close();

        form.reset();

        pesquisa.value = "";

        editandoId = null;

        await carregarEstoque();

    } catch (error) {

        console.error(error);

        if (error.code === "23505") {

            alert("Já existe um aparelho com esse IMEI no estoque.");

        } else {

            alert(
                "Não foi possível salvar o aparelho. " +
                "Verifique a conexão e tente novamente."
            );

        }

    } finally {

        salvando = false;
        botao.disabled = false;

        botao.textContent = editandoId
            ? "Salvar alterações"
            : "Cadastrar aparelho";

    }

});

// EDITAR APARELHO

function editarAparelho(id) {

    if (salvando) return;

    const aparelho = aparelhos.find(item => item.id === id);

    if (!aparelho) return;

    form.reset();

    editandoId = id;

    const campos = [
        "tipo",
        "modelo",
        "armazenamento",
        "cor",
        "bateria",
        "pecas",
        "imei",
        "observacoes"
    ];

    campos.forEach(campo => {

        const elemento = document.getElementById(campo);

        elemento.value = aparelho[campo] ?? "";

    });

    document.getElementById("modal-titulo")
        .textContent = "Editar aparelho";

    document.getElementById("salvar-aparelho")
        .textContent = "Salvar alterações";

    atualizarCampos();

    modal.showModal();

}

// RENDERIZAR TABELA

function renderizarEstoque() {

    const head = document.getElementById("estoque-head");
    const body = document.getElementById("estoque-body");

    const seminovo = categoriaAtual === "seminovo";
    const termo = pesquisa.value.toLowerCase().trim();

    const filtrados = aparelhos.filter(item => {

        const texto = [
            item.modelo,
            item.cor,
            item.armazenamento,
            item.imei
        ].join(" ").toLowerCase();

        return item.tipo === categoriaAtual &&
               texto.includes(termo);

    });

    const colunas = [
        "Modelo",
        "Armazenamento",
        "Cor"
    ];

    if (seminovo) {

        colunas.push(
            "Bateria",
            "Peças trocadas",
            "IMEI",
            "Observações"
        );

    }

    colunas.push("Status", "Ações");

    head.replaceChildren();
    body.replaceChildren();

    const linhaHead = head.insertRow();

    colunas.forEach(coluna => {

        const th = document.createElement("th");

        th.textContent = coluna;

        linhaHead.appendChild(th);

    });

    if (erroEstoque || filtrados.length === 0) {

        const linha = body.insertRow();
        const celula = linha.insertCell();

        celula.colSpan = colunas.length;
        celula.className = "empty-state";

        celula.textContent = erroEstoque ||
            "Nenhum aparelho encontrado.";

        return;

    }

    filtrados.forEach(aparelho => {

        const linha = body.insertRow();

        const valores = [
            aparelho.modelo,
            aparelho.armazenamento,
            aparelho.cor
        ];

        if (seminovo) {

            valores.push(

                aparelho.bateria !== null
                    ? aparelho.bateria + "%"
                    : "—",

                aparelho.pecas || "—",

                aparelho.imei || "—",

                aparelho.observacoes || "—"

            );

        }

        valores.forEach(valor => {

            linha.insertCell().textContent = valor;

        });

        const status = document.createElement("span");

        status.className = "status-disponivel";
        status.textContent = "Disponível";

        linha.insertCell().appendChild(status);

        const acoes = linha.insertCell();

        acoes.className = "acoes-estoque";

        const editar = document.createElement("button");

        editar.className = "btn-editar";
        editar.textContent = "Editar";

        editar.addEventListener("click", () => {

            editarAparelho(aparelho.id);

        });

        const vender = document.createElement("button");

        vender.className = "btn-vender";
        vender.textContent = "Vender";

        vender.addEventListener("click", () => {

        window.location.href =
        "vendas.html?aparelho=" +
        encodeURIComponent(aparelho.id);

        });
        
        acoes.append(editar, vender);

    });

}

// PESQUISA

pesquisa.addEventListener("input", renderizarEstoque);

// INICIAR ESTOQUE

async function iniciarEstoque() {

    const { data, error } = await db.auth.getUser();

    if (error || !data.user) return;

    const acesso = await db.rpc("usuario_autorizado");

    if (acesso.error || acesso.data !== true) return;

    await carregarEstoque();

    // Atualizar ao retornar à página

    window.addEventListener("focus", carregarEstoque);

    // Atualizar estoque a cada 30 segundos

    setInterval(carregarEstoque, 30000);

}

iniciarEstoque();