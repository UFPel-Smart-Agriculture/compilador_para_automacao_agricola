/**
 * © 2026 Editor Ladder — Marlon Soares Sigales e Ádamo de Sousa Araújo. Todos os direitos reservados; copiar, reproduzir ou alterar exige autorização dos autores (ver LICENSE).
 *
 * Testes automáticos do núcleo (ladder → lista de instruções), do simulador, dos exemplos, da importação
 * de arquivos antigos e do jogo. Rodam no Node (node tests/testes.js) ou no navegador (tests/testes.html).
 */

'use strict';

let L, S, EX, J, CF, GR, PL;
if (typeof module !== 'undefined' && typeof window === 'undefined') {
    global.Ladder = L = require('../js/ladder.js');
    S = require('../js/simulador.js');
    EX = require('../js/exemplos.js');
    J = require('../js/jogo.js');
    CF = require('../js/codigo_fx.js');
    GR = require('../js/gravador.js');
    PL = require('../js/plantas.js');
} else {
    L = Ladder; S = Simulador; EX = Exemplos; J = Jogo; CF = CodigoFX; GR = Gravador; PL = Plantas; // eslint-disable-line no-undef
}

const TESTES = [];
function teste(nome, f) { TESTES.push({ nome, f }); }
function ok(c, msg) { if (!c) throw new Error(msg || 'condição falsa'); }
function igual(a, b, msg) { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${msg || ''} esperado ${JSON.stringify(b)}, veio ${JSON.stringify(a)}`); }

const NC = L.NC;
/** Monta um projeto a partir da descrição compacta dos exemplos. */
function proj(...degraus) { const p = L.novoProjeto(); p.degraus = degraus.map((d) => EX.degrau(d)); return p; }
const il = (p) => L.compilar(p).lista.map((i) => `${i.op}${i.a ? ' ' + i.a : ''}${i.k != null ? ' K' + i.k : ''}`);
function rodar(p, passos, dt, antes) {
    const c = L.compilar(p);
    ok(!c.erros.length, 'programa com erro: ' + JSON.stringify(c.erros));
    const s = S.novo(c.lista);
    for (let i = 0; i < passos; i++) { if (antes) antes(s, i); S.varrer(s, dt); }
    return s;
}

// ---------------------------------------------------------------- dispositivos
teste('Operandos: normaliza e valida (X/Y octais, faixas de M, T, C)', () => {
    igual(L.normalizar('x1'), 'X001'); igual(L.normalizar(' Y 10 '), 'Y010'); igual(L.normalizar('m0010'), 'M10');
    igual(L.normalizar('X8'), null, 'X8 não é octal'); igual(L.normalizar('X400'), null); igual(L.normalizar('T512'), null);
    igual(L.normalizar('M8000'), 'M8000'); igual(L.normalizar('M7999'), null); igual(L.normalizar('D0'), null); igual(L.normalizar(''), null);
});

teste('Células: saídas só aceitam dispositivos coerentes', () => {
    ok(L.validarCelula({ t: 'OUT', op: 'X0' }), 'OUT X0 deveria falhar');
    ok(L.validarCelula({ t: 'OUT', op: 'M8000' }), 'OUT M8000 deveria falhar');
    ok(!L.validarCelula({ t: 'OUT', op: 'y1' }));
    ok(L.validarCelula({ t: 'TMR', op: 'T0', k: 0 }), 'K0 deveria falhar');
    ok(L.validarCelula({ t: 'TMR', op: 'T250', k: 5 }), 'T250 fora da faixa');
    ok(!L.validarCelula({ t: 'CNT', op: 'C0', k: '5' }));
    ok(!L.validarCelula({ t: 'RST', op: 'C3' }));
});

// ---------------------------------------------------------------- tradução para lista de instruções
teste('Selo: LD X000 / OR Y000 / ANI X001 / OUT Y000 / END', () => {
    igual(il(proj({ l: [{ c: ['NA X0', 'NF X1'], s: 'OUT Y0' }, { c: ['NA Y0'] }], v: [[0, 0]] })), ['LD X000', 'OR Y000', 'ANI X001', 'OUT Y000', 'END']);
});

teste('Paralelo no meio vira LD/OR/ANB; série em paralelo vira ORB', () => {
    igual(il(proj({ l: [{ c: ['NA X5', 'NA X6'], s: 'OUT Y3' }, { c: ['NA X7'], de: 1 }], v: [[0, 0], [0, 1]] })), ['LD X005', 'LD X006', 'OR X007', 'ANB', 'OUT Y003', 'END']);
    igual(il(proj({ l: [{ c: ['NA X0', 'NA X1'], s: 'OUT Y4' }, { c: ['NA X2', 'NA X3'] }], v: [[0, 1]] })), ['LD X000', 'AND X001', 'LD X002', 'AND X003', 'ORB', 'OUT Y004', 'END']);
});

teste('Várias saídas num degrau usam MPS / MRD / MPP na ordem do desenho', () => {
    const p = proj({ l: [{ c: ['NA X2', 'NA X3'], s: 'OUT Y1' }, { c: ['NF X4'], de: 1, s: 'TMR T0 10' }, { c: [], de: 1, s: 'OUT Y2' }], v: [[0, 0], [1, 0]] });
    igual(il(p), ['LD X002', 'MPS', 'AND X003', 'OUT Y001', 'MRD', 'ANI X004', 'OUT T0 K10', 'MPP', 'OUT Y002', 'END']);
});

teste('Saídas em paralelo no mesmo ponto saem em sequência, sem MPS', () => {
    const p = proj({ l: [{ c: ['NA X0'], s: 'OUT Y0' }, { c: [], de: 1, s: 'OUT Y1' }], v: [[0, 0]] });
    igual(il(p), ['LD X000', 'OUT Y000', 'OUT Y001', 'END']);
});

teste('Contatos de pulso e saída ligada direto ao barramento', () => {
    igual(il(proj({ l: [{ c: ['P X0', 'F X1', 'NF M3'], s: 'PLS M0' }] })), ['LDP X000', 'ANDF X001', 'ANI M3', 'PLS M0', 'END']);
    igual(il(proj({ l: [{ c: [], s: 'OUT Y0' }] })), ['LD M8000', 'OUT Y000', 'END']);
});

teste('Erros: saída sem ligação e operando inválido são apontados na célula', () => {
    const p = proj({ l: [{ c: ['NA X0'], s: 'OUT Y0' }] });
    p.degraus[0].linhas[0][3] = null; // corta o fio
    const c = L.compilar(p);
    ok(c.erros.length === 1 && c.erros[0].coluna === NC - 1, JSON.stringify(c.erros));
    const p2 = proj({ l: [{ c: ['NA X9'], s: 'OUT Y0' }] });
    const c2 = L.compilar(p2);
    ok(c2.erros.length === 1 && c2.erros[0].coluna === 0, 'X9 deveria dar erro');
});

teste('Programa vazio gera só END; passos contados como no manual (OUT T = 3)', () => {
    igual(il(L.novoProjeto()), ['END']);
    const c = L.compilar(proj({ l: [{ c: ['NA X0'], s: 'TMR T0 30' }] }));
    igual(c.passos, 1 + 3 + 1);
    ok(L.textoIL(c).includes('LD    X000'), 'texto da lista');
});

teste('Todos os exemplos compilam sem erros e sem avisos', () => {
    EX.LISTA.forEach((e) => { const c = L.compilar(EX.projeto(e.id)); ok(!c.erros.length && !c.avisos.length, `${e.id}: ${JSON.stringify(c.erros.concat(c.avisos))}`); });
});

// ---------------------------------------------------------------- simulador
teste('Simulação do selo: liga, mantém e desliga', () => {
    const p = EX.projeto('selo');
    const c = L.compilar(p), s = S.novo(c.lista);
    S.varrer(s, 10); ok(!S.ler(s, 'Y000'));
    S.entrada(s, 'X000', true); S.varrer(s, 10); S.entrada(s, 'X000', false); S.varrer(s, 10);
    ok(S.ler(s, 'Y000') && S.ler(s, 'Y001'), 'motor deveria ficar ligado pelo selo');
    S.entrada(s, 'X001', true); S.varrer(s, 10); ok(!S.ler(s, 'Y000'), 'desliga deveria parar');
});

teste('Temporizador T0 K30 fecha aos 3 s (base 100 ms) e zera sem energia', () => {
    const p = EX.projeto('atraso');
    const s = rodar(p, 29, 100, (st) => S.entrada(st, 'X000', true));
    ok(!S.ler(s, 'Y000') && S.valorAtual(s, 'T0') === 29, 'antes de 3 s');
    S.varrer(s, 100); ok(S.ler(s, 'T0'), 'T0 em 3 s'); S.varrer(s, 1); ok(S.ler(s, 'Y000'), 'Y0 liga');
    S.entrada(s, 'X000', false); S.varrer(s, 10); ok(!S.ler(s, 'T0') && S.valorAtual(s, 'T0') === 0, 'zera');
});

teste('Contador: conta subidas até K, fica parado, RST zera', () => {
    const s = rodar(EX.projeto('contador'), 0, 10);
    for (let i = 0; i < 7; i++) { S.entrada(s, 'X000', true); S.varrer(s, 10); S.entrada(s, 'X000', false); S.varrer(s, 10); }
    igual(S.valorAtual(s, 'C0'), 5); S.varrer(s, 10); ok(S.ler(s, 'Y000'), 'caixa cheia');
    S.entrada(s, 'X001', true); S.varrer(s, 10); S.varrer(s, 10);
    igual(S.valorAtual(s, 'C0'), 0); ok(!S.ler(s, 'Y000'));
});

teste('Pisca-pisca alterna a lâmpada a cada 0,5 s', () => {
    const s = rodar(EX.projeto('pisca'), 0, 50);
    S.entrada(s, 'X000', true);
    const seq = [];
    for (let i = 0; i < 60; i++) { S.varrer(s, 50); seq.push(S.ler(s, 'Y000') ? 1 : 0); }
    const trocas = seq.slice(1).filter((v, i) => v !== seq[i]).length;
    ok(trocas >= 4 && trocas <= 7, `trocas = ${trocas}`);
});

teste('SET/RST, LDP e PLS (uma varredura só)', () => {
    const s = rodar(EX.projeto('setrst'), 0, 10);
    S.entrada(s, 'X000', true); S.varrer(s, 10); S.entrada(s, 'X000', false); S.varrer(s, 10); ok(S.ler(s, 'Y000'));
    S.entrada(s, 'X001', true); S.varrer(s, 10); ok(!S.ler(s, 'Y000'));
    const s2 = rodar(proj({ l: [{ c: ['P X0'], s: 'PLS M0' }] }, { l: [{ c: ['NA M0'], s: 'CNT C0 99' }] }), 1, 10);
    S.entrada(s2, 'X000', true);
    for (let i = 0; i < 5; i++) S.varrer(s2, 10);
    igual(S.valorAtual(s2, 'C0'), 1, 'só um pulso');
    ok(!S.ler(s2, 'M0'), 'M0 só uma varredura');
});

teste('Relés especiais: M8000, M8002 (1ª varredura) e M8013 (1 s)', () => {
    const s = rodar(proj({ l: [{ c: ['NA M8002'], s: 'SET M1' }] }, { l: [{ c: ['NA M8013'], s: 'OUT Y0' }] }), 1, 100);
    ok(S.ler(s, 'M1') && S.ler(s, 'M8000'));
    const seq = []; for (let i = 0; i < 20; i++) { S.varrer(s, 100); seq.push(S.ler(s, 'Y000') ? 1 : 0); }
    ok(seq.includes(0) && seq.includes(1));
});

// ---------------------------------------------------------------- arquivos (inclusive antigos ou estragados)
teste('Importação: projeto sem versão, campos a mais e células erradas não quebram', () => {
    const n = L.normalizarProjeto({ nome: 'Antigo', degraus: [{ linhas: [[{ t: 'na', op: 'X0' }, null, null, null, null, null, null, null, { t: 'NA', op: 'Y0' }]], extra: 1 }], lixo: true });
    igual(n.nome, 'Antigo'); igual(n.versao, L.VERSAO);
    igual(n.degraus[0].linhas[0][0], { t: 'NA', op: 'X0' });
    igual(n.degraus[0].linhas[0][NC - 1], null, 'contato na coluna de saída é descartado');
    igual(L.normalizarProjeto(null).degraus.length, 1);
    igual(L.normalizarProjeto({ degraus: 'x' }).nome, 'Novo programa');
    const p = EX.projeto('semaforo'), volta = L.normalizarProjeto(JSON.parse(JSON.stringify(p)));
    igual(il(volta), il(p), 'salvar e abrir mantém o programa');
});

// ---------------------------------------------------------------- jogo
teste('Jogo: missões dão XP uma vez só; estado estragado é consertado', () => {
    let e = J.novoEstado();
    let r = J.registrar(e, 'contato', null, '2026-12-02'); e = r.estado;
    igual(r.novas.map((m) => m.id), ['contato']); igual(e.xp, 10);
    r = J.registrar(e, 'contato', null, '2026-12-03'); igual(r.novas.length, 0); igual(r.estado.xp, 10);
    ['selo', 'semaforo'].forEach((id) => { e = J.registrar(e, 'exemplo', id).estado; });
    r = J.registrar(e, 'exemplo', 'pisca'); igual(r.novas.map((m) => m.id), ['exemplos']);
    igual(J.normalizar({ xp: -5, marcas: 'x', medalhas: { inventada: 1 } }), J.novoEstado());
    igual(J.nivel(0).nome, 'Aprendiz'); igual(J.nivel(100).indice, 2);
});

// ---------------------------------------------------------------- código para o CLP (fase 2)
/** Lista no formato da tradução a partir de texto: 'LD X010', 'OUT T0 K10', 'ORB'… */
function lista(txt) {
    return { erros: [], lista: txt.split('/').map((x) => x.trim()).filter(Boolean).map((x) => {
        const [op, a, k] = x.split(/\s+/);
        return { op, a: a ? L.normalizar(a) : '', k: k ? Number(k.slice(1)) : null };
    }) };
}
const hexs = (g) => g.palavras.map(CF.hex4).join(' ');

teste('Código FX: reproduz a captura 11 (ORI, ORB, SET/RST, T, C, X010, M300)', () => {
    const g = CF.gerar(lista('LD X010 / ORI M300 / OUT Y010 / LD X000 / AND X001 / LD X002 / AND X003 / ORB / OUT M100 / LD M100 / OUT T0 K10 / LD T0 / SET Y001 / LD X002 / OUT C0 K5 / LD C0 / RST Y001 / END'));
    igual(g.erros, []);
    igual(hexs(g), '2408 792C C508 2400 4401 2402 4403 FFF9 C864 2864 0600 800A 8000 2600 D501 2402 0E00 8005 8000 2E00 E501 000F');
});

teste('Código FX: reproduz a captura 12 (ANB, MPS/MRD/MPP, LDP/LDF, PLS/PLF)', () => {
    const g = CF.gerar(lista('LD X000 / LD X001 / OR X002 / ANB / OUT Y000 / LD X003 / MPS / AND X004 / OUT Y001 / MRD / AND X005 / OUT Y002 / MPP / OUT Y003 / LDP X006 / PLS M10 / LDF X007 / PLF M11 / END'));
    igual(g.erros, []);
    igual(hexs(g), '2400 2401 6402 FFF8 C500 2403 FFFA 4404 C501 FFFB 4405 C502 FFFC C503 01CA 8406 0008 880A 01CB 8407 0009 880B 000F');
});

teste('Código FX: do desenho ao código (selo das capturas 08 e 10) e bytes no cabo', () => {
    const selo = L.compilar(EX.projeto('selo'));
    const g = CF.gerar(selo);
    igual(hexs(g), '2400 6500 5401 C500 2500 C501 000F');
    igual(CF.bytes([0x2400, 0x000F], 3), [0x00, 0x24, 0x0F, 0x00, 0xFF, 0xFF]);
    const doisSelos = L.compilar(proj(
        { l: [{ c: ['NA X0', 'NF X1'], s: 'OUT M0' }, { c: ['NA M0'] }], v: [[0, 0]] }, { l: [{ c: ['NA M0'], s: 'OUT Y0' }] },
        { l: [{ c: ['NA X2', 'NF X1'], s: 'OUT M1' }, { c: ['NA M1'] }], v: [[0, 0]] }, { l: [{ c: ['NA M1'], s: 'OUT Y1' }] }));
    igual(hexs(CF.gerar(doisSelos)), '2400 6800 5401 C800 2800 C500 2402 6801 5401 C801 2801 C501 000F');
});

teste('Código FX: reproduz a captura 13 (contatos de relés especiais M8000…M8232 = 2F + nº − 8000)', () => {
    const rel = [8000, 8001, 8002, 8003, 8004, 8005, 8011, 8012, 8013, 8014, 8020, 8021, 8022, 8200, 8232, 8122, 8100, 8109];
    const g = CF.gerar(lista(rel.map((m) => `LD M${m} / OUT Y000`).join(' / ') + ' / END'));
    igual(g.erros, []);
    igual(hexs(g), '2F00 C500 2F01 C500 2F02 C500 2F03 C500 2F04 C500 2F05 C500 2F0B C500 2F0C C500 2F0D C500 2F0E C500 2F14 C500 2F15 C500 2F16 C500 2FC8 C500 2FE8 C500 2F7A C500 2F64 C500 2F6D C500 000F');
    igual(CF.gerar(lista('LD X000 / OUT M8200 / END')).erros.map((e) => e.n), [1], 'bobina em relé especial ainda não capturada');
});

teste('Código FX: reproduz a captura 14 (ADD/SUB/MUL/DIV/INC/DEC em 16 e 32 bits, operandos K e D)', () => {
    const linhas = [['ADD', 'K10 K20 D0'], ['SUB', 'K8 K2 D1'], ['MUL', 'K2 K10 D2'], ['DIV', 'K100 K20 D3'], ['INC', 'D4'], ['DEC', 'D4'],
        ['DADD', 'K1000 K5000 D0'], ['DSUB', 'K10000 K9872 D2'], ['DMUL', 'K2 K10 D4'], ['DDIV', 'K4098 K1000 D6'], ['DINC', 'D8'], ['DEC', 'D10']];
    const p = [];
    linhas.forEach(([n, o]) => { p.push(0x2F00); const r = CF.aplicada(n, o.split(' ')); ok(!r.erro, r.erro); p.push(...r.palavras); });
    p.push(0x000F);
    igual(p.map(CF.hex4).join(' '), '2F00 0038 800A 8000 8014 8000 8600 8600 2F00 003A 8008 8000 8002 8000 8602 8600 2F00 003C 8002 8000 800A 8000 8604 8600 2F00 003E 8064 8000 8014 8000 8606 8600 2F00 0040 8608 8600 2F00 0042 8608 8600 2F00 0039 80E8 8003 8000 8000 8088 8013 8000 8000 8600 8600 8000 8000 2F00 003B 8010 8027 8000 8000 8090 8026 8000 8000 8604 8600 8000 8000 2F00 003D 8002 8000 8000 8000 800A 8000 8000 8000 8608 8600 8000 8000 2F00 003F 8002 8010 8000 8000 80E8 8003 8000 8000 860C 8600 8000 8000 2F00 0041 8610 8600 8000 8000 2F00 0042 8614 8600 000F');
    ok(CF.aplicada('XCH', ['D1', 'D0']).erro, 'XCH ainda não capturado');
});

teste('Código FX: reproduz a captura 15 (MOV, CMP, LD=, pulso P, K negativo, D200)', () => {
    const h = (n, o) => { const r = CF.aplicada(n, o.split(' ')); ok(!r.erro, r.erro); return r.palavras.map(CF.hex4).join(' '); };
    igual(h('MOV', 'K-5 D200'), '0028 80FB 80FF 8690 8601');
    igual(h('LD=', 'D0 K30'), '01D0 8600 8600 801E 8000');
    igual(h('ADDP', 'D0 K1 D0'), '1038 8600 8600 8001 8000 8600 8600');
    igual(h('CMP', 'D0 K50 M20'), '0024 8600 8600 8032 8000 8414 8008');
    igual(h('MOV', 'T0 D1'), '0028 8600 8200 8602 8600');
    igual(h('MOV', 'K4X000 D2'), '0028 8400 8804 8604 8600');
});

teste('Código FX: reproduz a captura 16 (operandos T, C, K2X, K4M, K4Y e M em CMP)', () => {
    const linhas = [['MOV', 'T1 D1'], ['MOV', 'T10 D1'], ['MOV', 'C0 D1'], ['MOV', 'C5 D1'], ['MOV', 'K2X000 D2'], ['MOV', 'K4M0 D2'],
        ['MOV', 'D0 K4Y000'], ['CMP', 'D0 K50 M0'], ['CMP', 'D0 K50 M100']];
    const p = [];
    linhas.forEach(([n, o]) => { p.push(0x2F00); const r = CF.aplicada(n, o.split(' ')); ok(!r.erro, r.erro); p.push(...r.palavras); });
    p.push(0x000F);
    igual(p.map(CF.hex4).join(' '), '2F00 0028 8602 8200 8602 8600 2F00 0028 8614 8200 8602 8600 2F00 0028 8600 8400 8602 8600 2F00 0028 860A 8400 8602 8600 2F00 0028 8400 8404 8604 8600 2F00 0028 8400 8808 8604 8600 2F00 0028 8600 8600 8400 8805 2F00 0024 8600 8600 8032 8000 8400 8008 2F00 0024 8600 8600 8032 8000 8464 8008 000F');
    ok(CF.aplicada('MOV', ['K4X010', 'D0']).erro, 'K4X010 ainda não capturado');
});

teste('Código FX: reproduz a captura 17 (contatos de comparação LD>=, LD<=, LD>, LD<, LD=)', () => {
    const p = [];
    ['LD>=', 'LD<=', 'LD>', 'LD<', 'LD='].forEach((n) => { const r = CF.aplicada(n, ['D0', 'K10']); ok(!r.erro, r.erro); p.push(...r.palavras, 0xC500); });
    p.push(0x000F);
    igual(p.map(CF.hex4).join(' '), '01DC 8600 8600 800A 8000 C500 01DA 8600 8600 800A 8000 C500 01D2 8600 8600 800A 8000 C500 01D4 8600 8600 800A 8000 C500 01D0 8600 8600 800A 8000 C500 000F');
    ok(CF.aplicada('LD<>', ['D0', 'K10']).erro, 'LD<> ainda não capturado');
});

teste('Código FX: reproduz a captura 18 (DSIN, DCOS, DTAN, DATAN, DSQR, DEXP)', () => {
    const p = [];
    ['DSIN', 'DCOS', 'DTAN', 'DATAN', 'DSQR', 'DEXP'].forEach((n) => { p.push(0x2F00); const r = CF.aplicada(n, ['D0', 'D2']); ok(!r.erro, r.erro); p.push(...r.palavras); });
    p.push(0x000F);
    igual(p.map(CF.hex4).join(' '), '2F00 0115 8600 8600 8000 8000 8604 8600 8000 8000 2F00 0117 8600 8600 8000 8000 8604 8600 8000 8000 2F00 0119 8600 8600 8000 8000 8604 8600 8000 8000 2F00 011F 8600 8600 8000 8000 8604 8600 8000 8000 2F00 0071 8600 8600 8000 8000 8604 8600 8000 8000 2F00 0109 8600 8600 8000 8000 8604 8600 8000 8000 000F');
    ok(CF.aplicada('SIN', ['D0', 'D2']).erro, 'SIN de 16 bits não existe/não capturado');
});

teste('Código FX: reproduz a captura 19 (BIN, BCD, FLT, INT de 16 bits)', () => {
    const p = [0x2F00, ...CF.aplicada('DSIN', ['D0', 'D2']).palavras];
    ['BIN', 'BCD', 'FLT', 'INT'].forEach((n) => { p.push(0x2F00); const r = CF.aplicada(n, ['D0', 'D2']); ok(!r.erro, r.erro); p.push(...r.palavras); });
    p.push(0x000F);
    igual(p.map(CF.hex4).join(' '), '2F00 0115 8600 8600 8000 8000 8604 8600 8000 8000 2F00 0036 8600 8600 8604 8600 2F00 0034 8600 8600 8604 8600 2F00 0072 8600 8600 8604 8600 2F00 0112 8600 8600 8604 8600 000F');
});

teste('Código FX: reproduz a captura 20 (RD3A e WR3A, entradas e saídas analógicas)', () => {
    const h = (n, o) => CF.aplicada(n, o.split(' ')).palavras.map(CF.hex4).join(' ');
    igual(h('RD3A', 'K0 K0 D0'), '0170 8000 8000 8000 8000 8600 8600');
    igual(h('RD3A', 'K0 K4 D4'), '0170 8000 8000 8004 8000 8608 8600');
    igual(h('WR3A', 'K0 K1 D1'), '0172 8000 8000 8001 8000 8602 8600');
    igual(CF.instrucao({ op: 'LD', a: 'M8011' }).palavras, [0x2F0B]);
});

teste('Código FX: o que ainda não foi capturado volta com erro, sem adivinhar', () => {
    const g = CF.gerar(lista('LD S0 / ANDP X001 / OUT Y000 / LD X000 / RST C0 / END'));
    igual(g.erros.map((e) => e.n), [0, 1, 4]);
    ok(!g.completo);
    const ex = EX.LISTA.map((e) => [e.id, CF.gerar(L.compilar(EX.projeto(e.id))).completo]);
    igual(ex.filter(([, c]) => !c).map(([id]) => id), ['contador'], 'só o contador usa RST C0');
});

// ---------------------------------------------------------------- gravação no CLP (fase 3)
const txt = (b) => String.fromCharCode(...b);
teste('Gravador: quadros idênticos aos das capturas 05 (E7, F7, E1, E8, B)', () => {
    const seq = GR.sequencia([0x2400, 0xC500, 0x000F]).map((p) => txt(p.q));
    igual(seq[0], '\x02E77660\x0352');
    igual(seq[1], '\x02F71805C1FD5C0FF\x0380');
    ok(seq[2].startsWith('\x02E11805CFE002400C50F00FFFF') && seq[2].endsWith('\x0329') && seq[2].length === 521, 'quadro do programa');
    igual(seq[3], '\x02E87660\x0353');
    igual(seq[4], '\x02B\x0345');
    igual(txt(GR.quadro('00E0202')), '\x0200E0202\x036C');
    let erro = ''; try { GR.sequencia(new Array(128).fill(0xFFFF)); } catch (e) { erro = e.message; }
    ok(/127/.test(erro), 'limite de 127 passos');
});

/** CLP simulado: responde como o FX3U das capturas. */
function clpFalso(opcoes = {}) {
    const fila = [], mem = {}, enviados = [];
    const responde = (corpo) => { const c = Array.from(corpo, (x) => x.charCodeAt(0)).concat(3); const sm = c.reduce((a, b) => a + b, 0) & 0xFF; fila.push(2, ...c, ...Array.from(sm.toString(16).toUpperCase().padStart(2, '0'), (x) => x.charCodeAt(0))); };
    return {
        enviados, mem,
        async escrever(b) {
            if (b.length === 1 && b[0] === 5) { fila.push(6); enviados.push('ENQ'); return; }
            const corpo = txt(b.slice(1, b.indexOf(3)));
            enviados.push(corpo.slice(0, 9));
            if (corpo === '00E0202') responde(opcoes.d8001 || 'B15E');
            else if (corpo === 'E01800002') responde(opcoes.cap || '1000');
            else if (corpo === 'F50100060') responde(opcoes.run || '0');
            else if (corpo.startsWith('E11805CFE')) { mem.prog = corpo.slice(9); fila.push(6); }
            else if (corpo.startsWith('E01805C')) { const n = parseInt(corpo.slice(7, 9), 16); responde(opcoes.estraga ? '0000' : mem.prog.slice(0, 2 * n)); }
            else fila.push(6);
        },
        async lerByte() { return fila.length ? fila.shift() : null; }
    };
}

teste('Gravador: grava e confere com um CLP simulado; recusa RUN, outro CLP e leitura diferente', async () => {
    const clp = clpFalso();
    const ok1 = await GR.sessao(clp).gravar([0x2F0D, 0xC500, 0x000F]);
    ok(ok1 === true);
    igual(clp.enviados, ['ENQ', '00E0202', 'E01800002', 'F50100060', 'E77660', 'F71805C1F', 'E11805CFE', 'E87660', 'B', 'E01805C06']);
    ok(clp.mem.prog.startsWith('0D2F00C50F00FFFF'));
    const falha = async (o, re) => { let m = ''; try { await GR.sessao(clpFalso(o)).gravar([0x000F]); } catch (e) { m = e.message; } ok(re.test(m), m || 'devia falhar'); };
    await falha({ run: '1' }, /RUN/);
    await falha({ d8001: '0A00' }, /FX3U/);
    await falha({ cap: '0200' }, /capacidade/);
    await falha({ estraga: true }, /não confere/);
});

// ---------------------------------------------------------------- plantas virtuais
/** Roda um programa ligado à planta por 'ms' milissegundos, em varreduras de 'dt'. acoes(t) liga/desliga botões. */
function rodarPlanta(projeto, plantaId, ms, acoes, dt = 20) {
    const def = PL.porId(plantaId), e = def.novo();
    const c = L.compilar(projeto);
    ok(!c.erros.length, JSON.stringify(c.erros));
    const s = S.novo(c.lista);
    const eventos = [];
    for (let t = 0; t < ms; t += dt) {
        if (acoes) acoes(t, s, e);
        const sen = def.sensores(e); Object.keys(sen).forEach((op) => S.entrada(s, op, sen[op]));
        S.varrer(s, dt);
        const ev = def.passo(e, (op) => S.ler(s, op), dt);
        if (ev.cicloCompleto !== undefined) eventos.push(ev.cicloCompleto);
    }
    return { e, s, eventos };
}

teste('Planta portão: o exemplo abre, para no fim de curso, fecha e completa o ciclo sem alarme', () => {
    const r = rodarPlanta(EX.projeto('portao'), 'portao', 14000, (t, s) => {
        S.entrada(s, 'X000', t >= 100 && t < 300);     // aperta abrir
        S.entrada(s, 'X001', t >= 6500 && t < 6700);   // aperta fechar
    });
    igual(r.e.alarmes, []);
    ok(r.e.pos <= 0.02, 'fechado no fim: ' + r.e.pos);
    igual(r.eventos, [true], 'um ciclo completo sem alarme');
    ok(!S.ler(r.s, 'Y000') && !S.ler(r.s, 'Y001'), 'motor desligado no fim');
});

teste('Planta portão: fotocélula para o fechamento; programa sem proteção bate no carro e força o batente', () => {
    // exemplo: carro entra no meio do fechamento → para, sem colisão
    const r = rodarPlanta(EX.projeto('portao'), 'portao', 9000, (t, s, e) => {
        S.entrada(s, 'X000', t >= 0 && t < 200);
        S.entrada(s, 'X001', t >= 5600 && t < 5800);
        if (t === 6400) e.carro = true;
    });
    igual(r.e.alarmes, []);
    ok(r.e.pos > 0.5 && !S.ler(r.s, 'Y001'), 'parou antes do carro: ' + r.e.pos);
    // programa ingênuo: fechar sem fim de curso nem fotocélula
    const ruim = proj({ l: [{ c: ['NA X0'], s: 'OUT Y0' }] }, { l: [{ c: ['NA X1'], s: 'OUT Y1' }] });
    const r2 = rodarPlanta(ruim, 'portao', 8000, (t, s, e) => { S.entrada(s, 'X000', t < 6500); if (t === 5200) e.carro = true; });
    ok(r2.e.alarmes.some((a) => a.id === 'batente'), 'forçando no batente');
    const r3 = rodarPlanta(ruim, 'portao', 4000, (t, s, e) => { if (t === 0) { e.pos = 1; e.carro = true; } S.entrada(s, 'X001', true); });
    ok(r3.e.alarmes.some((a) => a.id === 'colisao'), 'colisão com o carro');
    const r4 = rodarPlanta(proj({ l: [{ c: ['NA X0'], s: 'OUT Y0' }] }, { l: [{ c: ['NA X0'], s: 'OUT Y1' }] }), 'portao', 200, (t, s) => S.entrada(s, 'X000', true));
    ok(r4.e.alarmes.some((a) => a.id === 'ambos'), 'abrir e fechar juntos');
});

teste('Planta portão: falha no fim de curso aberto faz o motor forçar; desenho sai em SVG', () => {
    const r = rodarPlanta(EX.projeto('portao'), 'portao', 8000, (t, s, e) => { e.falhas.fca = true; S.entrada(s, 'X000', t < 200); });
    ok(r.e.alarmes.some((a) => a.id === 'batente'));
    const svg = PL.porId('portao').desenhar(r.e, () => false);
    ok(svg.startsWith('<svg') && svg.includes('X002'), 'svg');
    igual(CF.gerar(L.compilar(EX.projeto('portao'))).completo, true, 'o exemplo do portão pode ser gravado no CLP');
});

teste("Planta caixa d'água: o exemplo liga no nível baixo, desliga no alto e fecha o ciclo sem alarme", () => {
    const r = rodarPlanta(EX.projeto('caixa'), 'caixa', 60000, null, 50);
    igual(r.e.alarmes, []);
    ok(r.eventos.filter((x) => x === true).length >= 2, 'ciclos completos: ' + JSON.stringify(r.eventos));
    ok(r.e.nivel > 0.15 && r.e.nivel < 0.95, 'nível dentro da faixa: ' + r.e.nivel);
    // torneira fechada: enche até o alto e a bomba para de vez
    const r2 = rodarPlanta(EX.projeto('caixa'), 'caixa', 30000, (t, s, e) => { if (t === 0) { e.nivel = 0.1; e.torneira = false; } }, 50);
    igual(r2.e.alarmes, []);
    ok(r2.e.nivel >= 0.9 && r2.e.nivel < 0.95 && !S.ler(r2.s, 'Y000'), 'parou no alto: ' + r2.e.nivel);
    // chave desligada: a bomba não liga
    const r3 = rodarPlanta(EX.projeto('caixa'), 'caixa', 3000, (t, s, e) => { if (t === 0) { e.nivel = 0.1; e.chave = false; } }, 50);
    ok(!S.ler(r3.s, 'Y000') && S.ler(r3.s, 'Y001'), 'chave desligada: bomba parada e lâmpada de nível baixo acesa');
});

teste("Planta caixa d'água: sem selo dá liga-desliga; boia alta travada transborda; sem bomba seca", () => {
    const semSelo = proj({ l: [{ c: ['NF X1'], s: 'OUT Y0' }] });
    const r = rodarPlanta(semSelo, 'caixa', 30000, null, 50);
    ok(r.e.alarmes.some((a) => a.id === 'partidas'), 'liga-desliga');
    const r2 = rodarPlanta(EX.projeto('caixa'), 'caixa', 30000, (t, s, e) => { if (t === 0) e.nivel = 0.1; e.falhas.alta = true; e.torneira = false; }, 50);
    ok(r2.e.alarmes.some((a) => a.id === 'transbordo'), 'transbordo');
    const r3 = rodarPlanta(proj({ l: [{ c: ['NA X0'], s: 'OUT Y1' }] }), 'caixa', 15000, null, 50);
    ok(r3.e.alarmes.some((a) => a.id === 'seca'), 'secou');
    const def = PL.porId('caixa');
    ok(def.desenhar(def.novo(), () => false).startsWith('<svg'), 'svg');
    igual(CF.gerar(L.compilar(EX.projeto('caixa'))).completo, true, 'o exemplo da caixa pode ser gravado no CLP');
});

teste('Planta esteira: o exemplo separa metálicas e não metálicas sem erro e cumpre a missão', () => {
    const r = rodarPlanta(EX.projeto('esteira'), 'esteira', 40000, (t, s) => {
        S.entrada(s, 'X000', t >= 0 && t < 200);
    });
    igual(r.e.alarmes, []);
    ok(r.e.caixa.metal[0] >= 5 && r.e.caixa.plastico[0] >= 5, 'separou: ' + JSON.stringify(r.e.caixa));
    igual([r.e.caixa.metal[1], r.e.caixa.plastico[1], r.e.chao], [0, 0, 0], 'sem erro nem peça no chão');
    igual(r.eventos, [true], 'missão uma vez');
    // botão para: a esteira para e as peças ficam paradas
    const r2 = rodarPlanta(EX.projeto('esteira'), 'esteira', 6000, (t, s) => { S.entrada(s, 'X000', t < 200); S.entrada(s, 'X001', t >= 3000 && t < 3200); });
    const xs = r2.e.pecas.map((p) => p.x);
    ok(!S.ler(r2.s, 'Y000') && xs.length > 0, 'parou');
});

teste('Planta esteira: sem atuadores as peças caem no chão; trocando os sensores, caixa errada; indutivo queimado', () => {
    const so = proj({ l: [{ c: ['NA X0', 'NF X1'], s: 'OUT Y0' }, { c: ['NA Y0'] }], v: [[0, 0]] });
    const r = rodarPlanta(so, 'esteira', 12000, (t, s) => S.entrada(s, 'X000', t < 200));
    ok(r.e.chao > 0 && r.e.alarmes.some((a) => a.id === 'chao'), 'caiu no chão');
    const r2 = rodarPlanta(EX.projeto('esteira'), 'esteira', 20000, (t, s, e) => { e.falhas.ind = true; S.entrada(s, 'X000', t < 200); });
    ok(r2.e.caixa.plastico[1] > 0 && r2.e.alarmes.some((a) => a.id === 'errada'), 'metálica na caixa errada');
    const def = PL.porId('esteira');
    ok(def.desenhar(def.novo(), () => false).startsWith('<svg'), 'svg');
    igual(CF.gerar(L.compilar(EX.projeto('esteira'))).completo, true, 'o exemplo da esteira pode ser gravado no CLP');
});

teste('Planta misturador: o exemplo faz a receita (5 s + 5 s, mistura 10 s, esvazia) e 3 lotes bons cumprem a missão', () => {
    const aperta = (t, s) => S.entrada(s, 'X000', [0, 30000, 60000].some((a) => t >= a && t < a + 200));
    const r = rodarPlanta(EX.projeto('misturador'), 'misturador', 90000, aperta, 50);
    igual(r.e.alarmes, []);
    igual([r.e.lotes, r.e.ruins], [3, 0], 'lotes');
    igual(r.eventos.filter((x) => x === true).length, 1, 'missão uma vez');
    // meio da receita: aos 7 s a válvula 2 está aberta e o tanque tem ~40 % de azul
    const r2 = rodarPlanta(EX.projeto('misturador'), 'misturador', 7000, (t, s) => S.entrada(s, 'X000', t < 200), 50);
    ok(S.ler(r2.s, 'Y001') && !S.ler(r2.s, 'Y000') && Math.abs(r2.e.v1 - 0.4) < 0.03, 'passo 2: ' + r2.e.v1);
    const r3 = rodarPlanta(EX.projeto('misturador'), 'misturador', 15000, (t, s) => S.entrada(s, 'X000', t < 200), 50);
    ok(S.ler(r3.s, 'Y002') && r3.e.mix > 0.3, 'passo 3 misturando: ' + r3.e.mix);
});

teste('Planta misturador: tempo errado dá receita errada; sem misturar avisa; válvula entupida', () => {
    const p = EX.projeto('misturador');
    p.degraus[6].linhas[0][L.NC - 1].k = 30;                 // T1 = 3 s
    const r = rodarPlanta(p, 'misturador', 30000, (t, s) => S.entrada(s, 'X000', t < 200), 50);
    ok(r.e.alarmes.some((a) => a.id === 'receita') && r.e.ruins === 1, 'receita errada');
    const p2 = EX.projeto('misturador');
    p2.degraus[10].linhas[0][L.NC - 1].k = 20;               // mistura só 2 s
    const r2 = rodarPlanta(p2, 'misturador', 25000, (t, s) => S.entrada(s, 'X000', t < 200), 50);
    ok(r2.e.alarmes.some((a) => a.id === 'semMexer'), 'sem misturar');
    const r3 = rodarPlanta(EX.projeto('misturador'), 'misturador', 30000, (t, s, e) => { e.falhas.v1 = true; S.entrada(s, 'X000', t < 200); }, 50);
    ok(r3.e.alarmes.some((a) => a.id === 'receita'), 'entupida → receita errada');
    const def = PL.porId('misturador');
    ok(def.desenhar(def.novo(), () => false).startsWith('<svg'), 'svg');
    igual(CF.gerar(L.compilar(EX.projeto('misturador'))).completo, true, 'o exemplo do misturador pode ser gravado no CLP');
});

teste('Planta cruzamento: o exemplo alterna as ruas sem conflito, os carros passam e não batem', () => {
    const r = rodarPlanta(EX.projeto('cruzamento'), 'cruzamento', 45000, null, 20);
    igual(r.e.alarmes, []);
    ok(r.e.passouA >= 5 && r.e.passouB >= 3, `carros: A ${r.e.passouA}, B ${r.e.passouB}`);
    igual(r.eventos.filter((x) => x === true).length, 1, 'missão uma vez');
    // aos 6 s: rua A amarela e rua B vermelha
    const r2 = rodarPlanta(EX.projeto('cruzamento'), 'cruzamento', 6000, null, 20);
    ok(S.ler(r2.s, 'Y001') && S.ler(r2.s, 'Y005') && !S.ler(r2.s, 'Y000') && !S.ler(r2.s, 'Y003'), 'fase amarelo A');
    // noturno: só amarelos, piscando
    const r3 = rodarPlanta(EX.projeto('cruzamento'), 'cruzamento', 3000, (t, s, e) => { e.noturno = true; }, 20);
    ok(!S.ler(r3.s, 'Y000') && !S.ler(r3.s, 'Y002') && !S.ler(r3.s, 'Y003') && !S.ler(r3.s, 'Y005'), 'noturno sem verde/vermelho');
    igual(r3.e.alarmes, []);
});

teste('Planta cruzamento: verde nas duas ruas dá conflito e batida; verde direto para vermelho avisa', () => {
    const r = rodarPlanta(proj({ l: [{ c: ['NA X0'], s: 'OUT Y0' }] }, { l: [{ c: ['NA X0'], s: 'OUT Y3' }] }), 'cruzamento', 15000, null, 20);
    ok(r.e.alarmes.some((a) => a.id === 'conflito') && r.e.alarmes.some((a) => a.id === 'batida'), 'conflito e batida');
    const semAm = proj({ l: [{ c: ['NA X0'], s: 'TMR T0 20' }] }, { l: [{ c: ['NA X0', 'NF T0'], s: 'OUT Y0' }] }, { l: [{ c: ['NA T0'], s: 'OUT Y2' }] });
    const r2 = rodarPlanta(semAm, 'cruzamento', 3000, null, 20);
    ok(r2.e.alarmes.some((a) => a.id === 'amareloA'), 'sem amarelo');
    const def = PL.porId('cruzamento');
    ok(def.desenhar(def.novo(), () => false).startsWith('<svg'), 'svg');
    igual(CF.gerar(L.compilar(EX.projeto('cruzamento'))).completo, true, 'o exemplo do cruzamento pode ser gravado no CLP');
});

teste('Planta elevador: o exemplo atende térreo, 1º e 2º, parando no andar certo', () => {
    const chama = (agenda) => (t, s) => ['X000', 'X001', 'X002'].forEach((op) => S.entrada(s, op, agenda.some(([a, o]) => o === op && t >= a && t < a + 200)));
    const r = rodarPlanta(EX.projeto('elevador'), 'elevador', 20000, chama([[0, 'X002'], [7000, 'X001'], [12000, 'X000']]), 20);
    igual(r.e.alarmes, []);
    ok(Math.abs(r.e.pos) <= 0.03, 'voltou ao térreo: ' + r.e.pos);
    igual(r.eventos.filter((x) => x === true).length, 1, 'missão');
    const r2 = rodarPlanta(EX.projeto('elevador'), 'elevador', 6000, chama([[0, 'X002']]), 20);
    ok(Math.abs(r2.e.pos - 2) <= 0.03 && !S.ler(r2.s, 'Y000'), 'parou no 2º: ' + r2.e.pos);
    const r3 = rodarPlanta(EX.projeto('elevador'), 'elevador', 9000, chama([[0, 'X002'], [6000, 'X001']]), 20);
    ok(Math.abs(r3.e.pos - 1) <= 0.03, 'desceu ao 1º: ' + r3.e.pos);
});

teste('Planta elevador: porta aberta não deixa andar; sem sensor bate no topo; sobe e desce juntos', () => {
    const r = rodarPlanta(EX.projeto('elevador'), 'elevador', 4000, (t, s, e) => { if (t === 0) e.porta = true; S.entrada(s, 'X002', t < 200); }, 20);
    ok(Math.abs(r.e.pos) <= 0.03 && !r.e.alarmes.length, 'parado com a porta aberta');
    const r2 = rodarPlanta(EX.projeto('elevador'), 'elevador', 8000, (t, s, e) => { e.falhas.s2 = true; S.entrada(s, 'X002', t < 200); }, 20);
    ok(r2.e.alarmes.some((a) => a.id === 'topo'), 'bateu no topo');
    const r3 = rodarPlanta(proj({ l: [{ c: ['NA X0'], s: 'OUT Y0' }] }, { l: [{ c: ['NA X0'], s: 'OUT Y1' }] }), 'elevador', 300, (t, s) => S.entrada(s, 'X000', true), 20);
    ok(r3.e.alarmes.some((a) => a.id === 'ambos'), 'ambos');
    const r4 = rodarPlanta(proj({ l: [{ c: ['NA X0'], s: 'OUT Y0' }] }), 'elevador', 1000, (t, s, e) => { if (t === 0) e.porta = true; S.entrada(s, 'X000', true); }, 20);
    ok(r4.e.alarmes.some((a) => a.id === 'porta'), 'andou com a porta aberta');
    const def = PL.porId('elevador');
    ok(def.desenhar(def.novo(), () => false).startsWith('<svg'), 'svg');
    igual(CF.gerar(L.compilar(EX.projeto('elevador'))).completo, true, 'o exemplo do elevador pode ser gravado no CLP');
});

teste('Planta grãos: o exemplo descarrega o caminhão, limpa, seca a 13 % e entrega sem alarme', () => {
    const r = rodarPlanta(EX.projeto('graos'), 'graos', 90000, (t, s) => S.entrada(s, 'X000', t < 200), 50);
    igual(r.e.alarmes, []);
    ok(r.e.silo > 0.9 && r.e.sec <= 0.01, 'entregue: ' + r.e.silo);
    ok(Math.abs(r.e.uSaida - 0.13) <= 0.006, 'umidade na saída: ' + r.e.uSaida);
    ok(Math.abs(r.e.impurezas - 0.04) < 0.005, 'impurezas: ' + r.e.impurezas);
    ok(r.e.T < 90, 'temperatura máxima ok');
    igual(r.eventos.filter((x) => x === true).length, 1, 'missão');
    ok(r.e.cam === null || r.e.cam.estado !== 'parado', 'caminhão vazio foi embora');
});

teste('Planta grãos: ordem errada embucha; sem termostato pega fogo; descarregar cedo sai úmido', () => {
    const p = EX.projeto('graos');
    p.degraus[12].linhas[0][0] = { t: 'NA', op: 'M10' };           // elevador 1 liga junto, pré-limpeza só depois
    p.degraus[11].linhas[0][0] = { t: 'NA', op: 'T11' };
    p.degraus[10].linhas[0][L.NC - 1].k = 80;                      // pré-limpeza só 8 s depois
    const r = rodarPlanta(p, 'graos', 20000, (t, s) => S.entrada(s, 'X000', t < 200), 50);
    ok(r.e.alarmes.some((a) => a.id === 'preEmbucha'), 'embuchou: ' + JSON.stringify(r.e.alarmes));
    const r2 = rodarPlanta(EX.projeto('graos'), 'graos', 60000, (t, s, e) => { e.falhas.termo = true; S.entrada(s, 'X000', t < 200); }, 50);
    ok(r2.e.alarmes.some((a) => a.id === 'fogo'), 'fogo');
    const p3 = EX.projeto('graos');
    p3.degraus[17].linhas[0][1] = { t: 'NA', op: 'X5' };          // vai descarregar quando chega a 70 °C
    const r3 = rodarPlanta(p3, 'graos', 60000, (t, s) => S.entrada(s, 'X000', t < 200), 50);
    ok(r3.e.alarmes.some((a) => a.id === 'umido'), 'saiu úmido');
    const def = PL.porId('graos');
    ok(def.desenhar(def.novo(), () => false).startsWith('<svg'), 'svg');
    igual(CF.gerar(L.compilar(EX.projeto('graos'))).completo, true, 'o exemplo dos grãos pode ser gravado no CLP');
});

// ---------------------------------------------------------------- execução
async function executar(saida) {
    let falhas = 0;
    for (const t of TESTES) {
        try { await t.f(); saida(`✔ ${t.nome}`, true); } catch (e) { falhas++; saida(`✘ ${t.nome}\n    ${e.message}`, false); }
    }
    saida(`\n${TESTES.length - falhas} de ${TESTES.length} testes passaram.`, !falhas);
    return falhas;
}

if (typeof module !== 'undefined' && typeof window === 'undefined') {
    executar((t) => console.log(t)).then((f) => process.exit(f ? 1 : 0));
} else {
    window.addEventListener('DOMContentLoaded', () => {
        const el = document.getElementById('resultado');
        executar((t, bom) => { const p = document.createElement('pre'); p.textContent = t; p.style.color = bom ? '#1f7a44' : '#b3261e'; el.appendChild(p); });
    });
}
