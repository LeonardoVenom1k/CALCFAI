const LIMITE_NOTA = 10000;
const SOMA_APROVACAO = 14000;
const CHAVE_MATERIAS = 'calcfai.materias.v1';
const LIMITES_FALTAS = { 1: 8, 2: 18 };
const formato = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 });

function pontos(centesimos) {
    return formato.format(centesimos / 100);
}

function lerNota(texto) {
    const valor = texto.trim();
    if (valor === '') return null;
    if (!/^(?:\d+(?:[.,]\d{1,2})?|[.,]\d{1,2})$/.test(valor)) return NaN;

    const nota = Math.round(Number(valor.replace(',', '.')) * 100);
    return nota <= LIMITE_NOTA ? nota : NaN;
}

function avaliar(notas) {
    if (notas.some(Number.isNaN)) {
        return ['erro', 'Informe notas de 0 a 100 com até duas casas decimais.'];
    }

    const preenchidas = notas.filter(nota => nota !== null);
    const soma = preenchidas.reduce((total, nota) => total + nota, 0);
    const falta = SOMA_APROVACAO - soma;

    if (preenchidas.length === 0) {
        return ['', 'Preencha as notas dos dois bimestres.'];
    }

    if (preenchidas.length === 1) {
        const mensagem = falta > LIMITE_NOTA
            ? `Faltam ${pontos(falta)} pontos para passar direto. O bimestre restante vale até 100.`
            : `Faltam ${pontos(falta)} pontos no outro bimestre para passar direto.`;
        return ['', mensagem, 'Preencha a outra nota para ver o resultado do exame final.'];
    }

    const total = `Soma dos bimestres: ${pontos(soma)} de 200 pontos.`;
    if (falta <= 0) {
        return ['aprovado', total, 'Aprovado direto. Exame final dispensado.'];
    }

    // (500 - média bimestral × 6) / 4, em centésimos de ponto.
    const exame = Math.ceil((50000 - 3 * soma) / 4);
    const situacao = exame > LIMITE_NOTA
        ? `Exame final: seriam necessários ${pontos(exame)} pontos, acima do máximo de 100.`
        : `Exame final: você precisa de pelo menos ${pontos(exame)} pontos.`;

    return [
        exame > LIMITE_NOTA ? 'erro' : 'exame',
        total,
        `Faltaram ${pontos(falta)} pontos para passar direto.`,
        situacao,
    ];
}

function atualizarResultado(campos, resultado) {
    const notas = campos.map(campo => {
        const nota = lerNota(campo.value);
        campo.setAttribute('aria-invalid', String(Number.isNaN(nota)));
        return nota;
    });
    const [estado, ...mensagens] = avaliar(notas);
    resultado.dataset.estado = estado;
    resultado.replaceChildren(...mensagens.map(mensagem => {
        const linha = document.createElement('p');
        linha.textContent = mensagem;
        return linha;
    }));
}

function iniciarCalculadora() {
    const camposCalculadora = [document.querySelector('#nota1'), document.querySelector('#nota2')];
    const resultadoCalculadora = document.querySelector('#resultado');
    for (const campo of camposCalculadora) {
        campo.addEventListener('input', () => atualizarResultado(camposCalculadora, resultadoCalculadora));
    }
    atualizarResultado(camposCalculadora, resultadoCalculadora);
}

function iniciarMaterias() {
    const lista = document.querySelector('#materias');
    const listaVazia = document.querySelector('#lista-vazia');
    const modelo = document.querySelector('#modelo-materia');
    const formulario = document.querySelector('#form-materia');
    const campoNome = document.querySelector('#nome-materia');
    const aviso = document.querySelector('#aviso-armazenamento');
    const filtroAno = document.querySelector('#filtro-ano');
    const filtroSemestre = document.querySelector('#filtro-semestre');
    const busca = document.querySelector('#busca-materia');
    const confirmacao = document.querySelector('#confirmacao-materia');
    const tituloConfirmacao = document.querySelector('#titulo-confirmacao');
    const textoConfirmacao = document.querySelector('#texto-confirmacao');
    const botaoConfirmar = document.querySelector('#confirmar-materia');
    let acaoConfirmada;
    const hoje = new Date();
    formulario.querySelector('[name="ano"]').value = hoje.getFullYear();
    formulario.querySelector('[name="semestre"]').value = hoje.getMonth() < 6 ? '1' : '2';

    function pedirConfirmacao(titulo, texto, rotulo, situacao, acao) {
        tituloConfirmacao.textContent = titulo;
        textoConfirmacao.textContent = texto;
        botaoConfirmar.textContent = rotulo;
        botaoConfirmar.dataset.situacao = situacao;
        acaoConfirmada = acao;
        confirmacao.returnValue = '';
        confirmacao.showModal();
    }

    confirmacao.addEventListener('close', () => {
        const acao = acaoConfirmada;
        acaoConfirmada = undefined;
        if (confirmacao.returnValue === 'confirmar') acao();
    });

    function mostrarAviso(mensagem) {
        aviso.textContent = mensagem;
        aviso.hidden = mensagem === '';
    }

    function carregarMaterias() {
        try {
            const dados = JSON.parse(localStorage.getItem(CHAVE_MATERIAS) ?? '[]');
            return dados.filter(materia =>
                typeof materia?.nome === 'string' && materia.nome.trim() &&
                Array.isArray(materia.notas) && materia.notas.length === 2 &&
                materia.notas.every(nota => typeof nota === 'string')
            );
        } catch {
            mostrarAviso('Não foi possível recuperar as matérias salvas neste navegador.');
            return [];
        }
    }

    const materias = carregarMaterias();

    function temPeriodo(materia) {
        return Number.isInteger(materia.ano) && materia.ano >= 1900 && materia.ano <= 9999 &&
            (materia.semestre === 1 || materia.semestre === 2);
    }

    function definirPeriodo(materia, form) {
        materia.ano = Number(form.querySelector('[name="ano"]').value);
        materia.semestre = Number(form.querySelector('[name="semestre"]').value);
    }

    function salvarMaterias() {
        try {
            localStorage.setItem(CHAVE_MATERIAS, JSON.stringify(materias));
            mostrarAviso('');
        } catch {
            mostrarAviso('Não foi possível salvar as alterações neste navegador.');
        }
    }

    function normalizarBusca(texto) {
        return texto.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('pt-BR').trim();
    }

    function configurarFrequencia(item, materia) {
        const aulas = item.querySelector('.aulas-semana');
        const faltas = item.querySelector('.total-faltas');
        const saldo = item.querySelector('.saldo-faltas');
        aulas.value = materia.aulasPorSemana ?? '';
        faltas.value = materia.faltas ?? 0;

        function atualizarSaldo() {
            const limite = LIMITES_FALTAS[aulas.value];
            const restante = limite - (materia.faltas ?? 0);
            saldo.dataset.estado = restante < 0 ? 'erro' : restante === 0 ? 'exame' : '';
            if (!limite) {
                saldo.textContent = 'Selecione a quantidade de aulas por semana para ver o limite.';
            } else if (restante < 0) {
                saldo.textContent = `Limite ultrapassado. Você passou de ${limite} faltas.`;
            } else if (restante === 0) {
                saldo.textContent = `Limite de ${limite} faltas atingido. A próxima falta ultrapassa o limite.`;
            } else {
                saldo.textContent = `Faltas restantes: ${restante} de ${limite} permitidas.`;
            }
        }

        aulas.addEventListener('change', () => {
            materia.aulasPorSemana = aulas.value ? Number(aulas.value) : null;
            atualizarSaldo();
            salvarMaterias();
        });
        faltas.addEventListener('input', () => {
            if (faltas.validity.badInput || !faltas.validity.valid) {
                saldo.dataset.estado = 'erro';
                saldo.textContent = 'Informe um número inteiro de faltas, a partir de zero.';
                return;
            }
            materia.faltas = Number(faltas.value);
            atualizarSaldo();
            salvarMaterias();
        });
        faltas.addEventListener('blur', () => {
            faltas.value = materia.faltas ?? 0;
            atualizarSaldo();
        });
        atualizarSaldo();
    }

    function configurarSituacao(item, materia, resultado, campos) {
        const grupo = item.querySelector('.botoes-situacao');
        const botoes = Array.from(item.querySelectorAll('.botoes-situacao button'));
        const situacao = item.querySelector('.materia-situacao');
        const periodo = item.querySelector('.materia-periodo');
        const editor = item.querySelector('.editar-periodo');
        const frequencia = item.querySelector('.frequencia');
        const faltasFinalizadas = item.querySelector('.faltas-finalizadas');
        const rotulos = {
            aprovada: 'Aprovada',
            reprovada: 'Reprovada',
            'reprovada-por-faltas': 'Reprovada por faltas',
        };

        function atualizarSituacao() {
            const finalizada = Object.hasOwn(rotulos, materia.situacao);
            item.dataset.situacao = materia.situacao ?? '';
            resultado.hidden = finalizada;
            grupo.hidden = finalizada;
            periodo.hidden = finalizada;
            editor.hidden = finalizada;
            frequencia.hidden = finalizada;
            faltasFinalizadas.hidden = !finalizada;
            if (finalizada) {
                const limite = LIMITES_FALTAS[materia.aulasPorSemana];
                const total = materia.faltas ?? 0;
                faltasFinalizadas.textContent = limite
                    ? `Faltas registradas: ${total} de ${limite} permitidas.`
                    : `Faltas registradas: ${total}.`;
            }
            for (const campo of campos) campo.readOnly = finalizada;
            situacao.textContent = rotulos[materia.situacao] ?? 'Em andamento';
        }

        for (const botao of botoes) {
            botao.addEventListener('click', () => {
                const escolhida = botao.dataset.situacao;
                pedirConfirmacao(
                    'Confirmar resultado?',
                    `A matéria “${materia.nome}” ficará com o resultado “${rotulos[escolhida]}”. Para alterar depois, será preciso remover a matéria e cadastrá-la novamente.`,
                    'Confirmar resultado',
                    escolhida,
                    () => {
                        materia.situacao = escolhida;
                        atualizarSituacao();
                        salvarMaterias();
                        situacao.focus();
                    }
                );
            });
        }
        atualizarSituacao();
    }

    function exibirMateria(materia) {
        const item = modelo.content.firstElementChild.cloneNode(true);
        item.querySelector('h3').textContent = materia.nome;
        const periodo = temPeriodo(materia);
        item.querySelector('.materia-periodo').textContent = periodo
            ? `${materia.ano} · ${materia.semestre}º semestre`
            : 'Sem período definido';

        const campos = Array.from(item.querySelectorAll('.notas input'));
        const resultado = item.querySelector('.resultado');
        campos.forEach((campo, indice) => {
            campo.value = materia.notas[indice];
            campo.setAttribute('aria-label', `${materia.nome}, ${indice + 1}º bimestre`);
            campo.addEventListener('input', () => {
                materia.notas[indice] = campo.value;
                atualizarResultado(campos, resultado);
                salvarMaterias();
            });
        });

        const remover = item.querySelector('.remover');
        remover.setAttribute('aria-label', `Remover ${materia.nome}`);
        remover.addEventListener('click', () => {
            pedirConfirmacao(
                'Remover matéria?',
                `A matéria “${materia.nome}”, suas notas e seu resultado serão excluídos deste navegador.`,
                'Remover matéria',
                'reprovada',
                () => {
                    materias.splice(materias.indexOf(materia), 1);
                    salvarMaterias();
                    atualizarLista();
                    campoNome.focus();
                }
            );
        });

        const editor = item.querySelector('form');
        editor.querySelector('[name="ano"]').value = periodo ? materia.ano : '';
        editor.querySelector('[name="semestre"]').value = periodo ? materia.semestre : formulario.querySelector('[name="semestre"]').value;
        editor.addEventListener('submit', evento => {
            evento.preventDefault();
            definirPeriodo(materia, editor);
            salvarMaterias();
            atualizarLista();
            filtroAno.focus();
        });

        atualizarResultado(campos, resultado);
        configurarFrequencia(item, materia);
        configurarSituacao(item, materia, resultado, campos);
        lista.append(item);
    }

    function atualizarLista() {
        const anoSelecionado = filtroAno.value;
        const anos = [...new Set(materias.filter(temPeriodo).map(materia => materia.ano))];
        anos.sort((a, b) => b - a);
        filtroAno.replaceChildren(new Option('Todos os anos', ''));
        for (const ano of anos) filtroAno.add(new Option(ano, ano));
        if (materias.some(materia => !temPeriodo(materia))) {
            filtroAno.add(new Option('Sem período definido', 'sem-periodo'));
        }
        filtroAno.value = Array.from(filtroAno.options).some(opcao => opcao.value === anoSelecionado)
            ? anoSelecionado : '';

        const termo = normalizarBusca(busca.value);
        const visiveis = materias.filter(materia => {
            const periodo = temPeriodo(materia);
            const ano = periodo ? String(materia.ano) : 'sem-periodo';
            const semestre = periodo ? String(materia.semestre) : '';
            return (!filtroAno.value || filtroAno.value === ano) &&
                (!filtroSemestre.value || filtroSemestre.value === semestre) &&
                normalizarBusca(materia.nome).includes(termo);
        });
        visiveis.sort((a, b) =>
            Number(temPeriodo(b)) - Number(temPeriodo(a)) ||
            (b.ano || 0) - (a.ano || 0) || (b.semestre || 0) - (a.semestre || 0) ||
            a.nome.localeCompare(b.nome, 'pt-BR')
        );
        lista.replaceChildren();
        visiveis.forEach(exibirMateria);
        listaVazia.hidden = visiveis.length > 0;
        listaVazia.textContent = materias.length
            ? 'Nenhuma matéria encontrada. Ajuste a busca ou os filtros.'
            : 'Nenhuma matéria cadastrada.';
    }

    filtroAno.addEventListener('change', atualizarLista);
    filtroSemestre.addEventListener('change', atualizarLista);
    busca.addEventListener('input', atualizarLista);
    atualizarLista();

    formulario.addEventListener('submit', evento => {
        evento.preventDefault();
        const nome = campoNome.value.trim();
        if (!nome) {
            campoNome.value = '';
            campoNome.reportValidity();
            return;
        }

        const materia = { nome, notas: ['', ''] };
        definirPeriodo(materia, formulario);
        materias.push(materia);
        salvarMaterias();
        filtroAno.value = '';
        filtroSemestre.value = '';
        busca.value = '';
        atualizarLista();
        campoNome.value = '';
        campoNome.focus();
    });
}

if (document.querySelector('#calculadora')) {
    if (location.hash === '#minhas-materias') location.replace('materias.html');
    else iniciarCalculadora();
}

if (document.querySelector('#minhas-materias')) iniciarMaterias();
