/**
 * © 2026 Editor Ladder — Marlon Soares Sigales e Ádamo de Sousa Araújo. Todos os direitos reservados; copiar, reproduzir ou alterar exige autorização dos autores (ver LICENSE).
 *
 * Fase 3: grava o programa no CLP da família FX3U pela porta de programação, direto do navegador (Web Serial,
 * Chrome ou Edge no computador). Repete a sequência das capturas 05–20 (docs/protocolo_fx3u.md):
 *   ENQ → confere D8001 (24xxx), capacidade 0010h e STOP → E7 7660 → F7 apaga → E1 1805C (programa) → E8 7660 → B
 *   → lê de volta e confere.
 * Grava só o PROGRAMA (os parâmetros já gravados no CLP ficam como estão). Até 127 passos nesta versão.
 * A parte do protocolo é pura (testada no Node com um CLP simulado); o acesso à porta fica em Gravador.webSerial().
 */

'use strict';

const Gravador = (() => {
    const STX = 0x02, ETX = 0x03, ENQ = 0x05, ACK = 0x06, NAK = 0x15;
    const INICIO = 0x1805C, FIM_16K = 0x1FD5C, MAX_PASSOS = 127;
    const enc = (s) => Array.from(s, (c) => c.charCodeAt(0));
    const h2 = (n) => (n & 0xFF).toString(16).toUpperCase().padStart(2, '0');
    const h5 = (n) => n.toString(16).toUpperCase().padStart(5, '0');

    /** STX + corpo + ETX + soma (2 hex) — soma dos bytes depois do STX até o ETX, inclusive. */
    function quadro(corpo) {
        const c = enc(corpo).concat(ETX);
        const s = c.reduce((a, b) => a + b, 0);
        return [STX].concat(c, enc(h2(s)));
    }

    /** Palavras → texto hex (byte baixo primeiro), completando com NOP (FFFFh) até 'total' palavras. */
    function hexPalavras(palavras, total) {
        const p = palavras.slice();
        while (p.length < total) p.push(0xFFFF);
        return p.map((w) => h2(w) + h2(w >> 8)).join('');
    }

    /** Quadros da gravação do programa (depois das conferências). */
    function sequencia(palavras) {
        if (palavras.length > MAX_PASSOS) throw new Error(`nesta versão o programa pode ter até ${MAX_PASSOS} passos (este tem ${palavras.length})`);
        return [
            { texto: 'Liga o modo de gravação', q: quadro('E77660') },
            { texto: 'Apaga o programa antigo (16 000 passos)', q: quadro(`F7${h5(INICIO)}${h5(FIM_16K)}0FF`) },
            { texto: 'Grava o programa novo', q: quadro(`E1${h5(INICIO)}FE` + hexPalavras(palavras, MAX_PASSOS)) },
            { texto: 'Desliga o modo de gravação', q: quadro('E87660') },
            { texto: 'Fecha a gravação', q: quadro('B') }
        ];
    }

    /** 'B15E' (byte baixo primeiro) → 5EB1h. */
    const palavra = (t) => parseInt(t.slice(2, 4) + t.slice(0, 2), 16);

    /**
     * Conversa com o CLP por um "transporte" { escrever(bytes): Promise, lerByte(ms): Promise<número|null> }.
     * Assim o mesmo código roda com a porta real (Web Serial) e com o CLP simulado dos testes.
     */
    function sessao(t, log) {
        const diga = log || (() => {});
        async function ack() {
            const b = await t.lerByte(1500);
            if (b === null) throw new Error('o CLP não respondeu (tempo esgotado). Confira o cabo, a porta e a velocidade.');
            if (b === NAK) throw new Error('o CLP recusou o pedido (NAK).');
            if (b !== ACK) throw new Error(`resposta inesperada do CLP (${h2(b)}h).`);
        }
        async function dados() {
            let b = await t.lerByte(1500);
            if (b === null) throw new Error('o CLP não respondeu (tempo esgotado). Confira o cabo, a porta e a velocidade.');
            if (b === NAK) throw new Error('o CLP recusou o pedido (NAK).');
            if (b !== STX) throw new Error(`resposta inesperada do CLP (${h2(b)}h).`);
            const corpo = [];
            for (;;) {
                b = await t.lerByte(1500);
                if (b === null) throw new Error('resposta do CLP cortada.');
                corpo.push(b & 0x7F);
                if ((b & 0x7F) === ETX) break;
            }
            const s1 = await t.lerByte(500), s2 = await t.lerByte(500);
            const soma = String.fromCharCode(s1 & 0x7F, s2 & 0x7F);
            if (h2(corpo.reduce((a, x) => a + x, 0)) !== soma) throw new Error('a soma da resposta do CLP não confere.');
            return String.fromCharCode(...corpo.slice(0, -1));
        }
        const pedir = async (corpo) => { await t.escrever(quadro(corpo)); return dados(); };

        return {
            /** Conecta e lê o estado. Não grava nada. */
            async conferir() {
                diga('Conectando (ENQ)…');
                await t.escrever([ENQ]);
                await ack();
                const d8001 = palavra(await pedir('00E0202'));
                const cap = palavra(await pedir('E01800002'));
                const run = (await pedir('F50100060')).trim();
                const info = { d8001, familiaFX3U: Math.floor(d8001 / 1000) === 24, versao: (d8001 % 1000) / 100, capacidade: cap, emStop: run === '0', run };
                diga(`CLP: D8001 = ${d8001} (${info.familiaFX3U ? 'família FX3U, versão ' + info.versao.toFixed(2) : 'não é FX3U'}); capacidade ${cap.toString(16).toUpperCase().padStart(4, '0')}h; ${info.emStop ? 'em STOP' : 'em RUN'}.`);
                return info;
            },
            /** Grava e confere. Só chamar depois de conferir() e da confirmação da pessoa. */
            async gravar(palavras) {
                const info = await this.conferir();
                if (!info.familiaFX3U) throw new Error('o CLP não se identificou como família FX3U. Nada foi gravado.');
                if (info.capacidade !== 0x0010) throw new Error('a capacidade gravada nos parâmetros do CLP não é 16 mil passos (0010h). Grave os parâmetros uma vez pelo software do fabricante. Nada foi gravado.');
                if (!info.emStop) throw new Error('o CLP está em RUN. Coloque em STOP e tente de novo. Nada foi gravado.');
                for (const passo of sequencia(palavras)) {
                    diga(passo.texto + '…');
                    await t.escrever(passo.q);
                    await ack();
                }
                diga('Conferindo (lendo de volta)…');
                const n = Math.min(palavras.length, 20);
                const lido = await pedir(`E0${h5(INICIO)}${h2(2 * n)}`);
                if (lido.toUpperCase() !== hexPalavras(palavras.slice(0, n), 0)) throw new Error('a leitura de volta não confere com o que foi gravado.');
                diga('✔ Gravado e conferido. Coloque o CLP em RUN.');
                return true;
            }
        };
    }

    /** Transporte com a porta serial do navegador (Web Serial). */
    function webSerial(porta) {
        let leitor = null, buffer = [];
        return {
            async abrir(baud) {
                await porta.open({ baudRate: baud, dataBits: 7, parity: 'even', stopBits: 1 });
                leitor = porta.readable.getReader();
                (async () => {
                    try {
                        for (;;) { const { value, done } = await leitor.read(); if (done) break; buffer.push(...value); }
                    } catch (_) { /* porta fechada */ }
                })();
            },
            async escrever(bytes) {
                buffer = [];
                const w = porta.writable.getWriter();
                try { await w.write(new Uint8Array(bytes)); } finally { w.releaseLock(); }
            },
            async lerByte(ms) {
                const fim = Date.now() + ms;
                while (!buffer.length) { if (Date.now() > fim) return null; await new Promise((r) => setTimeout(r, 5)); }
                return buffer.shift();
            },
            async fechar() {
                try { if (leitor) { await leitor.cancel(); leitor.releaseLock(); } } catch (_) { /* já fechado */ }
                try { await porta.close(); } catch (_) { /* já fechada */ }
            }
        };
    }

    const disponivel = () => typeof navigator !== 'undefined' && !!navigator.serial;

    return { quadro, hexPalavras, sequencia, sessao, webSerial, disponivel, MAX_PASSOS };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = Gravador;
