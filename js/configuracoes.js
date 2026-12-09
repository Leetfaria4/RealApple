const $ = id => document.getElementById(id);

let vendedores = JSON.parse(
    localStorage.getItem("realAppleVendedores") || "[]"
);

let editandoId = null;

function salvarVendedores() {

    localStorage.setItem(
        "realAppleVendedores",
        JSON.stringify(vendedores)
    );

}

$("form-vendedor").addEventListener("submit", event => {

    event.preventDefault();

    const nome = $("nome-vendedor").value.trim();

    if (!nome) return;

    const duplicado = vendedores.some(vendedor =>
        vendedor.nome.toLowerCase() === nome.toLowerCase() &&
        vendedor.id !== editandoId
    );

    if (duplicado) {
        alert("Já existe um vendedor com esse nome.");
        return;
    }

    if (editandoId) {

        vendedores = vendedores.map(vendedor =>
            vendedor.id === editandoId
                ? { ...vendedor, nome }
                : vendedor
        );

    } else {

        vendedores.push({
            id: crypto.randomUUID(),
            nome: nome,
            ativo: true
        });

    }

    salvarVendedores();

    editandoId = null;

    $("form-vendedor").reset();

    $("salvar-vendedor").textContent =
        "+ Adicionar vendedor";

    renderizarVendedores();

});

function editarVendedor(id) {

    const vendedor = vendedores.find(
        item => item.id === id
    );

    if (!vendedor) return;

    editandoId = id;

    $("nome-vendedor").value = vendedor.nome;

    $("salvar-vendedor").textContent =
        "Salvar alterações";

    $("nome-vendedor").focus();

}

function alterarStatus(id) {

    const vendedor = vendedores.find(
        item => item.id === id
    );

    if (!vendedor) return;

    const acao = vendedor.ativo
        ? "desativar"
        : "ativar";

    if (!confirm(`Deseja ${acao} ${vendedor.nome}?`)) {
        return;
    }

    vendedor.ativo = !vendedor.ativo;

    salvarVendedores();
    renderizarVendedores();

}

function renderizarVendedores() {

    const tabela = $("lista-vendedores");

    tabela.replaceChildren();

    if (vendedores.length === 0) {

        const celula = tabela.insertRow().insertCell();

        celula.colSpan = 3;
        celula.className = "empty-state";

        celula.textContent =
            "Nenhum vendedor cadastrado.";

        return;

    }

    [...vendedores].sort((a, b) =>
        a.nome.localeCompare(b.nome, "pt-BR")
    ).forEach(vendedor => {

        const linha = tabela.insertRow();

        linha.insertCell().textContent = vendedor.nome;

        const status = document.createElement("span");

        status.className = vendedor.ativo
            ? "status-disponivel"
            : "status-inativo";

        status.textContent = vendedor.ativo
            ? "Ativo"
            : "Inativo";

        linha.insertCell().appendChild(status);

        const acoes = linha.insertCell();

        acoes.className = "acoes-estoque";

        const editar = document.createElement("button");

        editar.className = "btn-editar";
        editar.textContent = "Editar";

        editar.addEventListener("click", () => {
            editarVendedor(vendedor.id);
        });

        const alterar = document.createElement("button");

        alterar.className = vendedor.ativo
            ? "btn-desativar"
            : "btn-ativar";

        alterar.textContent = vendedor.ativo
            ? "Desativar"
            : "Ativar";

        alterar.addEventListener("click", () => {
            alterarStatus(vendedor.id);
        });

        acoes.append(editar, alterar);

    });

}

renderizarVendedores();