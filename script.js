const LIMITE_NOTA = 10000;
const SOMA_APROVACAO = 14000;
const CHAVE_MATERIAS = 'calcfai.materias.v1';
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

const camposCalculadora = [document.querySelector('#nota1'), document.querySelector('#nota2')];
const resultadoCalculadora = document.querySelector('#resultado');
for (const campo of camposCalculadora) {
    campo.addEventListener('input', () => atualizarResultado(camposCalculadora, resultadoCalculadora));
}
atualizarResultado(camposCalculadora, resultadoCalculadora);

const lista = document.querySelector('#materias');
const listaVazia = document.querySelector('#lista-vazia');
const modelo = document.querySelector('#modelo-materia');
const formulario = document.querySelector('#form-materia');
const campoNome = document.querySelector('#nome-materia');
const aviso = document.querySelector('#aviso-armazenamento');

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

function salvarMaterias() {
    try {
        localStorage.setItem(CHAVE_MATERIAS, JSON.stringify(materias));
        mostrarAviso('');
    } catch {
        mostrarAviso('Não foi possível salvar as alterações neste navegador.');
    }
}

function exibirMateria(materia) {
    const item = modelo.content.firstElementChild.cloneNode(true);
    item.querySelector('h3').textContent = materia.nome;

    const campos = Array.from(item.querySelectorAll('input'));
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
        if (!window.confirm(`Remover a matéria "${materia.nome}" e suas notas?`)) return;
        materias.splice(materias.indexOf(materia), 1);
        item.remove();
        listaVazia.hidden = materias.length > 0;
        salvarMaterias();
        campoNome.focus();
    });

    atualizarResultado(campos, resultado);
    lista.append(item);
}

materias.forEach(exibirMateria);
listaVazia.hidden = materias.length > 0;

formulario.addEventListener('submit', evento => {
    evento.preventDefault();
    const nome = campoNome.value.trim();
    if (!nome) {
        campoNome.value = '';
        campoNome.reportValidity();
        return;
    }

    const materia = { nome, notas: ['', ''] };
    materias.push(materia);
    exibirMateria(materia);
    listaVazia.hidden = true;
    salvarMaterias();
    formulario.reset();
    campoNome.focus();
});
