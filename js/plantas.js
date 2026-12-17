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

    // ------------------------------------------------------------ esteira separadora (vista de cima)
    // Peça entra pelo alimentador. No atuador 1, o sensor INDUTIVO só vê metal → empurra para a caixa de metálicas.
    // No atuador 2, o sensor CAPACITIVO vê qualquer peça (as metálicas já saíram) → empurra para a caixa de não metálicas.
    const esteira = {
        id: 'esteira',
        icone: '🏭',
        nome: 'Esteira separadora',
        descricao: 'Esteira que separa peças metálicas e não metálicas: sensor indutivo (só vê metal) no atuador 1 e sensor capacitivo (vê qualquer peça) no atuador 2. A peça leva 5 s de ponta a ponta.',
        exemplo: 'esteira',
        dicaSim: 'Simulando: aperte X000 (liga) para a esteira andar e X001 (para) para parar. As peças entram sozinhas.',
        io: [
            { op: 'X000', nome: 'Botão LIGA', tipo: 'botao' },
            { op: 'X001', nome: 'Botão PARA', tipo: 'botao' },
            { op: 'X002', nome: 'Sensor indutivo no atuador 1 (só metal)', tipo: 'sensor' },
            { op: 'X003', nome: 'Sensor capacitivo no atuador 2 (qualquer peça)', tipo: 'sensor' },
            { op: 'Y000', nome: 'Motor da esteira', tipo: 'saida' },
            { op: 'Y001', nome: 'Atuador 1 (empurra metálicas)', tipo: 'saida' },
            { op: 'Y002', nome: 'Atuador 2 (empurra não metálicas)', tipo: 'saida' }
        ],
        falhas: [
            { id: 'ind', nome: 'Sensor indutivo (X002) queimado: nunca detecta' },
            { id: 'cap', nome: 'Sensor capacitivo (X003) sujo: fica sempre ligado' }
        ],
        desafios: [
            'Com o exemplo: separe 5 peças de cada tipo sem erro (missão).',
            'Ligue a falha do sensor indutivo. Para onde vão as peças metálicas? Por quê?',
            'Conte as peças de cada caixa com contadores (C0 e C1) e pare a esteira quando uma caixa tiver 10 peças.'
        ],
        VEL: 0.2,                 // fração da esteira por segundo
        A1: 0.55, A2: 0.78,       // posição dos atuadores (fração da esteira)
        JANELA: 0.035,            // o sensor vê a peça a até esta distância do atuador
        EMPURRA: 0.05,            // o atuador pega a peça a até esta distância
        ESPACO: 0.24,             // distância entre peças que entram
        META: 5,                  // peças certas de cada tipo para a missão

        novo() {
            return { pecas: [], semente: 7, alimentador: true, ext1: 0, ext2: 0, caixa: { metal: [0, 0], plastico: [0, 0] }, chao: 0,
                alarmes: [], falhas: {}, feito: false, rodando: false };
        },

        _perto(e, pos, tipo) { return e.pecas.some((p) => Math.abs(p.x - pos) <= this.JANELA && (!tipo || p.tipo === tipo)); },

        sensores(e) {
            return {
                X002: !e.falhas.ind && this._perto(e, this.A1, 'metal'),
                X003: !!e.falhas.cap || this._perto(e, this.A2)
            };
        },

        extras(e) {
            return [{ id: 'alimentador', icone: '📦', rotulo: e.alimentador ? 'Parar de pôr peças' : 'Voltar a pôr peças', on: !!e.alimentador, titulo: 'Liga ou desliga o alimentador de peças no começo da esteira' }];
        },
        alternar(e, id) { if (id === 'alimentador') e.alimentador = !e.alimentador; return null; },

        /** Sorteio reprodutível (mesma sequência a cada reinício): ~metade metálicas. */
        _sorteia(e) { e.semente = (e.semente * 1103515245 + 12345) % 2147483648; return (e.semente >> 16) % 2 ? 'metal' : 'plastico'; },

        passo(e, y, dt) {
            const s = dt / 1000, ev = {};
            const alarme = (id, texto) => { if (!e.alarmes.some((a) => a.id === id)) e.alarmes.push({ id, texto }); };
            const anda = y('Y000');
            e.rodando = anda;
            // atuadores: avançam/recuam em 0,2 s
            e.ext1 = Math.max(0, Math.min(1, e.ext1 + (y('Y001') ? 5 : -5) * s));
            e.ext2 = Math.max(0, Math.min(1, e.ext2 + (y('Y002') ? 5 : -5) * s));
            if (anda) {
                e.pecas.forEach((p) => { p.x += this.VEL * s; });
                const ultima = e.pecas.reduce((m, p) => Math.min(m, p.x), 1);
                if (e.alimentador && (!e.pecas.length || ultima >= this.ESPACO)) e.pecas.push({ x: 0, tipo: this._sorteia(e) });
            }
            const empurra = (ext, pos, caixa) => {
                if (ext < 0.8) return;
                e.pecas = e.pecas.filter((p) => {
                    if (Math.abs(p.x - pos) > this.EMPURRA) return true;
                    const certa = p.tipo === caixa;
                    e.caixa[caixa][certa ? 0 : 1]++;
                    if (!certa) alarme('errada', caixa === 'metal' ? '❌ Uma peça NÃO metálica caiu na caixa de metálicas.' : '❌ Uma peça METÁLICA caiu na caixa de não metálicas.');
                    return false;
                });
            };
            empurra(e.ext1, this.A1, 'metal');
            empurra(e.ext2, this.A2, 'plastico');
            const antes = e.pecas.length;
            e.pecas = e.pecas.filter((p) => p.x < 1);
            if (e.pecas.length < antes) { e.chao += antes - e.pecas.length; alarme('chao', '🧺 Peça passou direto e caiu no fim da esteira: nenhum atuador empurrou.'); }
            if (!e.feito && e.caixa.metal[0] >= this.META && e.caixa.plastico[0] >= this.META) { e.feito = true; ev.cicloCompleto = !e.alarmes.length; }
            return ev;
        },

        desenhar(e, on) {
            const W = 640, H = 300, x0 = 40, L = 520, yb = 130, hb = 56;   // esteira de x0 a x0+L, faixa yb..yb+hb
            const px = (f) => x0 + f * L;
            const anda = on('Y000');
            const peca = (p) => p.tipo === 'metal'
                ? `<rect x="${px(p.x) - 13}" y="${yb + 15}" width="26" height="26" rx="3" fill="#8f9ea3" stroke="#4d5b60" stroke-width="2"/><line x1="${px(p.x) - 8}" y1="${yb + 20}" x2="${px(p.x) + 4}" y2="${yb + 20}" stroke="#e8eef0" stroke-width="2"/>`
                : `<circle cx="${px(p.x)}" cy="${yb + 28}" r="13" fill="#f08a3c" stroke="#a24f12" stroke-width="2"/>`;
            const atuador = (f, ext, rot, ligado) => `<g>
                <rect x="${px(f) - 16}" y="24" width="32" height="48" rx="4" fill="${ligado ? '#d9f6c0' : '#fff'}" stroke="${ligado ? '#1f9d55' : '#2c3a3a'}" stroke-width="2"/>
                <rect x="${px(f) - 4}" y="72" width="8" height="${8 + ext * 58}" fill="#6b7a7f"/>
                <rect x="${px(f) - 18}" y="${78 + ext * 58}" width="36" height="8" rx="2" fill="#2c3a3a"/>
                <text x="${px(f)}" y="16" text-anchor="middle" class="pl-rot">${rot}</text></g>`;
            const sensor = (f, ativo, rot) => `<g><circle cx="${px(f) + 30}" cy="${yb - 10}" r="8" fill="${ativo ? '#a8e156' : '#d4dbd9'}" stroke="#2c3a3a"/>
                <text x="${px(f) + 42}" y="${yb - 6}" class="pl-rot">${rot}</text></g>`;
            const caixa = (f, rot, c) => `<g><rect x="${px(f) - 40}" y="226" width="80" height="44" rx="4" fill="#f4f7f6" stroke="#2c3a3a" stroke-width="2"/>
                <text x="${px(f)}" y="244" text-anchor="middle" class="pl-rot">${rot}</text>
                <text x="${px(f)}" y="262" text-anchor="middle" class="pl-tit">${c[0]} ✓${c[1] ? ` · ${c[1]} ✗` : ''}</text></g>`;
            const rolos = [];
            for (let i = 0; i <= 13; i++) rolos.push(`<line x1="${x0 + i * 40}" y1="${yb}" x2="${x0 + i * 40}" y2="${yb + hb}" stroke="#55615f" stroke-width="2"/>`);
            return `<svg class="planta-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Esteira separadora: ${e.caixa.metal[0]} metálicas e ${e.caixa.plastico[0]} não metálicas separadas">
              <rect x="${x0}" y="${yb}" width="${L}" height="${hb}" fill="#3d4947"/>
              <g${anda ? ' class="pl-esteira"' : ''}><line x1="${x0}" y1="${yb + hb / 2}" x2="${x0 + L}" y2="${yb + hb / 2}" stroke="#6f7c7a" stroke-width="${hb - 6}" stroke-dasharray="4 16"/></g>
              ${rolos.join('')}
              <rect x="${x0 - 30}" y="${yb - 6}" width="44" height="${hb + 12}" rx="4" fill="#c9d4d1" stroke="#2c3a3a"/>
              <text x="${x0 - 8}" y="${yb + hb + 26}" text-anchor="middle" class="pl-rot">entrada</text>
              <text x="${x0 + L + 30}" y="${yb + 24}" text-anchor="middle" class="pl-rot">chão</text>
              <text x="${x0 + L + 30}" y="${yb + 42}" text-anchor="middle" class="pl-tit">${e.chao}</text>
              ${e.pecas.map(peca).join('')}
              ${atuador(this.A1, e.ext1, 'Y001 metálicas', on('Y001'))}
              ${atuador(this.A2, e.ext2, 'Y002 não metálicas', on('Y002'))}
              ${sensor(this.A1, on('X002'), 'X002 IND')}
              ${sensor(this.A2, on('X003'), 'X003 CAP')}
              ${caixa(this.A1, 'metálicas', e.caixa.metal)}
              ${caixa(this.A2, 'não metálicas', e.caixa.plastico)}
              <g transform="translate(40,226)">
                <rect width="120" height="44" rx="6" fill="${anda ? '#d9f6c0' : '#fff'}" stroke="${anda ? '#1f9d55' : '#2c3a3a'}" stroke-width="${anda ? 3 : 1.5}"/>
                <text x="60" y="20" text-anchor="middle" class="pl-tit">MOTOR Y000</text>
                <text x="60" y="36" text-anchor="middle" class="pl-rot">${anda ? 'esteira andando' : 'parada'}</text>
              </g>
              <g transform="translate(40,20)"><rect width="26" height="26" rx="3" fill="#8f9ea3" stroke="#4d5b60" stroke-width="2"/><text x="32" y="17" class="pl-rot">metálica</text>
                <circle cx="13" cy="50" r="13" fill="#f08a3c" stroke="#a24f12" stroke-width="2"/><text x="32" y="54" class="pl-rot">não metálica</text></g>
            </svg>`;
        }
    };

    const LISTA = [portao, caixa, esteira];
    const porId = (id) => LISTA.find((p) => p.id === id) || null;

    return { LISTA, porId, escX };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = Plantas;
