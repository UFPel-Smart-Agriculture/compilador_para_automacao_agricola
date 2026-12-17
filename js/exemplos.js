/**
 * © 2026 Editor Ladder — Marlon Soares Sigales e Ádamo de Sousa Araújo. Todos os direitos reservados; copiar, reproduzir ou alterar exige autorização dos autores (ver LICENSE).
 *
 * Exemplos prontos para a sala de aula. Cada degrau é descrito de forma compacta:
 *   l: linhas; cada linha = { c: ['NA X0', 'NF X1', ...], de: coluna inicial (padrão 0), s: 'OUT Y0' | 'TMR T0 50' | 'CNT C0 5' ... }
 *   v: ligações verticais [[linha, coluna], ...] (lado direito da célula liga à linha de baixo)
 * As linhas com saída recebem fio automático até a coluna de saída.
 */

'use strict';

const Exemplos = (() => {
    const L = (typeof Ladder !== 'undefined') ? Ladder : require('./ladder.js'); // eslint-disable-line no-undef

    function celula(txt) {
        const p = String(txt).trim().split(/\s+/);
        if (p[0] === '-') return { t: 'H' };
        const c = { t: p[0], op: p[1] };
        if (p[0] === 'TMR' || p[0] === 'CNT') c.k = Number(p[2]);
        return c;
    }

    function degrau(spec) {
        const d = L.degrauVazio(spec.l.length);
        d.comentario = spec.com || '';
        spec.l.forEach((lin, r) => {
            const de = lin.de || 0;
            (lin.c || []).forEach((t, i) => { d.linhas[r][de + i] = celula(t); });
            if (lin.s) {
                for (let c = de + (lin.c || []).length; c < L.NC - 1; c++) d.linhas[r][c] = { t: 'H' };
                d.linhas[r][L.NC - 1] = celula(lin.s);
            }
        });
        (spec.v || []).forEach(([r, c]) => { d.v[r][c] = true; });
        return d;
    }

    function projeto(def) {
        const p = L.novoProjeto();
        p.nome = def.nome; p.descricao = def.descricao; p.rotulos = Object.assign({}, def.rotulos);
        p.degraus = def.degraus.map(degrau);
        return L.normalizarProjeto(JSON.parse(JSON.stringify(p)));
    }

    const LISTA = [
        {
            id: 'selo', icone: '🔁', nome: 'Partida direta com selo',
            descricao: 'Botão liga (X000) e desliga (X001) comandando um motor (Y000). O contato Y000 em paralelo com o botão liga mantém o motor ligado depois que o botão é solto (selo).',
            pulso: true,
            rotulos: { X000: 'Botão liga', X001: 'Botão desliga', Y000: 'Contator motor', Y001: 'Sinaleiro ligado' },
            degraus: [
                { com: 'Partida com selo: liga em X000, desliga em X001', l: [{ c: ['NA X0', 'NF X1'], s: 'OUT Y0' }, { c: ['NA Y0'] }], v: [[0, 0]] },
                { com: 'Sinaleiro acompanha o motor', l: [{ c: ['NA Y0'], s: 'OUT Y1' }] }
            ]
        },
        {
            id: 'setrst', icone: '🎚️', nome: 'Liga e desliga com SET e RST',
            descricao: 'A mesma partida, agora com SET e RST: a saída fica ligada até alguém mandar desligar, sem precisar de selo.',
            pulso: true,
            rotulos: { X000: 'Botão liga', X001: 'Botão desliga', Y000: 'Bomba' },
            degraus: [
                { com: 'Liga a bomba', l: [{ c: ['NA X0'], s: 'SET Y0' }] },
                { com: 'Desliga a bomba', l: [{ c: ['NA X1'], s: 'RST Y0' }] }
            ]
        },
        {
            id: 'atraso', icone: '⏱️', nome: 'Liga com atraso (temporizador)',
            descricao: 'Ao ligar a chave X000, o temporizador T0 conta 3 s (K30 × 100 ms) e só então liga o ventilador Y000.',
            pulso: false,
            rotulos: { X000: 'Chave liga', T0: 'Atraso 3 s', Y000: 'Ventilador' },
            degraus: [
                { com: 'Conta 3 s enquanto a chave estiver ligada', l: [{ c: ['NA X0'], s: 'TMR T0 30' }] },
                { com: 'Ventilador liga quando o tempo termina', l: [{ c: ['NA T0'], s: 'OUT Y0' }] }
            ]
        },
        {
            id: 'pisca', icone: '💡', nome: 'Pisca-pisca com dois temporizadores',
            descricao: 'Com a chave X000 ligada, a lâmpada Y000 fica 0,5 s apagada e 0,5 s acesa, sem parar. T1 reinicia T0 no fim de cada ciclo.',
            pulso: false,
            rotulos: { X000: 'Chave pisca', T0: 'Tempo apagada', T1: 'Tempo acesa', Y000: 'Lâmpada' },
            degraus: [
                { com: 'T0: tempo apagada (0,5 s)', l: [{ c: ['NA X0', 'NF T1'], s: 'TMR T0 5' }] },
                { com: 'T1: tempo acesa (0,5 s)', l: [{ c: ['NA T0'], s: 'TMR T1 5' }] },
                { com: 'Lâmpada acesa enquanto T1 conta', l: [{ c: ['NA T0'], s: 'OUT Y0' }] }
            ]
        },
        {
            id: 'contador', icone: '📦', nome: 'Contador de peças',
            descricao: 'Cada peça que passa no sensor X000 soma 1 em C0. Na 5ª peça, a lâmpada "caixa cheia" (Y000) acende. O botão X001 zera a contagem.',
            pulso: true,
            rotulos: { X000: 'Sensor de peça', X001: 'Botão zerar', C0: 'Peças na caixa', Y000: 'Caixa cheia' },
            degraus: [
                { com: 'Conta as peças (5 por caixa)', l: [{ c: ['NA X0'], s: 'CNT C0 5' }] },
                { com: 'Avisa caixa cheia', l: [{ c: ['NA C0'], s: 'OUT Y0' }] },
                { com: 'Zera a contagem', l: [{ c: ['NA X1'], s: 'RST C0' }] }
            ]
        },
        {
            id: 'portao', icone: '🚪', nome: 'Portão elétrico (planta virtual)', planta: 'portao',
            descricao: 'Abre com X000 e fecha com X001, parando nos fins de curso X002 e X003. Não fecha com carro na fotocélula (X004) e não liga os dois sentidos juntos. O sinaleiro Y002 pisca enquanto o portão anda. Teste na aba "Plantas virtuais".',
            pulso: true,
            rotulos: { X000: 'Botão abrir', X001: 'Botão fechar', X002: 'Fim de curso aberto', X003: 'Fim de curso fechado', X004: 'Fotocélula', Y000: 'Motor abrir', Y001: 'Motor fechar', Y002: 'Sinaleiro' },
            degraus: [
                { com: 'Abrir: selo, para no fim de curso aberto; intertravado com o fechar', l: [{ c: ['NA X0', 'NF X2', 'NF Y1'], s: 'OUT Y0' }, { c: ['NA Y0'] }], v: [[0, 0]] },
                { com: 'Fechar: selo, para no fim de curso fechado ou se houver carro; intertravado com o abrir', l: [{ c: ['NA X1', 'NF X3', 'NF Y0', 'NF X4'], s: 'OUT Y1' }, { c: ['NA Y1'] }], v: [[0, 0]] },
                { com: 'Sinaleiro pisca (M8013 = 1 s) enquanto o portão anda', l: [{ c: ['NA Y0', 'NA M8013'], s: 'OUT Y2' }, { c: ['NA Y1'] }], v: [[0, 0]] }
            ]
        },
        {
            id: 'caixa', icone: '💧', nome: "Caixa d'água (planta virtual)", planta: 'caixa',
            descricao: "Com a chave X000 ligada, a bomba Y000 liga quando a água desce abaixo da boia baixa (X002) e fica ligada pelo selo até a água chegar na boia alta (X001). Lâmpada Y001 acesa com nível baixo. Teste na aba \"Plantas virtuais\".",
            pulso: false,
            rotulos: { X000: 'Chave liga sistema', X001: 'Boia nível alto', X002: 'Boia nível baixo', Y000: 'Bomba', Y001: 'Lâmpada nível baixo' },
            degraus: [
                { com: 'Liga a bomba no nível baixo (X002 aberto); o selo segura até a boia alta (X001)', l: [{ c: ['NF X2', 'NF X1', 'NA X0'], s: 'OUT Y0' }, { c: ['NA Y0'] }], v: [[0, 0]] },
                { com: 'Lâmpada de nível baixo', l: [{ c: ['NF X2'], s: 'OUT Y1' }] }
            ]
        },
        {
            id: 'esteira', icone: '🏭', nome: 'Esteira separadora (planta virtual)', planta: 'esteira',
            descricao: 'X000 liga e X001 para a esteira (Y000), com selo. O sensor indutivo X002 (só vê metal) aciona o atuador Y001 e o capacitivo X003 (vê qualquer peça; as metálicas já saíram antes) aciona o atuador Y002. Teste na aba "Plantas virtuais".',
            pulso: true,
            rotulos: { X000: 'Botão liga', X001: 'Botão para', X002: 'Sensor indutivo', X003: 'Sensor capacitivo', Y000: 'Motor esteira', Y001: 'Atuador metálicas', Y002: 'Atuador não metálicas' },
            degraus: [
                { com: 'Liga e para a esteira (selo)', l: [{ c: ['NA X0', 'NF X1'], s: 'OUT Y0' }, { c: ['NA Y0'] }], v: [[0, 0]] },
                { com: 'Indutivo viu metal no atuador 1: empurra para a caixa de metálicas', l: [{ c: ['NA X2'], s: 'OUT Y1' }] },
                { com: 'Capacitivo viu peça no atuador 2 (só sobram não metálicas): empurra', l: [{ c: ['NA X3'], s: 'OUT Y2' }] }
            ]
        },
        {
            id: 'misturador', icone: '🧪', nome: 'Misturador de líquidos (planta virtual)', planta: 'misturador',
            descricao: 'Receita em passos (memórias M0 a M3): a botoeira X000 abre a válvula do tanque 1 (Y000) por 5 s, depois a do tanque 2 (Y001) por 5 s; liga o misturador (Y002) por 10 s e abre a saída (Y003) até o sensor X001 dizer que esvaziou. Teste na aba "Plantas virtuais".',
            pulso: true,
            rotulos: { X000: 'Botoeira 1', X001: 'Tanque vazio', Y000: 'Válvula tanque 1', Y001: 'Válvula tanque 2', Y002: 'Misturador', Y003: 'Válvula saída',
                M0: 'Passo 1: tanque 1', M1: 'Passo 2: tanque 2', M2: 'Passo 3: mistura', M3: 'Passo 4: esvazia', T0: '5 s tanque 1', T1: '5 s tanque 2', T2: '10 s mistura' },
            degraus: [
                { com: 'Botoeira com a máquina parada: começa o passo 1', l: [{ c: ['NA X0', 'NF M1', 'NF M2', 'NF M3'], s: 'SET M0' }] },
                { com: 'Passo 1: válvula do tanque 1 por 5 s', l: [{ c: ['NA M0'], s: 'OUT Y0' }] },
                { l: [{ c: ['NA M0'], s: 'TMR T0 50' }] },
                { com: 'Fim dos 5 s: vai para o passo 2', l: [{ c: ['NA T0'], s: 'SET M1' }] },
                { l: [{ c: ['NA T0'], s: 'RST M0' }] },
                { com: 'Passo 2: válvula do tanque 2 por 5 s', l: [{ c: ['NA M1'], s: 'OUT Y1' }] },
                { l: [{ c: ['NA M1'], s: 'TMR T1 50' }] },
                { com: 'Fim dos 5 s: vai para o passo 3', l: [{ c: ['NA T1'], s: 'SET M2' }] },
                { l: [{ c: ['NA T1'], s: 'RST M1' }] },
                { com: 'Passo 3: misturador por 10 s', l: [{ c: ['NA M2'], s: 'OUT Y2' }] },
                { l: [{ c: ['NA M2'], s: 'TMR T2 100' }] },
                { com: 'Fim dos 10 s: vai para o passo 4', l: [{ c: ['NA T2'], s: 'SET M3' }] },
                { l: [{ c: ['NA T2'], s: 'RST M2' }] },
                { com: 'Passo 4: abre a saída até o tanque esvaziar (X001)', l: [{ c: ['NA M3'], s: 'OUT Y3' }] },
                { l: [{ c: ['NA M3', 'NA X1'], s: 'RST M3' }] }
            ]
        },
        {
            id: 'cruzamento', icone: '🚦', nome: 'Semáforo de cruzamento (planta virtual)', planta: 'cruzamento',
            descricao: 'Com a chave X000: rua A verde 5 s e amarelo 2 s enquanto a rua B fica no vermelho; depois rua B verde 5 s e amarelo 2 s com a rua A no vermelho (temporizadores T0 a T3 em cascata). Chave X001 (noturno): os dois amarelos piscam (M8013). Teste na aba "Plantas virtuais".',
            pulso: false,
            rotulos: { X000: 'Chave liga', X001: 'Chave noturno', Y000: 'A verde', Y001: 'A amarelo', Y002: 'A vermelho', Y003: 'B verde', Y004: 'B amarelo', Y005: 'B vermelho',
                T0: 'A verde 5 s', T1: 'A amarelo 2 s', T2: 'B verde 5 s', T3: 'B amarelo 2 s' },
            degraus: [
                { com: 'Ciclo: T0 (5 s) → T1 (2 s) → T2 (5 s) → T3 (2 s); T3 reinicia tudo', l: [{ c: ['NA X0', 'NF X1', 'NF T3'], s: 'TMR T0 50' }] },
                { l: [{ c: ['NA T0'], s: 'TMR T1 20' }] },
                { l: [{ c: ['NA T1'], s: 'TMR T2 50' }] },
                { l: [{ c: ['NA T2'], s: 'TMR T3 20' }] },
                { com: 'Rua A: verde até T0', l: [{ c: ['NA X0', 'NF X1', 'NF T0'], s: 'OUT Y0' }] },
                { com: 'Rua A: amarelo de T0 a T1, ou piscando no noturno', l: [{ c: ['NA T0', 'NF T1'], s: 'OUT Y1' }, { c: ['NA X1', 'NA M8013'] }], v: [[0, 1]] },
                { com: 'Rua A: vermelho depois de T1', l: [{ c: ['NA T1'], s: 'OUT Y2' }] },
                { com: 'Rua B: verde de T1 a T2', l: [{ c: ['NA T1', 'NF T2'], s: 'OUT Y3' }] },
                { com: 'Rua B: amarelo de T2 a T3, ou piscando no noturno', l: [{ c: ['NA T2', 'NF T3'], s: 'OUT Y4' }, { c: ['NA X1', 'NA M8013'] }], v: [[0, 1]] },
                { com: 'Rua B: vermelho enquanto a rua A anda', l: [{ c: ['NA X0', 'NF X1', 'NF T1'], s: 'OUT Y5' }] }
            ]
        },
        {
            id: 'elevador', icone: '🛗', nome: 'Elevador de carga (planta virtual)', planta: 'elevador',
            descricao: 'Chamadas guardadas em M0 (térreo), M1 (1º) e M2 (2º), aceitas só com o elevador parado e sem outra chamada. M10 lembra se o elevador está abaixo do 1º andar, para saber se sobe ou desce. Só anda com a porta fechada (X006), com intertravamento entre sobe e desce. Teste na aba "Plantas virtuais".',
            pulso: true,
            rotulos: { X000: 'Chama térreo', X001: 'Chama 1º', X002: 'Chama 2º', X003: 'No térreo', X004: 'No 1º', X005: 'No 2º', X006: 'Porta fechada',
                Y000: 'Motor sobe', Y001: 'Motor desce', Y002: 'Sinaleiro', M0: 'Chamada térreo', M1: 'Chamada 1º', M2: 'Chamada 2º', M10: 'Abaixo do 1º' },
            degraus: [
                { com: 'Guarda a chamada do térreo (só com tudo parado)', l: [{ c: ['NA X0', 'NF M1', 'NF M2', 'NF Y0', 'NF Y1'], s: 'SET M0' }] },
                { com: 'Guarda a chamada do 1º andar', l: [{ c: ['NA X1', 'NF M0', 'NF M2', 'NF Y0', 'NF Y1'], s: 'SET M1' }] },
                { com: 'Guarda a chamada do 2º andar', l: [{ c: ['NA X2', 'NF M0', 'NF M1', 'NF Y0', 'NF Y1'], s: 'SET M2' }] },
                { com: 'Chegou no andar chamado: apaga a chamada', l: [{ c: ['NA X3'], s: 'RST M0' }] },
                { l: [{ c: ['NA X4'], s: 'RST M1' }] },
                { l: [{ c: ['NA X5'], s: 'RST M2' }] },
                { com: 'M10: passou pelo térreo = está abaixo do 1º; passou pelo 2º = está acima', l: [{ c: ['NA X3'], s: 'SET M10' }] },
                { l: [{ c: ['NA X5'], s: 'RST M10' }] },
                { com: 'Sobe: chamada do 2º, ou do 1º estando abaixo; porta fechada e intertravado', l: [{ c: ['NA M2', 'NF X5', 'NF Y1', 'NA X6'], s: 'OUT Y0' }, { c: ['NA M1', 'NA M10'] }], v: [[0, 1]] },
                { com: 'Desce: chamada do térreo, ou do 1º estando acima', l: [{ c: ['NA M0', 'NF X3', 'NF Y0', 'NA X6'], s: 'OUT Y1' }, { c: ['NA M1', 'NF M10'] }], v: [[0, 1]] },
                { com: 'Sinaleiro pisca com o elevador andando', l: [{ c: ['NA Y0', 'NA M8013'], s: 'OUT Y2' }, { c: ['NA Y1'] }], v: [[0, 0]] }
            ]
        },
        {
            id: 'graos', icone: '🌾', nome: 'Recebimento de grãos (planta virtual)', planta: 'graos',
            descricao: 'OK (X000) com o caminhão posicionado: liga o transporte de trás para a frente (elevador 2, pré-limpeza em 1 s, elevador 1 em 2 s) e sobe o tombador; espera 10 s lá em cima e desce. Com a moega vazia, espera 5 s e desliga o transporte; aí seca (queimador liga e desliga no termostato de 70 °C) até a umidade chegar a 13 % e descarrega o secador. Teste na aba "Plantas virtuais".',
            pulso: true,
            rotulos: { X000: 'Botão OK', X001: 'Caminhão posicionado', X002: 'Tombador em cima', X003: 'Tombador embaixo', X004: 'Moega com grão', X005: 'Termostato 70 °C', X006: 'Umidade 13 %', X007: 'Secador vazio',
                Y000: 'Tombador sobe', Y001: 'Tombador desce', Y002: 'Elevador 1', Y003: 'Pré-limpeza', Y004: 'Elevador 2', Y005: 'Queimador', Y006: 'Descarga secador',
                M0: 'Passo: tombando', M1: 'Passo: baixando tombador', M3: 'Passo: secando', M4: 'Passo: descarregando', M10: 'Transporte ligado',
                T0: 'Tempo tombado 10 s', T10: 'Atraso pré-limpeza 1 s', T11: 'Atraso elevador 1 2 s', T12: 'Esvaziar transporte 5 s' },
            degraus: [
                { com: 'OK com caminhão posicionado e tombador embaixo, máquina parada: começa', l: [{ c: ['NA X0', 'NA X1', 'NA X3', 'NF M1', 'NF M3', 'NF M4'], s: 'SET M0' }] },
                { l: [{ c: ['NA X0', 'NA X1', 'NA X3', 'NF M1', 'NF M3', 'NF M4'], s: 'SET M10' }] },
                { com: 'Passo 1: sobe o tombador até o fim de curso de cima', l: [{ c: ['NA M0', 'NF X2', 'NF Y1'], s: 'OUT Y0' }] },
                { com: 'Lá em cima, espera 10 s o caminhão esvaziar', l: [{ c: ['NA M0', 'NA X2'], s: 'TMR T0 100' }] },
                { l: [{ c: ['NA T0'], s: 'SET M1' }] },
                { l: [{ c: ['NA T0'], s: 'RST M0' }] },
                { com: 'Passo 2: desce o tombador até o fim de curso de baixo', l: [{ c: ['NA M1', 'NF X3', 'NF Y0'], s: 'OUT Y1' }] },
                { l: [{ c: ['NA M1', 'NA X3'], s: 'RST M1' }] },
                { com: 'Transporte: liga de trás para a frente (elevador 2 → pré-limpeza → elevador 1)', l: [{ c: ['NA M10'], s: 'OUT Y4' }] },
                { l: [{ c: ['NA M10'], s: 'TMR T10 10' }] },
                { l: [{ c: ['NA M10'], s: 'TMR T11 20' }] },
                { l: [{ c: ['NA T10'], s: 'OUT Y3' }] },
                { l: [{ c: ['NA T11'], s: 'OUT Y2' }] },
                { com: 'Tombador parado e moega vazia: espera 5 s esvaziar o transporte, desliga e vai secar', l: [{ c: ['NA M10', 'NF M0', 'NF M1', 'NF X4'], s: 'TMR T12 50' }] },
                { l: [{ c: ['NA T12'], s: 'SET M3' }] },
                { l: [{ c: ['NA T12'], s: 'RST M10' }] },
                { com: 'Passo 3: queimador liga abaixo de 70 °C e desliga no termostato (controle liga-desliga)', l: [{ c: ['NA M3', 'NF X5', 'NF X6'], s: 'OUT Y5' }] },
                { com: 'Umidade chegou a 13 %: vai descarregar', l: [{ c: ['NA M3', 'NA X6'], s: 'SET M4' }] },
                { l: [{ c: ['NA M4'], s: 'RST M3' }] },
                { com: 'Passo 4: descarrega o secador até ficar vazio', l: [{ c: ['NA M4'], s: 'OUT Y6' }] },
                { l: [{ c: ['NA M4', 'NA X7'], s: 'RST M4' }] }
            ]
        },
        {
            id: 'semaforo', icone: '🚦', nome: 'Semáforo',
            descricao: 'Verde 5 s, amarelo 2 s, vermelho 5 s, em ciclo, enquanto a chave X000 estiver ligada. Três temporizadores em cascata.',
            pulso: false,
            rotulos: { X000: 'Chave liga', T0: 'Tempo verde', T1: 'Tempo amarelo', T2: 'Tempo vermelho', Y000: 'Verde', Y001: 'Amarelo', Y002: 'Vermelho' },
            degraus: [
                { com: 'Temporizadores em cascata; T2 reinicia o ciclo', l: [{ c: ['NA X0', 'NF T2'], s: 'TMR T0 50' }] },
                { l: [{ c: ['NA T0'], s: 'TMR T1 20' }] },
                { l: [{ c: ['NA T1'], s: 'TMR T2 50' }] },
                { com: 'Lâmpadas', l: [{ c: ['NA X0', 'NF T0'], s: 'OUT Y0' }] },
                { l: [{ c: ['NA T0', 'NF T1'], s: 'OUT Y1' }] },
                { l: [{ c: ['NA T1'], s: 'OUT Y2' }] }
            ]
        }
    ];

    return { LISTA, projeto: (id) => { const d = LISTA.find((e) => e.id === id); return d ? projeto(d) : null; }, degrau };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = Exemplos;
