const $ = id => document.getElementById(id);

let vendedores = [];
let editandoId = null;
let salvando = false;
let erroVendedores = "";

// CARREGAR VENDEDORES

async function carregarVendedores() {

    const { data, error } = await db
        .from("vendedores")
        .select("*")
        .order("nome");

    if (error) {

        console.error(error);
        erroVendedores = "Não foi possível carregar os vendedores.";

    } else {

        vendedores = data || [];
        erroVendedores = "";

    }

    renderizarVendedores();

}

// CADASTRAR OU EDITAR

$("form-vendedor").addEventListener("submit", async event => {

    event.preventDefault();

    if (salvando) return;

    const nome = $("nome-vendedor").value.trim();

    if (!nome) return;

    salvando = true;

    $("salvar-vendedor").disabled = true;
    $("salvar-vendedor").textContent = "Salvando...";

    try {

        let resultado;

        if (editandoId) {

            resultado = await db
                .from("vendedores")
                .update({ nome })
                .eq("id", editandoId)
                .select("id")
                .single();

        } else {

            resultado = await db
                .from("vendedores")
                .insert({
                    nome,
                    ativo: true
                })
                .select("id")
                .single();

        }

        if (resultado.error) throw resultado.error;

        editandoId = null;

        $("form-vendedor").reset();

        await carregarVendedores();

    } catch (error) {

        console.error(error);

        if (error.code === "23505") {

            alert("Já existe um vendedor com esse nome.");

        } else {

            alert("Não foi possível salvar o vendedor.");

        }

    } finally {

        salvando = false;

        $("salvar-vendedor").disabled = false;

        $("salvar-vendedor").textContent = editandoId
            ? "Salvar alterações"
            : "+ Adicionar vendedor";

    }

});

// EDITAR VENDEDOR

function editarVendedor(id) {

    if (salvando) return;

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

// ATIVAR OU DESATIVAR

async function alterarStatus(id) {

    if (salvando) return;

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

    salvando = true;

    try {

        const { error } = await db
            .from("vendedores")
            .update({
                ativo: !vendedor.ativo
            })
            .eq("id", id)
            .select("id")
            .single();

        if (error) throw error;

        await carregarVendedores();

    } catch (error) {

        console.error(error);

        alert("Não foi possível alterar o status.");

    } finally {

        salvando = false;

    }

}

// RENDERIZAR VENDEDORES

function renderizarVendedores() {

    const tabela = $("lista-vendedores");

    tabela.replaceChildren();

    if (erroVendedores || vendedores.length === 0) {

        const celula = tabela.insertRow().insertCell();

        celula.colSpan = 3;
        celula.className = "empty-state";

        celula.textContent = erroVendedores ||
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

// INICIAR

async function iniciarConfiguracoes() {

    const { data, error } = await db.auth.getUser();

    if (error || !data.user) return;

    const acesso = await db.rpc("usuario_autorizado");

    if (acesso.error || acesso.data !== true) return;

    await carregarVendedores();

    window.addEventListener("focus", carregarVendedores);

}

iniciarConfiguracoes();