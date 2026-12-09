/**
 * © 2026 Editor Ladder — Marlon Soares Sigales e Ádamo de Sousa Araújo. Todos os direitos reservados; copiar, reproduzir ou alterar exige autorização dos autores (ver LICENSE).
 *
 * Fase 2: traduz a lista de instruções (js/ladder.js) para o código que o CLP da família FX3U guarda na memória
 * de programa (uma palavra de 16 bits por passo). A tabela vem só das capturas do cabo do nosso próprio CLP
 * (docs/protocolo_fx3u.md, capturas 05 a 20). O que ainda não foi visto numa captura NÃO é adivinhado:
 * a instrução volta com erro "ainda sem código confirmado".
 *
 * Funções puras: rodam no navegador e no Node (tests/testes.js).
 */

'use strict';

const CodigoFX = (() => {
    const L = (typeof Ladder !== 'undefined') ? Ladder : require('./ladder.js'); // eslint-disable-line no-undef

    // 1º dígito hex da palavra, para instruções de 1 palavra com dispositivo
    const BASICAS = { LD: 0x2, LDI: 0x3, AND: 0x4, ANI: 0x5, OR: 0x6, ORI: 0x7, OUT: 0xC, SET: 0xD, RST: 0xE };
    const SEM_DISPOSITIVO = { ANB: 0xFFF8, ORB: 0xFFF9, MPS: 0xFFFA, MRD: 0xFFFB, MPP: 0xFFFC, END: 0x000F };
    // instruções de 2 palavras: código + (8, tipo, número)
    const DUAS = { LDP: 0x01CA, LDF: 0x01CB, PLS: 0x0008, PLF: 0x0009 };
    const NOP = 0xFFFF;

    /** Tipo (4 bits) e número (8 bits) de um dispositivo, ou uma mensagem de erro. Só faixas confirmadas. */
    function dispositivo(op) {
        const t = L.tipoDe(op), n = L.numDe(op);
        if (t === 'X' && n <= 0xFF) return { tipo: 0x4, num: n };
        if (t === 'Y' && n <= 0xFF) return { tipo: 0x5, num: n };
        if (t === 'T' && n <= 0xFF) return { tipo: 0x6, num: n };
        if (t === 'C' && n <= 199) return { tipo: 0xE, num: n };
        if (t === 'M' && n <= 1023) return { tipo: 0x8 + (n >> 8), num: n & 0xFF };
        if (t === 'M' && n >= 8000 && n <= 8255) return { tipo: 0xF, num: n - 8000, especial: true }; // cap. 13
        return { erro: `${op}: código do dispositivo ainda não confirmado (falta captura)` };
    }

    /** Palavras de uma instrução da lista, ou { erro }. */
    function instrucao(ins) {
        const op = ins.op;
        if (op in SEM_DISPOSITIVO) return { palavras: [SEM_DISPOSITIVO[op]] };
        const d = dispositivo(ins.a);
        if (d.erro) return { erro: d.erro };
        const t = L.tipoDe(ins.a);
        // relés especiais: só os contatos (LD, LDI, AND, ANI, OR, ORI) foram confirmados (cap. 13)
        if (d.especial && !['LD', 'LDI', 'AND', 'ANI', 'OR', 'ORI'].includes(op)) return { erro: `${op} ${ins.a}: código ainda não confirmado (falta captura)` };
        if (op === 'OUT' && (t === 'T' || t === 'C')) {
            const k = Number(ins.k);
            return { palavras: [(d.tipo << 8) | d.num, 0x8000 | (k & 0xFF), 0x8000 | ((k >> 8) & 0xFF)] };
        }
        if (op in DUAS) return { palavras: [DUAS[op], 0x8000 | (d.tipo << 8) | d.num] };
        if (op in BASICAS) {
            if (op === 'RST' && (t === 'T' || t === 'C')) return { erro: `RST ${ins.a}: código ainda não confirmado (falta captura)` };
            if ((op === 'OUT' || op === 'SET' || op === 'RST') && t !== 'Y' && t !== 'M') return { erro: `${op} ${ins.a}: código ainda não confirmado` };
            return { palavras: [(BASICAS[op] << 12) | (d.tipo << 8) | d.num] };
        }
        return { erro: `${op}: código ainda não confirmado (falta captura)` };
    }

    /**
     * Gera o código do programa inteiro. Devolve { palavras, porInstrucao, erros, completo }.
     * porInstrucao[i] = palavras da instrução i (ou null se não suportada).
     */
    function gerar(res) {
        const out = { palavras: [], porInstrucao: [], erros: [], completo: false };
        res.lista.forEach((ins, i) => {
            const r = instrucao(ins);
            if (r.erro) { out.erros.push({ n: i, degrau: ins.degrau, msg: r.erro }); out.porInstrucao.push(null); return; }
            if (r.palavras.length !== L.passos(ins)) {
                out.erros.push({ n: i, degrau: ins.degrau, msg: `${ins.op} ${ins.a}: tamanho do código (${r.palavras.length}) diferente do nº de passos (${L.passos(ins)})` });
                out.porInstrucao.push(null); return;
            }
            out.porInstrucao.push(r.palavras);
            out.palavras.push(...r.palavras);
        });
        out.completo = !out.erros.length && !res.erros.length;
        return out;
    }

    // ------------------------------------------------------------ instruções aplicadas (FNC) — cap. 14
    // 1ª palavra = 10h + 2·FNC (+1 na versão de 32 bits, prefixo D). Depois, cada operando em 2 palavras
    // (16 bits) ou 4 palavras (32 bits), um byte por palavra com o tipo na frente: K → 80h, D → 86h (endereço em bytes = 2·n).
    const FNC = { CMP: 10, MOV: 12, ADD: 20, SUB: 21, MUL: 22, DIV: 23, INC: 24, DEC: 25,
        'LD=': 224, 'LD>': 225, 'LD<': 226, 'LD<=': 229, 'LD>=': 230,
        SQR: 48, EXP: 124, SIN: 130, COS: 131, TAN: 132, ATAN: 135,
        BCD: 18, BIN: 19, FLT: 49, INT: 129, RD3A: 176, WR3A: 177 }; // só as confirmadas (cap. 14, 15, 17–20)
    const SO_32 = ['SQR', 'EXP', 'SIN', 'COS', 'TAN', 'ATAN']; // capturadas só na versão D (32 bits)

    /**
     * Palavras de um operando, ou { erro }. Formatos confirmados (cap. 14–16):
     *  - K (constante): um byte por palavra com 80h na frente; negativo em complemento de 2.
     *  - Palavra (D, T, C — valor atual): A = 86h·lo(2n), B = 8·área·hi(2n), área D = 6, T = 2, C = 4.
     *  - Bit (M como destino do CMP, KnX/KnY/KnM): A = 84h·lo(n), B = 8·(2·Kn)·tipo, tipo X = 4, Y = 5, M = 8 (sem Kn: 2·Kn = 0).
     */
    function operando(txt, b32) {
        const s = String(txt).trim().toUpperCase();
        let m = /^K(-?\d+)$/.exec(s);
        if (m) {
            const n = Number(m[1]), lim = b32 ? 2147483647 : 32767;
            if (n < -lim - 1 || n > lim) return { erro: `${txt}: fora da faixa de ${b32 ? 32 : 16} bits` };
            if (n < 0 && b32) return { erro: `${txt}: K negativo em 32 bits ainda não confirmado (falta captura)` };
            const v = n < 0 ? (0x10000 + n) : n;
            const bytes = b32 ? [v & 0xFF, (v >> 8) & 0xFF, (v >> 16) & 0xFF, (v >>> 24) & 0xFF] : [v & 0xFF, (v >> 8) & 0xFF];
            return { palavras: bytes.map((b) => 0x8000 | b) };
        }
        m = /^([DTC])(\d+)$/.exec(s);
        if (m) {
            const t = m[1], n = Number(m[2]);
            const max = { D: 7999, T: 255, C: 199 }[t];
            if (n > max) return { erro: `${txt}: fora da faixa confirmada` };
            if (b32 && t !== 'D') return { erro: `${txt} em 32 bits: ainda não confirmado` };
            const a = 2 * n, area = { D: 6, T: 2, C: 4 }[t];
            const p = [0x8600 | (a & 0xFF), 0x8000 | (area << 8) | ((a >> 8) & 0xFF)];
            if (b32) p.push(0x8000, 0x8000); // D em 32 bits (cap. 14)
            return { palavras: p };
        }
        if (b32) return { erro: `${txt} em 32 bits: ainda não confirmado` };
        m = /^(?:K([1-4]))?([XYM])(\d+)$/.exec(s);
        if (m) {
            const kn = m[1] ? Number(m[1]) : 0, t = m[2], numTxt = m[3];
            if (!kn && t !== 'M') return { erro: `${txt}: bit de X/Y como operando ainda não confirmado` };
            if ((t === 'X' || t === 'Y') && Number(numTxt) !== 0) return { erro: `${txt}: só K…X000/K…Y000 confirmados (falta captura)` };
            const n = parseInt(numTxt, 10);
            if (t === 'M' && n > 255) return { erro: `${txt}: M acima de 255 como operando ainda não confirmado` };
            if (kn && kn !== 2 && kn !== 4) return { erro: `${txt}: só K2 e K4 confirmados` };
            const tipo = { X: 4, Y: 5, M: 8 }[t];
            return { palavras: [0x8400 | n, 0x8000 | ((2 * kn) << 8) | tipo] };
        }
        return { erro: `operando ${txt}: formato ainda não confirmado (falta captura)` };
    }

    /** Instrução aplicada, ex.: aplicada('DADD', ['K1000', 'K5000', 'D0']). Devolve { palavras } ou { erro }. */
    function aplicada(nome, ops) {
        let base = String(nome).toUpperCase();
        let b32 = false, pulso = false;
        if (!(base in FNC) && /^D/.test(base)) { b32 = true; base = base.slice(1); }
        if (!(base in FNC) && /P$/.test(base)) { pulso = true; base = base.slice(0, -1); }
        if (!(base in FNC)) return { erro: `${nome}: instrução aplicada ainda não confirmada (falta captura)` };
        if (b32 && (base === 'MOV' || base === 'CMP' || base.startsWith('LD'))) return { erro: `${nome}: versão de 32 bits ainda não confirmada` };
        if (!b32 && SO_32.includes(base)) return { erro: `${nome}: só a versão D${base} (32 bits) foi capturada` };
        if (pulso && b32) return { erro: `${nome}: versão de pulso em 32 bits ainda não confirmada` };
        // pulso (sufixo P) soma 1000h (cap. 15: ADDP = 1038h)
        const p = [0x10 + 2 * FNC[base] + (b32 ? 1 : 0) + (pulso ? 0x1000 : 0)];
        for (const o of ops) {
            const r = operando(o, b32);
            if (r.erro) return r;
            p.push(...r.palavras);
        }
        return { palavras: p };
    }

    const hex4 = (w) => w.toString(16).toUpperCase().padStart(4, '0');

    /** Bytes como vão no cabo (byte baixo primeiro), completando com NOP até 'total' palavras se pedido. */
    function bytes(palavras, total) {
        const p = palavras.slice();
        while (total && p.length < total) p.push(NOP);
        const b = [];
        p.forEach((w) => { b.push(w & 0xFF, (w >> 8) & 0xFF); });
        return b;
    }

    return { gerar, instrucao, dispositivo, aplicada, operando, bytes, hex4, NOP };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = CodigoFX;
