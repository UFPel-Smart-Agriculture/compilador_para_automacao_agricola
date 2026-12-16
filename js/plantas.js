/**
 * © 2026 Editor Ladder — Marlon Soares Sigales e Ádamo de Sousa Araújo. Todos os direitos reservados; copiar, reproduzir ou alterar exige autorização dos autores (ver LICENSE).
 *
 * Plantas virtuais: cenas animadas ligadas às entradas X e saídas Y do simulador.
 * A cada varredura: o programa do aluno liga as saídas → a cena se move (passo) → a cena aciona os sensores X.
 * Cada planta tem: tabela de entradas e saídas, estado inicial, "física" simples (passo), sensores, alarmes e desenho (SVG).
 * Funções puras (sem DOM) para poderem ser testadas no Node.
 */

'use strict';

const Plantas = (() => {
    const escX = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

    // ------------------------------------------------------------ portão elétrico deslizante
    const portao = {
        id: 'portao',
        icone: '🚪',
        nome: 'Portão elétrico',
        descricao: 'Portão deslizante com motor de dois sentidos, dois fins de curso, fotocélula de segurança e sinaleiro. O portão leva 5 s de um lado ao outro.',
        exemplo: 'portao',
        dicaSim: 'Simulando: aperte X000 (abrir) ou X001 (fechar) nos Comandos; o 🚗 põe um carro no portão.',
        io: [
            { op: 'X000', nome: 'Botão abrir', tipo: 'botao' },
            { op: 'X001', nome: 'Botão fechar', tipo: 'botao' },
            { op: 'X002', nome: 'Fim de curso aberto', tipo: 'sensor' },
            { op: 'X003', nome: 'Fim de curso fechado', tipo: 'sensor' },
            { op: 'X004', nome: 'Fotocélula (carro no portão)', tipo: 'sensor' },
            { op: 'Y000', nome: 'Motor abrir', tipo: 'saida' },
            { op: 'Y001', nome: 'Motor fechar', tipo: 'saida' },
            { op: 'Y002', nome: 'Sinaleiro', tipo: 'saida', motor: false }
        ],
        falhas: [
            { id: 'fca', nome: 'Fim de curso aberto (X002) quebrado: nunca fecha o contato' },
            { id: 'fcf', nome: 'Fim de curso fechado (X003) quebrado: nunca fecha o contato' }
        ],
        desafios: [
            'Com o exemplo carregado: abra, feche e, no meio do fechamento, ponha o carro. O portão para?',
            'Ligue a falha do fim de curso aberto e veja o alarme. Como o programa poderia se proteger? (dica: um temporizador de segurança)',
            'Faça o portão voltar a abrir sozinho se a fotocélula atuar durante o fechamento.'
        ],
        VELOCIDADE: 0.2, // fração do curso por segundo (5 s de ponta a ponta)

        novo() { return { pos: 0, carro: false, forcando: 0, alarmes: [], ciclo: { abriu: false }, falhas: {}, ultimoMov: 0 }; },

        /** Sensores (entradas X) que a cena aciona, a partir do estado. */
        sensores(e) {
            return {
                X002: e.pos >= 0.995 && !e.falhas.fca,
                X003: e.pos <= 0.005 && !e.falhas.fcf,
                X004: !!e.carro
            };
        },

        /** O carro só entra com o portão bem aberto; sai a qualquer momento. */
        podeCarro(e) { return e.carro || e.pos >= 0.6; },

        /** Botões extras da cena (não são entradas do CLP). */
        extras(e) { return [{ id: 'carro', icone: '🚗', rotulo: e.carro ? 'Tirar o carro' : 'Pôr carro no portão', on: !!e.carro, titulo: 'Põe ou tira um carro no vão do portão (aciona a fotocélula)' }]; },
        /** Alterna um extra; devolve um aviso se não der. */
        alternar(e, id) {
            if (id !== 'carro') return null;
            if (!this.podeCarro(e)) return 'O portão está quase fechado: o carro não passa.';
            e.carro = !e.carro; return null;
        },

        /**
         * Um passo da física. y(op) diz se a saída está ligada. dt em ms. Devolve eventos (para missões).
         * Alarmes ficam guardados até reiniciar a planta.
         */
        passo(e, y, dt) {
            const s = dt / 1000, abre = y('Y000'), fecha = y('Y001');
            const alarme = (id, texto) => { if (!e.alarmes.some((a) => a.id === id)) e.alarmes.push({ id, texto }); };
            const ev = {};
            e.ultimoMov = 0;
            if (abre && fecha) { alarme('ambos', '⚡ Motor com ABRIR e FECHAR ligados juntos (curto no motor). Falta intertravamento.'); return ev; }
            if (abre) {
                if (e.pos >= 1) { e.forcando += s; } else { e.pos = Math.min(1, e.pos + this.VELOCIDADE * s); e.forcando = 0; e.ultimoMov = 1; }
            } else if (fecha) {
                const limite = e.carro ? 0.5 : 0;
                if (e.pos <= limite) {
                    if (e.carro) alarme('colisao', '💥 O portão bateu no carro! A fotocélula (X004) deveria impedir o fechamento.');
                    else e.forcando += s;
                } else { e.pos = Math.max(limite, e.pos - this.VELOCIDADE * s); e.forcando = 0; e.ultimoMov = -1; }
            } else e.forcando = 0;
            if (e.forcando > 1) alarme('batente', '🔥 Motor forçando no batente há mais de 1 s: o fim de curso não desligou o motor.');
            if (e.pos >= 0.98) e.ciclo.abriu = true;
            if (e.ciclo.abriu && e.pos <= 0.02) { ev.cicloCompleto = !e.alarmes.length; e.ciclo.abriu = false; }
            return ev;
        },

        /** Desenho da cena (SVG). on(op) diz se a entrada/saída está ligada. */
        desenhar(e, on) {
            const W = 640, H = 300, xo = 150, larg = 380;                // vão do portão: de xo a xo+larg
            const esq = xo + e.pos * larg;                               // borda esquerda da folha: desliza para a direita ao abrir (pos 1 = aberto)
            const motorOn = on('Y000') || on('Y001');
            const lamp = on('Y002');
            const seta = on('Y000') ? '▶' : on('Y001') ? '◀' : '';
            const fc = (x, ativo, rot) => `<g><rect x="${x - 9}" y="236" width="18" height="16" rx="3" fill="${ativo ? '#a8e156' : '#d4dbd9'}" stroke="#2c3a3a"/><text x="${x}" y="270" text-anchor="middle" class="pl-rot">${rot}</text></g>`;
            const grade = [];
            for (let i = 0; i <= 10; i++) grade.push(`<line x1="${esq + 18 + i * 34.5}" y1="96" x2="${esq + 18 + i * 34.5}" y2="228" stroke="#085357" stroke-width="4"/>`);
            const carro = e.carro ? `<g transform="translate(${xo + 60},174)">
                <rect x="0" y="22" width="150" height="40" rx="10" fill="#409580"/><rect x="28" y="0" width="90" height="30" rx="8" fill="#5fae99"/>
                <rect x="38" y="6" width="32" height="18" rx="3" fill="#e9f6f2"/><rect x="76" y="6" width="32" height="18" rx="3" fill="#e9f6f2"/>
                <circle cx="32" cy="64" r="13" fill="#2c3a3a"/><circle cx="118" cy="64" r="13" fill="#2c3a3a"/></g>` : '';
            const feixe = `<line x1="${xo + 6}" y1="200" x2="${xo + larg - 6}" y2="200" stroke="${on('X004') ? '#b3261e' : '#e7b9b5'}" stroke-width="${on('X004') ? 3 : 1.5}" stroke-dasharray="6 5"/>`;
            return `<svg class="planta-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Portão elétrico: ${Math.round(e.pos * 100)}% aberto">
              <defs><clipPath id="vao"><rect x="${xo}" y="80" width="${W - xo}" height="160"/></clipPath></defs>
              <rect x="0" y="252" width="${W}" height="48" fill="#e3ebe9"/>
              <rect x="${xo + larg}" y="226" width="${W - xo - larg}" height="10" fill="#b6c2bf"/>
              ${carro}
              ${feixe}
              <g clip-path="url(#vao)">
                <rect x="${esq + 2}" y="90" width="${larg - 4}" height="146" fill="rgba(8,83,87,.08)" stroke="#085357" stroke-width="4" rx="3"/>
                ${grade.join('')}
              </g>
              <rect x="${xo - 26}" y="60" width="26" height="192" fill="#2c3a3a"/>
              <rect x="${xo + larg}" y="60" width="18" height="192" fill="#2c3a3a"/>
              <circle cx="${xo - 13}" cy="48" r="13" fill="${lamp ? '#ffb300' : '#d4dbd9'}" stroke="#2c3a3a"${lamp ? ' class="pl-pisca"' : ''}/>
              <text x="${xo - 13}" y="22" text-anchor="middle" class="pl-rot">Y002</text>
              <g transform="translate(20,170)">
                <rect width="96" height="60" rx="6" fill="${motorOn ? '#d9f6c0' : '#fff'}" stroke="${motorOn ? '#1f9d55' : '#2c3a3a'}" stroke-width="${motorOn ? 3 : 1.5}"/>
                <text x="48" y="24" text-anchor="middle" class="pl-tit">MOTOR</text>
                <text x="48" y="46" text-anchor="middle" class="pl-seta">${seta}</text>
              </g>
              <text x="68" y="160" text-anchor="middle" class="pl-rot">Y000 abre · Y001 fecha</text>
              ${fc(xo + 14, on('X003'), 'X003 fechado')}
              ${fc(xo + larg - 14, on('X002'), 'X002 aberto')}
              <circle cx="${xo + 6}" cy="200" r="5" fill="#b3261e"/><circle cx="${xo + larg - 6}" cy="200" r="5" fill="#b3261e"/>
              <text x="${xo + larg / 2}" y="292" text-anchor="middle" class="pl-rot">X004 fotocélula · ${Math.round(e.pos * 100)}% aberto</text>
            </svg>`;
        }
    };

    // ------------------------------------------------------------ caixa d'água com bomba e boias de nível alto e baixo
    const caixa = {
        id: 'caixa',
        icone: '💧',
        nome: "Caixa d'água",
        descricao: "Bomba que enche a caixa d'água a partir do poço, com boia de nível alto e boia de nível baixo; a casa gasta água pela torneira. A bomba enche de 20 % a 90 % em uns 10 s.",
        exemplo: 'caixa',
        dicaSim: 'Simulando: abra ou feche a torneira e veja a bomba ligar no nível baixo e desligar no alto.',
        io: [
            { op: 'X000', nome: 'Chave liga o sistema', tipo: 'chave' },
            { op: 'X001', nome: 'Boia de nível ALTO (água em cima dela)', tipo: 'sensor' },
            { op: 'X002', nome: 'Boia de nível BAIXO (água em cima dela)', tipo: 'sensor' },
            { op: 'Y000', nome: 'Bomba', tipo: 'saida' },
            { op: 'Y001', nome: 'Lâmpada de nível baixo', tipo: 'saida' }
        ],
        falhas: [
            { id: 'alta', nome: 'Boia ALTA (X001) travada embaixo: nunca avisa que encheu' },
            { id: 'baixa', nome: 'Boia BAIXA (X002) travada em cima: sempre diz que tem água' }
        ],
        desafios: [
            'Com o exemplo: deixe a caixa esvaziar pela torneira. A bomba liga sozinha no nível baixo e desliga no alto?',
            'Troque o programa por um só degrau "NF X001 → Y000" e veja o alarme de liga-desliga. Por que o selo resolve?',
            'Ligue a falha da boia alta: como proteger contra transbordo? (dica: um temporizador que desliga a bomba se ela ficar ligada tempo demais)'
        ],
        ALTO: 0.9, BAIXO: 0.2,
        ENCHE: 0.12,   // fração da caixa por segundo com a bomba ligada
        GASTA: 0.05,   // fração por segundo com a torneira aberta

        novo() { return { nivel: 0.55, torneira: true, chave: true, alarmes: [], falhas: {}, bomba: false, ligouEm: null, partidas: [], t: 0 }; },

        sensores(e) {
            return {
                X000: !!e.chave,
                X001: e.nivel >= this.ALTO && !e.falhas.alta,
                X002: e.nivel >= this.BAIXO || !!e.falhas.baixa
            };
        },

        extras(e) {
            return [
                { id: 'chave', icone: e.chave ? '🟢' : '⚪', rotulo: e.chave ? 'X000 chave: ligada' : 'X000 chave: desligada', on: !!e.chave, titulo: 'Chave liga/desliga do sistema (entrada X000)' },
                { id: 'torneira', icone: '🚰', rotulo: e.torneira ? 'Fechar a torneira' : 'Abrir a torneira', on: !!e.torneira, titulo: 'A casa gastando água (a caixa esvazia)' }
            ];
        },
        alternar(e, id) {
            if (id === 'chave') e.chave = !e.chave;
            if (id === 'torneira') e.torneira = !e.torneira;
            return null;
        },

        passo(e, y, dt) {
            const s = dt / 1000, bomba = y('Y000');
            const alarme = (id, texto) => { if (!e.alarmes.some((a) => a.id === id)) e.alarmes.push({ id, texto }); };
            const ev = {};
            e.t += s;
            if (bomba && !e.bomba) {                         // bomba partiu
                e.ligouEm = e.nivel;
                e.partidas = e.partidas.filter((t) => e.t - t < 15).concat(e.t);
                if (e.partidas.length >= 4) alarme('partidas', '⚙ A bomba está ligando e desligando sem parar (4 partidas em 15 s). Falta o selo: ligar no nível baixo e só desligar no alto.');
            }
            if (!bomba && e.bomba) {                         // bomba parou
                if (e.ligouEm !== null && e.ligouEm <= this.BAIXO + 0.05 && e.nivel >= this.ALTO - 0.02) ev.cicloCompleto = !e.alarmes.length;
                e.ligouEm = null;
            }
            e.bomba = bomba;
            let n = e.nivel + (bomba ? this.ENCHE * s : 0) - (e.torneira ? this.GASTA * s : 0);
            if (n >= 1) { n = 1; if (bomba) alarme('transbordo', '💦 A caixa transbordou! A bomba continuou ligada com a caixa cheia.'); }
            if (n <= 0) { n = 0; if (e.torneira) alarme('seca', '🚱 A caixa secou: a casa ficou sem água. A bomba deveria ter ligado no nível baixo.'); }
            e.nivel = n;
            return ev;
        },

        desenhar(e, on) {
            const W = 640, H = 300;
            const cx = 320, cy = 40, cw = 200, ch = 200;          // caixa
            const agua = e.nivel * ch;
            const yNivel = (f) => cy + ch - f * ch;
            const bomba = on('Y000'), lamp = on('Y001');
            const boia = (f, ativo, rot) => `<g><line x1="${cx + cw}" y1="${yNivel(f)}" x2="${cx + cw + 22}" y2="${yNivel(f)}" stroke="#2c3a3a" stroke-width="2"/>
                <circle cx="${cx + cw - 12}" cy="${yNivel(f)}" r="9" fill="${ativo ? '#a8e156' : '#d4dbd9'}" stroke="#2c3a3a"/>
                <text x="${cx + cw + 26}" y="${yNivel(f) + 4}" class="pl-rot">${rot}</text></g>`;
            const cano = `M120 250 L120 20 L${cx + 40} 20 L${cx + 40} ${cy + 6}`;
            const gotas = e.torneira ? `<g class="pl-gotas"><line x1="${cx + 30}" y1="${cy + ch + 34}" x2="${cx + 30}" y2="${H - 10}" stroke="#4aa3df" stroke-width="5" stroke-dasharray="6 8"/></g>` : '';
            return `<svg class="planta-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Caixa d'água: ${Math.round(e.nivel * 100)}% cheia">
              <rect x="0" y="262" width="${W}" height="38" fill="#e3ebe9"/>
              <rect x="20" y="236" width="130" height="50" rx="4" fill="#cfe8f7" stroke="#2c3a3a"/>
              <text x="85" y="282" text-anchor="middle" class="pl-rot">poço</text>
              <path d="${cano}" fill="none" stroke="#9aa9a6" stroke-width="10"/>
              ${bomba ? `<path d="${cano}" fill="none" stroke="#4aa3df" stroke-width="5" stroke-dasharray="10 10" class="pl-fluxo"/>` : ''}
              <g transform="translate(140,150)">
                <rect width="96" height="60" rx="6" fill="${bomba ? '#d9f6c0' : '#fff'}" stroke="${bomba ? '#1f9d55' : '#2c3a3a'}" stroke-width="${bomba ? 3 : 1.5}"/>
                <text x="48" y="26" text-anchor="middle" class="pl-tit">BOMBA</text>
                <text x="48" y="46" text-anchor="middle" class="pl-rot">Y000 ${bomba ? 'ligada' : 'desligada'}</text>
              </g>
              <rect x="${cx}" y="${cy + ch - agua}" width="${cw}" height="${agua}" fill="#7cc4ef"/>
              <rect x="${cx}" y="${cy}" width="${cw}" height="${ch}" fill="none" stroke="#2c3a3a" stroke-width="4" rx="3"/>
              <text x="${cx + cw / 2}" y="${cy + ch - agua / 2 + 6}" text-anchor="middle" class="pl-tit">${Math.round(e.nivel * 100)} %</text>
              ${boia(this.ALTO, on('X001'), 'X001 alto')}
              ${boia(this.BAIXO, on('X002'), 'X002 baixo')}
              <path d="M${cx + 30} ${cy + ch} L${cx + 30} ${cy + ch + 24}" stroke="#9aa9a6" stroke-width="8"/>
              <rect x="${cx + 18}" y="${cy + ch + 20}" width="24" height="12" rx="3" fill="${e.torneira ? '#4aa3df' : '#9aa9a6'}"/>
              ${gotas}
              <text x="${cx + 52}" y="${cy + ch + 32}" class="pl-rot">torneira ${e.torneira ? 'aberta' : 'fechada'}</text>
              <circle cx="272" cy="120" r="13" fill="${lamp ? '#ffb300' : '#d4dbd9'}" stroke="#2c3a3a"${lamp ? ' class="pl-pisca"' : ''}/>
              <text x="272" y="98" text-anchor="middle" class="pl-rot">Y001</text>
              <text x="272" y="150" text-anchor="middle" class="pl-rot">nível baixo</text>
            </svg>`;
        }
    };

    const LISTA = [portao, caixa];
    const porId = (id) => LISTA.find((p) => p.id === id) || null;

    return { LISTA, porId, escX };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = Plantas;
