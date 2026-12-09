/**
 * © 2026 Editor Ladder — Marlon Soares Sigales e Ádamo de Sousa Araújo. Todos os direitos reservados; copiar, reproduzir ou alterar exige autorização dos autores (ver LICENSE).
 *
 * Núcleo do diagrama ladder: modelo do projeto, validação dos dispositivos e tradução do ladder para a
 * lista de instruções da família FX3U (LD, AND, OR, ANB, ORB, MPS/MRD/MPP, OUT, SET, RST, PLS, PLF, END).
 * Código próprio, escrito a partir do manual de programação público da família; não usa nem copia
 * nenhum software de terceiros.
 *
 * Modelo de um degrau (rung):
 *   linhas[r][c] = célula ou null. Colunas 0..NC-2 recebem contatos ou fio; a coluna NC-1 recebe a saída.
 *   v[r][c] = true liga verticalmente o lado direito da célula (r,c) à linha r+1 (ramo em paralelo).
 * Células:
 *   { t: 'NA' | 'NF' | 'P' | 'F' | 'H', op }      contato aberto, fechado, de subida, de descida; H = fio
 *   { t: 'OUT' | 'SET' | 'RST' | 'PLS' | 'PLF', op } saídas
 *   { t: 'TMR', op: 'T0', k: 50 }  { t: 'CNT', op: 'C0', k: 10 }
 *
 * Funções puras: rodam no navegador e no Node (tests/testes.js).
 */

'use strict';

const Ladder = (() => {
    const NC = 9;            // 8 colunas de contato + 1 de saída
    const MAX_LINHAS = 8;    // linhas (ramos) por degrau
    const APP = 'editor-ladder';
    const VERSAO = 1;

    const CONTATOS = ['NA', 'NF', 'P', 'F'];
    const SAIDAS = ['OUT', 'SET', 'RST', 'PLS', 'PLF', 'TMR', 'CNT'];
    const NOMES = {
        NA: 'Contato aberto (NA)', NF: 'Contato fechado (NF)', P: 'Contato de subida (pulso ↑)', F: 'Contato de descida (pulso ↓)',
        H: 'Fio horizontal', OUT: 'Bobina (saída)', SET: 'SET (liga e mantém)', RST: 'RST (desliga / zera)',
        PLS: 'PLS (pulso na subida)', PLF: 'PLF (pulso na descida)', TMR: 'Temporizador', CNT: 'Contador'
    };

    // ------------------------------------------------------------ dispositivos
    /** Normaliza um operando digitado ("x1", "Y 10", "t0") para o formato da família (X001, Y010, T0). null se inválido. */
    function normalizar(txt) {
        const m = /^\s*([XYMTCS])\s*0*(\d+)\s*$/i.exec(String(txt ?? ''));
        if (!m) return null;
        const tipo = m[1].toUpperCase(), num = m[2];
        if ((tipo === 'X' || tipo === 'Y')) {
            if (!/^[0-7]+$/.test(num) || parseInt(num, 8) > 0o377) return null; // X e Y são octais (X000–X377)
            return tipo + num.padStart(3, '0');
        }
        const n = parseInt(num, 10);
        const lim = { M: (v) => v <= 7679 || (v >= 8000 && v <= 8511), T: (v) => v <= 511, C: (v) => v <= 255, S: (v) => v <= 4095 };
        return lim[tipo](n) ? tipo + n : null;
    }
    const tipoDe = (op) => String(op || '').charAt(0);
    const numDe = (op) => { const t = tipoDe(op), s = String(op).slice(1); return t === 'X' || t === 'Y' ? parseInt(s, 8) : parseInt(s, 10); };
    const especial = (op) => tipoDe(op) === 'M' && numDe(op) >= 8000;

    /** Erro (texto) ou '' para a célula. Também normaliza o operando dentro da própria célula. */
    function validarCelula(cel) {
        if (!cel || cel.t === 'H') return '';
        const op = normalizar(cel.op);
        if (!op) return `operando "${cel.op || ''}" inválido (ex.: X000, Y001, M10, T0, C0; X e Y são octais)`;
        cel.op = op;
        const t = tipoDe(op), n = numDe(op);
        if (CONTATOS.includes(cel.t)) return '';
        if (cel.t === 'OUT' || cel.t === 'SET' || cel.t === 'PLS' || cel.t === 'PLF') {
            if (t !== 'Y' && t !== 'M' && !(t === 'S' && cel.t === 'SET')) return `${cel.t} só aceita Y ou M (recebeu ${op})`;
            if (especial(op)) return `${op} é um relé especial do sistema; use M0–M7679`;
            return '';
        }
        if (cel.t === 'RST') {
            if (t === 'X') return 'RST não aceita entradas X';
            if (especial(op)) return `${op} é um relé especial do sistema`;
            return '';
        }
        if (cel.t === 'TMR' || cel.t === 'CNT') {
            if (cel.t === 'TMR' && (t !== 'T' || n > 245)) return 'o temporizador deve ser T0–T245';
            if (cel.t === 'CNT' && (t !== 'C' || n > 199)) return 'o contador deve ser C0–C199';
            const k = Number(cel.k);
            if (!Number.isInteger(k) || k < 1 || k > 32767) return 'o valor K deve ser inteiro de 1 a 32767';
            cel.k = k;
            return '';
        }
        return `tipo de célula desconhecido (${cel.t})`;
    }

    /** Base de tempo do temporizador, em ms (T0–T199: 100 ms; T200–T245: 10 ms). */
    const baseTempo = (op) => (numDe(op) >= 200 ? 10 : 100);

    // ------------------------------------------------------------ projeto
    function degrauVazio(linhas = 1) {
        return { comentario: '', linhas: Array.from({ length: linhas }, () => Array(NC).fill(null)), v: Array.from({ length: linhas }, () => Array(NC).fill(false)) };
    }
    function novoProjeto() {
        return { app: APP, versao: VERSAO, nome: 'Novo programa', descricao: '', rotulos: {}, degraus: [degrauVazio()] };
    }

    function celulaValida(c, col) {
        if (!c || typeof c !== 'object' || typeof c.t !== 'string') return null;
        const t = c.t.toUpperCase();
        const ehSaida = SAIDAS.includes(t), ehContato = CONTATOS.includes(t) || t === 'H';
        if (col === NC - 1 ? !ehSaida : !ehContato) return null;
        const n = { t };
        if (t !== 'H') n.op = String(c.op ?? '').slice(0, 12);
        if (t === 'TMR' || t === 'CNT') n.k = Number(c.k) || 1;
        return n;
    }

    /**
     * Completa ou conserta um projeto lido de arquivo ou do navegador (nunca lança erro).
     * Aceita a versão 1 e arquivos sem versão; o que vier a mais é ignorado.
     */
    function normalizarProjeto(p) {
        const n = novoProjeto();
        if (!p || typeof p !== 'object') return n;
        if (typeof p.nome === 'string' && p.nome.trim()) n.nome = p.nome.slice(0, 120);
        if (typeof p.descricao === 'string') n.descricao = p.descricao.slice(0, 2000);
        if (p.rotulos && typeof p.rotulos === 'object') {
            Object.entries(p.rotulos).forEach(([k, v]) => { const op = normalizar(k); if (op && typeof v === 'string' && v.trim()) n.rotulos[op] = v.slice(0, 40); });
        }
        if (Array.isArray(p.degraus) && p.degraus.length) {
            n.degraus = p.degraus.slice(0, 500).map((d) => {
                const linhas = Array.isArray(d && d.linhas) && d.linhas.length ? d.linhas.slice(0, MAX_LINHAS) : [[]];
                const g = degrauVazio(linhas.length);
                g.comentario = typeof d.comentario === 'string' ? d.comentario.slice(0, 300) : '';
                linhas.forEach((lin, r) => {
                    for (let c = 0; c < NC; c++) g.linhas[r][c] = celulaValida(Array.isArray(lin) ? lin[c] : null, c);
                    for (let c = 0; c < NC - 1; c++) g.v[r][c] = r < linhas.length - 1 && !!(d.v && d.v[r] && d.v[r][c]);
                });
                return g;
            });
        }
        return n;
    }

    // ------------------------------------------------------------ grafo do degrau
    /**
     * Nós ficam nas fronteiras entre colunas: (b, r), b = 0..NC-1. A fronteira 0 é o barramento da esquerda.
     * Ligações verticais juntam nós da mesma fronteira em grupos. Cada contato ou fio é uma aresta do
     * grupo à esquerda para o grupo à direita.
     */
    function grafo(deg) {
        const R = deg.linhas.length;
        const pai = new Map();
        const id = (b, r) => b * 100 + r;
        const achar = (x) => { while (pai.get(x) !== x) { pai.set(x, pai.get(pai.get(x))); x = pai.get(x); } return x; };
        const unir = (a, b) => { a = achar(a); b = achar(b); if (a !== b) pai.set(Math.max(a, b), Math.min(a, b)); };
        for (let b = 0; b < NC; b++) for (let r = 0; r < R; r++) pai.set(id(b, r), id(b, r));
        for (let r = 1; r < R; r++) unir(id(0, 0), id(0, r)); // barramento da esquerda
        for (let r = 0; r < R - 1; r++) for (let c = 0; c < NC - 1; c++) if (deg.v[r][c]) unir(id(c + 1, r), id(c + 1, r + 1));
        const grupo = (b, r) => achar(id(b, r));
        const arestas = [];
        for (let r = 0; r < R; r++) for (let c = 0; c < NC - 1; c++) {
            const cel = deg.linhas[r][c];
            if (cel) arestas.push({ de: grupo(c, r), para: grupo(c + 1, r), cel, r, c });
        }
        const trilho = grupo(0, 0);
        // alcançáveis a partir do barramento, na ordem das fronteiras (já é uma ordem topológica)
        const alcanca = new Set([trilho]);
        for (let b = 0; b < NC - 1; b++) arestas.filter((a) => a.c === b && alcanca.has(a.de)).forEach((a) => alcanca.add(a.para));
        const entradas = new Map();
        arestas.forEach((a) => { if (alcanca.has(a.de)) { if (!entradas.has(a.para)) entradas.set(a.para, []); entradas.get(a.para).push(a); } });
        // dominadores (cadeia): dom(g) = {g} ∪ ⋂ dom(predecessores)
        const dom = new Map([[trilho, new Set([trilho])]]);
        const ordem = [...alcanca].sort((a, b) => Math.floor(a / 100) - Math.floor(b / 100) || a - b);
        ordem.forEach((g) => {
            if (g === trilho) return;
            let s = null;
            entradas.get(g).forEach((a) => { const d = dom.get(a.de); s = s ? new Set([...s].filter((x) => d.has(x))) : new Set(d); });
            s.add(g); dom.set(g, s);
        });
        const idom = (g) => [...dom.get(g)].filter((x) => x !== g).sort((a, b) => b - a)[0];
        return { R, grupo, arestas, trilho, alcanca, entradas, idom };
    }

    // ------------------------------------------------------------ expressões
    const VERDADE = { k: 'T' };
    function E(l) { // E lógico (série)
        const itens = [];
        l.forEach((x) => { if (x.k === 'A') itens.push(...x.l); else if (x.k !== 'T') itens.push(x); });
        return itens.length === 0 ? VERDADE : itens.length === 1 ? itens[0] : { k: 'A', l: itens };
    }
    function OU(l) { // OU lógico (paralelo)
        if (l.some((x) => x.k === 'T')) return VERDADE;
        const itens = [], vistos = new Set();
        l.forEach((x) => (x.k === 'O' ? x.l : [x]).forEach((y) => { const c = chave(y); if (!vistos.has(c)) { vistos.add(c); itens.push(y); } }));
        return itens.length === 1 ? itens[0] : { k: 'O', l: itens };
    }
    function chave(x) {
        if (x.k === 'T') return '1';
        if (x.k === 'C') return `${x.r},${x.c}`;
        return `${x.k}(${x.l.map(chave).join(' ')})`;
    }
    const elemento = (a) => (a.cel.t === 'H' ? VERDADE : { k: 'C', cel: a.cel, r: a.r, c: a.c });

    /** Expressão do caminho entre o grupo D (que domina X) e o grupo X. */
    function expressao(G, D, X, memo = new Map()) {
        const k = D + '>' + X;
        if (memo.has(k)) return memo.get(k);
        let res;
        if (X === D) res = VERDADE;
        else {
            const ent = G.entradas.get(X);
            if (ent.length === 1) res = E([expressao(G, D, ent[0].de, memo), elemento(ent[0])]);
            else {
                const I = G.idom(X);
                const ramos = OU(ent.map((a) => E([expressao(G, I, a.de, memo), elemento(a)])));
                res = I === D ? ramos : E([expressao(G, D, I, memo), ramos]);
            }
        }
        memo.set(k, res);
        return res;
    }

    // ------------------------------------------------------------ geração da lista de instruções
    const PREF = { NA: ['LD', 'AND', 'OR'], NF: ['LDI', 'ANI', 'ORI'], P: ['LDP', 'ANDP', 'ORP'], F: ['LDF', 'ANDF', 'ORF'] };

    /** Passos de programa (memória) de uma instrução, como no manual da família FX3U. */
    function passos(ins) {
        const op = ins.op, a = ins.a;
        if (['ANB', 'ORB', 'MPS', 'MRD', 'MPP', 'END'].includes(op)) return 1;
        if (/^(LD|AND|OR)(P|F)$/.test(op)) return 2;
        if (op === 'PLS' || op === 'PLF') return 2;
        if (op === 'OUT' && (tipoDe(a) === 'T' || tipoDe(a) === 'C')) return 3;
        if (op === 'RST' && (tipoDe(a) === 'T' || tipoDe(a) === 'C')) return 2;
        const grande = (tipoDe(a) === 'M' && numDe(a) >= 1536 && !(numDe(a) >= 8000 && /^(LD|AND|OR)I?$|^ANI$/.test(op))) || // contato com M8000+ = 1 passo (cap. 13)
            (tipoDe(a) === 'S' && (op === 'SET' || op === 'RST'));
        return grande ? 2 : 1;
    }

    function gerarDegrau(deg, di) {
        const erros = [], avisos = [], lista = [];
        const add = (op, a, k, extra) => lista.push(Object.assign({ op, a: a || '', k: k ?? null, degrau: di }, extra || {}));
        const R = deg.linhas.length;
        for (let r = 0; r < R; r++) for (let c = 0; c < NC; c++) {
            const cel = deg.linhas[r][c];
            const e = validarCelula(cel);
            if (e) erros.push({ degrau: di, linha: r, coluna: c, msg: e });
        }
        if (erros.length) return { lista, erros, avisos };
        const G = grafo(deg);
        const memo = new Map();
        const saidas = [];
        for (let r = 0; r < R; r++) {
            const cel = deg.linhas[r][NC - 1];
            if (!cel) continue;
            const g = G.grupo(NC - 1, r);
            if (!G.alcanca.has(g)) { erros.push({ degrau: di, linha: r, coluna: NC - 1, msg: 'esta saída não está ligada ao barramento (falta contato ou fio no caminho)' }); continue; }
            const ex = expressao(G, G.trilho, g, memo);
            saidas.push({ cel, r, cadeia: ex.k === 'A' ? ex.l : ex.k === 'T' ? [] : [ex] });
        }
        // contatos que não levam a nenhuma saída
        const usados = new Set();
        saidas.forEach((s) => { const marca = (x) => { if (x.k === 'C') usados.add(`${x.r},${x.c}`); else if (x.l) x.l.forEach(marca); }; s.cadeia.forEach(marca); });
        for (let r = 0; r < R; r++) for (let c = 0; c < NC - 1; c++) {
            const cel = deg.linhas[r][c];
            if (cel && cel.t !== 'H' && !usados.has(`${r},${c}`)) avisos.push({ degrau: di, linha: r, coluna: c, msg: `${cel.op}: contato sem efeito (não chega a nenhuma saída)` });
        }
        if (erros.length || !saidas.length) {
            if (!erros.length && deg.linhas.some((l) => l.some(Boolean))) avisos.push({ degrau: di, linha: 0, coluna: NC - 1, msg: 'degrau sem saída: nada é gerado para ele' });
            return { lista, erros, avisos };
        }

        // árvore de prefixos comuns: saídas que compartilham o começo viram MPS/MRD/MPP
        const raiz = { saidas: [], filhos: new Map() };
        saidas.forEach((s) => {
            let no = raiz;
            s.cadeia.forEach((item) => {
                const ch = chave(item);
                if (!no.filhos.has(ch)) no.filhos.set(ch, { item, no: { saidas: [], filhos: new Map() } });
                no = no.filhos.get(ch).no;
            });
            no.saidas.push(s);
        });

        const contato = (x, pos) => add(PREF[x.cel.t][pos], x.cel.op, null, { r: x.r, c: x.c });
        function bloco(x) { // começa um bloco novo (LD...)
            if (x.k === 'C') return contato(x, 0);
            if (x.k === 'A') { bloco(x.l[0]); x.l.slice(1).forEach(emSerie); return; }
            bloco(x.l[0]);
            x.l.slice(1).forEach((y) => { if (y.k === 'C') contato(y, 2); else { bloco(y); add('ORB'); } });
        }
        function emSerie(x) { if (x.k === 'C') contato(x, 1); else { bloco(x); add('ANB'); } }
        function saida(s) {
            const c = s.cel, ex = { r: s.r, c: NC - 1 };
            if (c.t === 'TMR' || c.t === 'CNT') add('OUT', c.op, c.k, ex);
            else add(c.t, c.op, null, ex);
        }
        const menorLinha = (n) => Math.min(...n.saidas.map((s) => s.r), ...[...n.filhos.values()].map((f) => menorLinha(f.no)));
        function no(n) {
            // ramos na ordem do desenho (de cima para baixo); as saídas ligadas direto neste ponto formam um ramo só
            const ramos = [...n.filhos.values()].map((f) => ({ linha: menorLinha(f.no), f }));
            if (n.saidas.length) ramos.push({ linha: Math.min(...n.saidas.map((s) => s.r)), saidas: n.saidas });
            ramos.sort((a, b) => a.linha - b.linha);
            ramos.forEach((ramo, i) => {
                if (ramos.length > 1) add(i === 0 ? 'MPS' : i === ramos.length - 1 ? 'MPP' : 'MRD');
                if (ramo.saidas) ramo.saidas.forEach(saida);
                else { emSerie(ramo.f.item); no(ramo.f.no); }
            });
        }
        if (raiz.saidas.length) { add('LD', 'M8000'); raiz.saidas.forEach(saida); }
        [...raiz.filhos.values()].forEach((ramo) => { bloco(ramo.item); no(ramo.no); });
        // profundidade da pilha MPS (máx. 11 na família)
        let p = 0, max = 0;
        lista.forEach((i) => { if (i.op === 'MPS') max = Math.max(max, ++p); if (i.op === 'MPP') p--; });
        if (max > 11) erros.push({ degrau: di, linha: 0, coluna: 0, msg: 'ramos demais em cascata (pilha MPS passa de 11 níveis); divida o degrau' });
        return { lista, erros, avisos };
    }

    /** Traduz o projeto inteiro. Devolve { lista, erros, avisos, passos }. Não altera nada além de normalizar operandos. */
    function compilar(projeto) {
        const res = { lista: [], erros: [], avisos: [], passos: 0 };
        projeto.degraus.forEach((d, i) => {
            const g = gerarDegrau(d, i);
            res.lista.push(...g.lista); res.erros.push(...g.erros); res.avisos.push(...g.avisos);
        });
        res.lista.push({ op: 'END', a: '', k: null, degrau: projeto.degraus.length });
        res.lista.forEach((ins, i) => { ins.passo = res.passos; ins.n = i; res.passos += passos(ins); });
        return res;
    }

    /** Lista de instruções em texto, uma por linha, com o número do passo (como se digita no software do fabricante). */
    function textoIL(res, projeto) {
        const lin = [];
        let ultimo = -1;
        res.lista.forEach((i) => {
            if (projeto && i.degrau !== ultimo && projeto.degraus[i.degrau] && projeto.degraus[i.degrau].comentario) lin.push(`; ${projeto.degraus[i.degrau].comentario}`);
            ultimo = i.degrau;
            lin.push(`${String(i.passo).padStart(5)}  ${i.op.padEnd(5)}${i.a ? ' ' + i.a : ''}${i.k != null ? ' K' + i.k : ''}`);
        });
        return lin.join('\n');
    }

    /** Energia em cada célula, para mostrar o fluxo na simulação. ler(op) → valor do dispositivo. */
    function fluxo(deg, ler, pulso) {
        const G = grafo(deg);
        const energ = new Set([G.trilho]);
        const cel = {};
        for (let b = 0; b < NC - 1; b++) {
            G.arestas.filter((a) => a.c === b).forEach((a) => {
                const ent = energ.has(a.de);
                let passa;
                if (a.cel.t === 'H') passa = true;
                else if (a.cel.t === 'NA') passa = !!ler(a.cel.op);
                else if (a.cel.t === 'NF') passa = !ler(a.cel.op);
                else passa = !!(pulso && pulso(a.r, a.c));
                cel[`${a.r},${a.c}`] = { ent, passa };
                if (ent && passa) energ.add(a.para);
            });
        }
        for (let r = 0; r < G.R; r++) if (deg.linhas[r][NC - 1]) cel[`${r},${NC - 1}`] = { ent: energ.has(G.grupo(NC - 1, r)), passa: true };
        return cel;
    }

    /** Dispositivos usados no projeto, em ordem (para a tabela de rótulos e o painel de simulação). */
    function dispositivos(projeto) {
        const s = new Set();
        projeto.degraus.forEach((d) => d.linhas.forEach((l) => l.forEach((c) => { if (c && c.op) { const op = normalizar(c.op); if (op) s.add(op); } })));
        const ord = 'XYMSTC';
        return [...s].sort((a, b) => ord.indexOf(a[0]) - ord.indexOf(b[0]) || numDe(a) - numDe(b));
    }

    return { NC, MAX_LINHAS, APP, VERSAO, CONTATOS, SAIDAS, NOMES, normalizar, tipoDe, numDe, baseTempo, validarCelula,
        degrauVazio, novoProjeto, normalizarProjeto, grafo, compilar, textoIL, fluxo, dispositivos, passos };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = Ladder;
