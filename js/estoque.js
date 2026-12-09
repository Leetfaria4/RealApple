const modal = document.getElementById("modal-cadastro");
const form = document.getElementById("form-estoque");
const tipo = document.getElementById("tipo");
const camposSeminovo = document.getElementById("campos-seminovo");
const pesquisa = document.getElementById("pesquisa");

let categoriaAtual = "lacrado";
let editandoId = null;

// Armazenamento temporário para testes
let aparelhos = JSON.parse(
    localStorage.getItem("realAppleEstoque") || "[]"
);

function salvarEstoque() {
    localStorage.setItem(
        "realAppleEstoque",
        JSON.stringify(aparelhos)
    );
}

function atualizarCampos() {
    camposSeminovo.hidden = tipo.value !== "seminovo";
}

tipo.addEventListener("change", atualizarCampos);

document.getElementById("abrir-cadastro")
    .addEventListener("click", () => {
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
    .addEventListener("click", () => modal.close());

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

form.addEventListener("submit", event => {

    event.preventDefault();

    const seminovo = tipo.value === "seminovo";

    const aparelho = {
        id: editandoId || crypto.randomUUID(),
        tipo: tipo.value,
        modelo: document.getElementById("modelo").value.trim(),
        armazenamento: document.getElementById("armazenamento").value,
        cor: document.getElementById("cor").value.trim(),
        bateria: seminovo ? document.getElementById("bateria").value : "",
        pecas: seminovo ? document.getElementById("pecas").value : "",
        imei: seminovo ? document.getElementById("imei").value : "",
        observacoes: seminovo ? document.getElementById("observacoes").value : ""
    };

    if (!aparelho.modelo || !aparelho.cor) return;

    if (editandoId) {
        aparelhos = aparelhos.map(item =>
            item.id === editandoId ? aparelho : item
        );
    } else {
        aparelhos.push(aparelho);
    }

    salvarEstoque();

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

    renderizarEstoque();

});

function editarAparelho(id) {

    const aparelho = aparelhos.find(item => item.id === id);

    if (!aparelho) return;

    editandoId = id;

    Object.entries(aparelho).forEach(([campo, valor]) => {

        const elemento = document.getElementById(campo);

        if (elemento) elemento.value = valor;

    });

    document.getElementById("modal-titulo")
        .textContent = "Editar aparelho";

    document.getElementById("salvar-aparelho")
        .textContent = "Salvar alterações";

    atualizarCampos();
    modal.showModal();

}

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
        colunas.push("Bateria", "Peças trocadas", "IMEI", "Observações");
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

    if (filtrados.length === 0) {

        const linha = body.insertRow();
        const celula = linha.insertCell();

        celula.colSpan = colunas.length;
        celula.className = "empty-state";
        celula.textContent = "Nenhum aparelho encontrado.";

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
                aparelho.bateria !== "" ? aparelho.bateria + "%" : "—",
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
            alert("A integração com vendas será configurada na próxima etapa.");
        });

        acoes.append(editar, vender);

    });

}

pesquisa.addEventListener("input", renderizarEstoque);

renderizarEstoque();