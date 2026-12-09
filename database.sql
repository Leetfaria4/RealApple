BEGIN;

-- REAL APPLE PINHALZINHO
-- BANCO DE DADOS

-- =====================================
-- 1. VENDEDORES
-- =====================================

CREATE TABLE public.vendedores (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    nome TEXT NOT NULL CHECK (btrim(nome) <> ''),
    ativo BOOLEAN NOT NULL DEFAULT TRUE,
    criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX vendedores_nome_unico
ON public.vendedores (lower(btrim(nome)));

-- =====================================
-- 2. ESTOQUE DE CELULARES
-- =====================================

CREATE TABLE public.estoque (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    tipo TEXT NOT NULL
        CHECK (tipo IN ('lacrado', 'seminovo')),

    modelo TEXT NOT NULL
        CHECK (btrim(modelo) <> ''),

    armazenamento TEXT NOT NULL
        CHECK (btrim(armazenamento) <> ''),

    cor TEXT NOT NULL
        CHECK (btrim(cor) <> ''),

    bateria INTEGER
        CHECK (bateria BETWEEN 0 AND 100),

    pecas TEXT,
    imei TEXT,
    observacoes TEXT,

    status TEXT NOT NULL DEFAULT 'disponivel'
        CHECK (status IN ('disponivel', 'vendido')),

    criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CHECK (
        tipo = 'seminovo' OR (
            bateria IS NULL
            AND pecas IS NULL
            AND imei IS NULL
            AND observacoes IS NULL
        )
    ),

    CHECK (
        imei IS NULL OR imei ~ '^[0-9]{15}$'
    )
);

CREATE UNIQUE INDEX estoque_imei_disponivel
ON public.estoque (imei)
WHERE imei IS NOT NULL
AND status = 'disponivel';

-- =====================================
-- 3. VENDAS
-- =====================================

CREATE TABLE public.vendas (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    aparelho_id UUID
        REFERENCES public.estoque(id),

    vendedor_id UUID NOT NULL
        REFERENCES public.vendedores(id),

    vendedor TEXT NOT NULL,

    categoria TEXT NOT NULL
        CHECK (
            categoria IN (
                'lacrado',
                'seminovo',
                'acessorio',
                'servico',
                'outros'
            )
        ),

    produto TEXT NOT NULL,

    quantidade INTEGER NOT NULL DEFAULT 1
        CHECK (quantidade > 0),

    valor_unitario NUMERIC(12,2) NOT NULL
        CHECK (valor_unitario > 0),

    total NUMERIC(14,2)
        GENERATED ALWAYS AS (
            quantidade * valor_unitario
        ) STORED,

    pagamento TEXT NOT NULL
        CHECK (
            pagamento IN (
                'Pix',
                'Dinheiro',
                'Crédito',
                'Débito',
                'Misto'
            )
        ),

    pix NUMERIC(14,2) NOT NULL DEFAULT 0
        CHECK (pix >= 0),

    dinheiro NUMERIC(14,2) NOT NULL DEFAULT 0
        CHECK (dinheiro >= 0),

    credito NUMERIC(14,2) NOT NULL DEFAULT 0
        CHECK (credito >= 0),

    debito NUMERIC(14,2) NOT NULL DEFAULT 0
        CHECK (debito >= 0),

    observacoes TEXT,

    aparelho JSONB,

    data TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    registrado_por UUID NOT NULL
        REFERENCES auth.users(id),

    CHECK (
        pix + dinheiro + credito + debito = total
    ),

    CHECK (
        (
            categoria IN ('lacrado', 'seminovo')
            AND aparelho_id IS NOT NULL
            AND quantidade = 1
        )
        OR
        (
            categoria IN ('acessorio', 'servico', 'outros')
            AND aparelho_id IS NULL
        )
    ),

    UNIQUE (aparelho_id)
);

CREATE INDEX vendas_data_idx
ON public.vendas (data DESC);

CREATE INDEX vendas_vendedor_idx
ON public.vendas (vendedor_id);

CREATE INDEX estoque_status_idx
ON public.estoque (status, tipo);

-- =====================================
-- 4. USUÁRIOS AUTORIZADOS
-- =====================================

CREATE TABLE public.usuarios_autorizados (
    usuario_id UUID PRIMARY KEY
        REFERENCES auth.users(id) ON DELETE CASCADE
);

-- =====================================
-- 5. SEGURANÇA
-- =====================================

ALTER TABLE public.estoque
ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.vendedores
ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.vendas
ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.usuarios_autorizados
ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE
    public.estoque,
    public.vendedores,
    public.vendas,
    public.usuarios_autorizados
FROM PUBLIC, anon, authenticated;

GRANT SELECT
ON public.usuarios_autorizados
TO authenticated;

CREATE POLICY consultar_proprio_acesso
ON public.usuarios_autorizados
FOR SELECT TO authenticated
USING (usuario_id = auth.uid());

CREATE FUNCTION public.usuario_autorizado()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.usuarios_autorizados
        WHERE usuario_id = auth.uid()
    );
$$;

REVOKE ALL ON FUNCTION public.usuario_autorizado()
FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.usuario_autorizado()
TO authenticated;

-- Permissões do estoque

GRANT SELECT ON public.estoque
TO authenticated;

GRANT INSERT (
    tipo, modelo, armazenamento, cor,
    bateria, pecas, imei, observacoes
)
ON public.estoque TO authenticated;

GRANT UPDATE (
    tipo, modelo, armazenamento, cor,
    bateria, pecas, imei, observacoes
)
ON public.estoque TO authenticated;

CREATE POLICY consultar_estoque
ON public.estoque
FOR SELECT TO authenticated
USING (public.usuario_autorizado());

CREATE POLICY cadastrar_estoque
ON public.estoque
FOR INSERT TO authenticated
WITH CHECK (
    public.usuario_autorizado()
    AND status = 'disponivel'
);

CREATE POLICY editar_estoque
ON public.estoque
FOR UPDATE TO authenticated
USING (
    public.usuario_autorizado()
    AND status = 'disponivel'
)
WITH CHECK (
    public.usuario_autorizado()
    AND status = 'disponivel'
);

-- Permissões dos vendedores

GRANT SELECT ON public.vendedores
TO authenticated;

GRANT INSERT (nome, ativo)
ON public.vendedores TO authenticated;

GRANT UPDATE (nome, ativo)
ON public.vendedores TO authenticated;

CREATE POLICY consultar_vendedores
ON public.vendedores
FOR SELECT TO authenticated
USING (public.usuario_autorizado());

CREATE POLICY cadastrar_vendedores
ON public.vendedores
FOR INSERT TO authenticated
WITH CHECK (public.usuario_autorizado());

CREATE POLICY editar_vendedores
ON public.vendedores
FOR UPDATE TO authenticated
USING (public.usuario_autorizado())
WITH CHECK (public.usuario_autorizado());

-- Permissões das vendas

GRANT SELECT ON public.vendas
TO authenticated;

CREATE POLICY consultar_vendas
ON public.vendas
FOR SELECT TO authenticated
USING (public.usuario_autorizado());

-- =====================================
-- 6. REGISTRAR VENDA COM SEGURANÇA
-- =====================================

CREATE FUNCTION public.registrar_venda(
    p_vendedor_id UUID,
    p_categoria TEXT,
    p_produto TEXT,
    p_quantidade INTEGER,
    p_valor_unitario NUMERIC,
    p_pagamento TEXT,
    p_pix NUMERIC DEFAULT 0,
    p_dinheiro NUMERIC DEFAULT 0,
    p_credito NUMERIC DEFAULT 0,
    p_debito NUMERIC DEFAULT 0,
    p_aparelho_id UUID DEFAULT NULL,
    p_observacoes TEXT DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_aparelho public.estoque%ROWTYPE;
    v_vendedor TEXT;
    v_produto TEXT;
    v_total NUMERIC;
    v_venda_id UUID;
    v_dados_aparelho JSONB;
    v_usuario UUID;
BEGIN

    v_usuario := auth.uid();

    IF v_usuario IS NULL OR NOT EXISTS (
        SELECT 1
        FROM public.usuarios_autorizados
        WHERE usuario_id = v_usuario
    ) THEN
        RAISE EXCEPTION 'Acesso não autorizado.';
    END IF;

    SELECT nome INTO v_vendedor
    FROM public.vendedores
    WHERE id = p_vendedor_id
    AND ativo = TRUE
    FOR SHARE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Vendedor inválido ou inativo.';
    END IF;

    IF p_categoria IS NULL OR p_categoria NOT IN (
        'lacrado', 'seminovo',
        'acessorio', 'servico', 'outros'
    ) THEN
        RAISE EXCEPTION 'Categoria inválida.';
    END IF;

    IF p_quantidade IS NULL
       OR p_quantidade < 1
       OR p_valor_unitario IS NULL
       OR p_valor_unitario <= 0
       OR p_valor_unitario > 9999999999.99
       OR p_valor_unitario <> round(p_valor_unitario, 2)
    THEN
        RAISE EXCEPTION 'Quantidade ou valor inválido.';
    END IF;

    v_total := p_quantidade * p_valor_unitario;

    IF p_pix IS NULL
       OR p_dinheiro IS NULL
       OR p_credito IS NULL
       OR p_debito IS NULL
       OR LEAST(
           p_pix, p_dinheiro, p_credito, p_debito
       ) < 0
       OR p_pix <> round(p_pix, 2)
       OR p_dinheiro <> round(p_dinheiro, 2)
       OR p_credito <> round(p_credito, 2)
       OR p_debito <> round(p_debito, 2)
    THEN
        RAISE EXCEPTION 'Valores de pagamento inválidos.';
    END IF;

    IF p_pix + p_dinheiro + p_credito + p_debito
       <> v_total THEN
        RAISE EXCEPTION
        'A soma dos pagamentos deve ser igual ao total.';
    END IF;

    IF p_pagamento IS NULL OR NOT (
        (p_pagamento = 'Pix' AND p_pix = v_total)
        OR
        (p_pagamento = 'Dinheiro' AND p_dinheiro = v_total)
        OR
        (p_pagamento = 'Crédito' AND p_credito = v_total)
        OR
        (p_pagamento = 'Débito' AND p_debito = v_total)
        OR
        (
            p_pagamento = 'Misto'
            AND (
                (p_pix > 0)::INTEGER
                + (p_dinheiro > 0)::INTEGER
                + (p_credito > 0)::INTEGER
                + (p_debito > 0)::INTEGER
            ) >= 2
        )
    ) THEN
        RAISE EXCEPTION 'Forma de pagamento inválida.';
    END IF;

    v_produto := btrim(p_produto);

    IF p_categoria IN ('lacrado', 'seminovo') THEN

        IF p_quantidade <> 1 THEN
            RAISE EXCEPTION
            'Registre um aparelho por venda.';
        END IF;

        SELECT * INTO v_aparelho
        FROM public.estoque
        WHERE id = p_aparelho_id
        AND status = 'disponivel'
        AND tipo = p_categoria
        FOR UPDATE;

        IF NOT FOUND THEN
            RAISE EXCEPTION
            'Aparelho indisponível no estoque.';
        END IF;

        v_produto :=
            v_aparelho.modelo || ' - ' ||
            v_aparelho.armazenamento || ' - ' ||
            v_aparelho.cor;

        v_dados_aparelho := to_jsonb(v_aparelho);

        UPDATE public.estoque
        SET status = 'vendido'
        WHERE id = p_aparelho_id;

    ELSE

        IF p_aparelho_id IS NOT NULL THEN
            RAISE EXCEPTION
            'Acessórios não possuem vínculo com estoque.';
        END IF;

    END IF;

    IF v_produto IS NULL OR v_produto = '' THEN
        RAISE EXCEPTION 'Informe o produto.';
    END IF;

    INSERT INTO public.vendas (
        aparelho_id,
        vendedor_id,
        vendedor,
        categoria,
        produto,
        quantidade,
        valor_unitario,
        pagamento,
        pix,
        dinheiro,
        credito,
        debito,
        observacoes,
        aparelho,
        registrado_por
    )
    VALUES (
        p_aparelho_id,
        p_vendedor_id,
        v_vendedor,
        p_categoria,
        v_produto,
        p_quantidade,
        p_valor_unitario,
        p_pagamento,
        p_pix,
        p_dinheiro,
        p_credito,
        p_debito,
        p_observacoes,
        v_dados_aparelho,
        v_usuario
    )
    RETURNING id INTO v_venda_id;

    RETURN v_venda_id;

END;
$$;

REVOKE ALL ON FUNCTION public.registrar_venda(
    UUID, TEXT, TEXT, INTEGER, NUMERIC,
    TEXT, NUMERIC, NUMERIC, NUMERIC,
    NUMERIC, UUID, TEXT
)
FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.registrar_venda(
    UUID, TEXT, TEXT, INTEGER, NUMERIC,
    TEXT, NUMERIC, NUMERIC, NUMERIC,
    NUMERIC, UUID, TEXT
)
TO authenticated;

COMMIT;