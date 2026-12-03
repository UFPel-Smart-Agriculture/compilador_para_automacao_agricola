/**
 * © 2026 Editor Ladder — Marlon Soares Sigales e Ádamo de Sousa Araújo. Todos os direitos reservados; copiar, reproduzir ou alterar exige autorização dos autores (ver LICENSE).
 *
 * Simulador: executa a lista de instruções gerada por js/ladder.js, varredura a varredura, como o CLP faz.
 * Assim, o que se simula é exatamente o que seria gravado.
 *   X, Y, M, S: bits.  T0–T199: temporizador de 100 ms; T200–T245: 10 ms (não retentivos).
 *   C0–C199: contador crescente de 16 bits (conta na subida e para no valor K).
 *   M8000: sempre ligado em RUN.  M8002: ligado só na 1ª varredura.  M8013: relógio de 1 s.
 * Funções puras sobre o objeto de estado, para testar no Node.
 */

'use strict';

const Simulador = (() => {
    const L = (typeof Ladder !== 'undefined') ? Ladder : require('./ladder.js'); // eslint-disable-line no-undef

    function novo(lista) {
        return { lista: lista || [], bits: {}, t: {}, c: {}, borda: {}, tempo: 0, varreduras: 0, pulsos: {} };
    }

    const timer = (s, op) => (s.t[op] || (s.t[op] = { ms: 0, v: 0, on: false }));
    const contador = (s, op) => (s.c[op] || (s.c[op] = { v: 0, on: false, ant: false }));

    function ler(s, op) {
        const t = L.tipoDe(op);
        if (t === 'T') return !!(s.t[op] && s.t[op].on);
        if (t === 'C') return !!(s.c[op] && s.c[op].on);
        if (op === 'M8000') return true;
        if (op === 'M8002') return s.varreduras === 0;
        if (op === 'M8013') return (s.tempo % 1000) < 500;
        return !!s.bits[op];
    }
    function escrever(s, op, v) {
        if (L.tipoDe(op) === 'X') return;
        if (v) s.bits[op] = true; else delete s.bits[op];
    }
    function zerar(s, op) {
        const t = L.tipoDe(op);
        if (t === 'T') s.t[op] = { ms: 0, v: 0, on: false };
        else if (t === 'C') { const c = contador(s, op); c.v = 0; c.on = false; }
        else escrever(s, op, false);
    }

    /** Liga ou desliga uma entrada X (como um botão ou sensor). */
    function entrada(s, op, v) { if (L.tipoDe(op) === 'X') { if (v) s.bits[op] = true; else delete s.bits[op]; } }

    /** Uma varredura completa. dt = tempo desde a varredura anterior, em ms. */
    function varrer(s, dt) {
        const pilhaBloco = [], pilhaM = [];
        let acc = false;
        s.pulsos = {};
        const pulsosAgendados = s.plsDesligar || [];
        s.plsDesligar = [];
        pulsosAgendados.forEach((op) => escrever(s, op, false)); // PLS/PLF duram uma varredura
        for (let i = 0; i < s.lista.length; i++) {
            const ins = s.lista[i], op = ins.op, a = ins.a;
            let val = null;
            if (/^(LD|AND|OR)(I|P|F)?$/.test(op) || op === 'ANI' || op === 'LDI' || op === 'ORI') {
                const v = ler(s, a);
                if (op.endsWith('P') || op.endsWith('F')) {
                    const ant = !!s.borda[i];
                    s.borda[i] = v;
                    val = op.endsWith('P') ? (v && !ant) : (!v && ant);
                    if (ins.r != null && val) s.pulsos[`${ins.degrau},${ins.r},${ins.c}`] = true;
                } else val = (op === 'LDI' || op === 'ANI' || op === 'ORI') ? !v : v;
                if (op.startsWith('LD')) { pilhaBloco.push(acc); acc = val; }
                else if (op.startsWith('AN')) acc = acc && val;
                else acc = acc || val;
                continue;
            }
            switch (op) {
                case 'ANB': acc = pilhaBloco.pop() && acc; break;
                case 'ORB': acc = pilhaBloco.pop() || acc; break;
                case 'MPS': pilhaM.push(acc); break;
                case 'MRD': acc = pilhaM[pilhaM.length - 1]; break;
                case 'MPP': acc = pilhaM.pop(); break;
                case 'OUT': {
                    const t = L.tipoDe(a);
                    if (t === 'T') {
                        const tm = timer(s, a);
                        if (acc) { tm.ms += dt; tm.v = Math.min(32767, Math.floor(tm.ms / L.baseTempo(a))); tm.on = tm.v >= ins.k; }
                        else { tm.ms = 0; tm.v = 0; tm.on = false; }
                    } else if (t === 'C') {
                        const c = contador(s, a);
                        if (acc && !c.ant && c.v < ins.k) c.v++;
                        c.ant = acc; c.on = c.v >= ins.k;
                    } else escrever(s, a, acc);
                    break;
                }
                case 'SET': if (acc) escrever(s, a, true); break;
                case 'RST': if (acc) zerar(s, a); break;
                case 'PLS': case 'PLF': {
                    const ant = !!s.borda[i]; s.borda[i] = acc;
                    if (op === 'PLS' ? (acc && !ant) : (!acc && ant)) { escrever(s, a, true); s.plsDesligar.push(a); }
                    break;
                }
                case 'END': i = s.lista.length; break;
                default: break;
            }
        }
        s.tempo += dt;
        s.varreduras++;
        return s;
    }

    /** Valor atual para mostrar ao lado do dispositivo (T e C: valor corrente). */
    function valorAtual(s, op) {
        const t = L.tipoDe(op);
        if (t === 'T') return s.t[op] ? s.t[op].v : 0;
        if (t === 'C') return s.c[op] ? s.c[op].v : 0;
        return null;
    }

    return { novo, varrer, ler, entrada, valorAtual };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = Simulador;
