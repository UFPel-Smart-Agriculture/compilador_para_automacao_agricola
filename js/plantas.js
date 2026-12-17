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

    // ------------------------------------------------------------ misturador: dois tanques de líquidos → tanque de mistura
    const AZUL = [47, 111, 214], AMARELO = [242, 194, 48], VERDE = [52, 168, 83];
    const mistura = (a, b, f) => a.map((v, i) => Math.round(v + (b[i] - v) * f));
    const rgb = (c) => `rgb(${c.join(',')})`;
    const misturador = {
        id: 'misturador',
        icone: '🧪',
        nome: 'Misturador de líquidos',
        descricao: 'Dois tanques em cima (líquido azul e amarelo) despejam no tanque de mistura; um misturador mexe e a válvula de saída esvazia o produto. Cada válvula de cima aberta por 5 s enche 40 % do tanque.',
        exemplo: 'misturador',
        dicaSim: 'Simulando: aperte X000 (botoeira) para começar a receita e acompanhe as válvulas, o misturador e a saída.',
        io: [
            { op: 'X000', nome: 'Botoeira 1 (inicia a receita)', tipo: 'botao' },
            { op: 'X001', nome: 'Sensor de tanque de mistura vazio', tipo: 'sensor' },
            { op: 'Y000', nome: 'Válvula do tanque 1 (azul)', tipo: 'saida' },
            { op: 'Y001', nome: 'Válvula do tanque 2 (amarelo)', tipo: 'saida' },
            { op: 'Y002', nome: 'Motor do misturador', tipo: 'saida' },
            { op: 'Y003', nome: 'Válvula de saída do produto', tipo: 'saida' }
        ],
        falhas: [
            { id: 'v1', nome: 'Válvula do tanque 1 entupida: abre, mas não passa líquido' },
            { id: 'vazio', nome: 'Sensor de vazio (X001) travado: diz que está vazio sempre' }
        ],
        desafios: [
            'Com o exemplo: faça 3 lotes de produto verde seguidos, sem alarme (missão).',
            'Mude o tempo da válvula 2 para 3 s (T1 K30). Que cor sai? O que o alarme diz?',
            'Ponha uma lâmpada (Y004) acesa enquanto a receita estiver rodando e um botão de emergência que fecha tudo.'
        ],
        VAZAO: 0.08,      // fração do tanque de mistura por segundo por válvula de cima (5 s = 40 %)
        SAIDA: 0.2,       // fração por segundo pela válvula de saída
        MEXE: 0.1,        // homogeneização por segundo (10 s = 100 %)
        META: 3,          // lotes bons seguidos para a missão

        novo() { return { v1: 0, v2: 0, mix: 0, ang: 0, lotes: 0, ruins: 0, seguidos: 0, alarmes: [], falhas: {}, saindo: false, lote: null, feito: false }; },

        _total(e) { return e.v1 + e.v2; },
        sensores(e) { return { X001: this._total(e) <= 0.01 || !!e.falhas.vazio }; },

        passo(e, y, dt) {
            const s = dt / 1000, ev = {};
            const alarme = (id, texto) => { if (!e.alarmes.some((a) => a.id === id)) e.alarmes.push({ id, texto }); };
            const a1 = y('Y000'), a2 = y('Y001'), mot = y('Y002'), sai = y('Y003');
            if ((a1 || a2) && sai) alarme('entraSai', '🔁 Válvula de entrada e de saída abertas juntas: o produto sai sem receita.');
            if (a1 && !e.falhas.v1) e.v1 += this.VAZAO * s;
            if (a2) e.v2 += this.VAZAO * s;
            if (a1 || a2) e.mix = Math.max(0, e.mix - 0.5 * s);      // líquido novo desfaz a mistura
            if (this._total(e) > 1) { const f = 1 / this._total(e); e.v1 *= f; e.v2 *= f; alarme('transbordo', '💦 O tanque de mistura transbordou: válvula de cima aberta tempo demais.'); }
            if (mot) {
                e.ang = (e.ang + 360 * s) % 360;
                if (this._total(e) < 0.05) alarme('seco', '⚙ Misturador ligado com o tanque vazio (o motor gira em seco).');
                else e.mix = Math.min(1, e.mix + this.MEXE * s);
            }
            if (sai && this._total(e) > 0.01) {
                if (!e.saindo) {                                        // começou a esvaziar: avalia o lote
                    const tot = this._total(e), frac = e.v1 / tot;
                    e.lote = { bom: true };
                    if (e.mix < 0.9) { e.lote.bom = false; alarme('semMexer', '🥤 O produto saiu sem misturar direito (faltou tempo de misturador).'); }
                    if (Math.abs(frac - 0.5) > 0.08 || tot < 0.7) { e.lote.bom = false; alarme('receita', `🧪 Receita errada: ${Math.round(frac * 100)} % azul e ${Math.round(100 - frac * 100)} % amarelo, ${Math.round(tot * 100)} % do tanque (o certo é 40 % de cada).`); }
                }
                e.saindo = true;
                const tot = this._total(e), sai_ = Math.min(tot, this.SAIDA * s), f = (tot - sai_) / tot;
                e.v1 *= f; e.v2 *= f;
            }
            if (this._total(e) <= 0.01 && e.saindo) {                  // esvaziou: fecha o lote
                e.v1 = 0; e.v2 = 0; e.mix = 0; e.saindo = false;
                if (e.lote && e.lote.bom && !e.alarmes.length) { e.lotes++; e.seguidos++; } else { e.ruins++; e.seguidos = 0; }
                e.lote = null;
                if (!e.feito && e.seguidos >= this.META) { e.feito = true; ev.cicloCompleto = true; }
            }
            return ev;
        },

        desenhar(e, on) {
            const W = 640, H = 300;
            const tq = (x, y, w, h) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="none" stroke="#2c3a3a" stroke-width="3" rx="4"/>`;
            const valv = (x, y, aberta, rot) => `<g><path d="M${x - 11} ${y - 8} L${x + 11} ${y + 8} L${x + 11} ${y - 8} L${x - 11} ${y + 8} Z" fill="${aberta ? '#a8e156' : '#d4dbd9'}" stroke="#2c3a3a" stroke-width="1.5"/>
                <text x="${x + 16}" y="${y + 4}" class="pl-rot">${rot}</text></g>`;
            const jato = (x, y1, y2, cor, ativo) => ativo ? `<line x1="${x}" y1="${y1}" x2="${x}" y2="${y2}" stroke="${cor}" stroke-width="6" stroke-dasharray="8 6" class="pl-fluxo"/>` : '';
            // tanques de cima (sempre abastecidos)
            const t1x = 40, t2x = 470, ty = 20, tw = 130, th = 70;
            // tanque de mistura
            const mx = 220, my = 124, mw = 200, mh = 112;
            const tot = this._total(e), frac = tot > 0 ? e.v1 / tot : 0.5;
            const corMix = frac < 0.5 ? mistura(AMARELO, VERDE, frac * 2) : mistura(VERDE, AZUL, (frac - 0.5) * 2);
            const h1 = e.v1 * mh, h2 = e.v2 * mh, ht = Math.min(1, tot) * mh;
            const camadas = `<rect x="${mx}" y="${my + mh - h1}" width="${mw}" height="${h1}" fill="${rgb(AZUL)}"/>
                <rect x="${mx}" y="${my + mh - h1 - h2}" width="${mw}" height="${h2}" fill="${rgb(AMARELO)}"/>
                <rect x="${mx}" y="${my + mh - ht}" width="${mw}" height="${ht}" fill="${rgb(corMix)}" opacity="${e.mix.toFixed(2)}"/>`;
            const mot = on('Y002'), cxm = mx + mw / 2;
            const pa = (a) => { const r = 34, rad = (a * Math.PI) / 180; return `<line x1="${cxm - r * Math.cos(rad)}" y1="${my + mh - 30 + 6 * Math.sin(rad)}" x2="${cxm + r * Math.cos(rad)}" y2="${my + mh - 30 - 6 * Math.sin(rad)}" stroke="#2c3a3a" stroke-width="5" stroke-linecap="round"/>`; };
            return `<svg class="planta-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Misturador: tanque ${Math.round(tot * 100)} % cheio, ${Math.round(e.mix * 100)} % misturado">
              <rect x="${t1x}" y="${ty + 10}" width="${tw}" height="${th - 10}" fill="${rgb(AZUL)}"/>${tq(t1x, ty, tw, th)}
              <text x="${t1x + tw / 2}" y="${ty + 50}" text-anchor="middle" class="pl-tit" fill="#fff" style="fill:#fff">TANQUE 1</text>
              <rect x="${t2x}" y="${ty + 10}" width="${tw}" height="${th - 10}" fill="${rgb(AMARELO)}"/>${tq(t2x, ty, tw, th)}
              <text x="${t2x + tw / 2}" y="${ty + 50}" text-anchor="middle" class="pl-tit">TANQUE 2</text>
              <path d="M${t1x + tw / 2} ${ty + th} L${t1x + tw / 2} 104 L${mx + 40} 104 L${mx + 40} ${my}" fill="none" stroke="#9aa9a6" stroke-width="8"/>
              <path d="M${t2x + tw / 2} ${ty + th} L${t2x + tw / 2} 104 L${mx + mw - 40} 104 L${mx + mw - 40} ${my}" fill="none" stroke="#9aa9a6" stroke-width="8"/>
              ${jato(mx + 40, my, my + mh - h1 - h2, rgb(AZUL), on('Y000') && !e.falhas.v1)}
              ${jato(mx + mw - 40, my, my + mh - h1 - h2, rgb(AMARELO), on('Y001'))}
              ${valv(t1x + tw / 2, 98, on('Y000'), 'Y000')}
              ${valv(t2x + tw / 2, 98, on('Y001'), 'Y001')}
              ${camadas}
              ${tq(mx, my, mw, mh)}
              <line x1="${cxm}" y1="${my - 22}" x2="${cxm}" y2="${my + mh - 30}" stroke="#2c3a3a" stroke-width="4"/>
              ${pa(e.ang)}${pa(e.ang + 90)}
              <g transform="translate(${cxm - 40},${my - 44})"><rect width="80" height="26" rx="5" fill="${mot ? '#d9f6c0' : '#fff'}" stroke="${mot ? '#1f9d55' : '#2c3a3a'}" stroke-width="${mot ? 3 : 1.5}"/>
                <text x="40" y="18" text-anchor="middle" class="pl-rot">Y002 motor</text></g>
              <text x="${mx - 8}" y="${my + 20}" text-anchor="end" class="pl-rot">${Math.round(tot * 100)} % cheio</text>
              <text x="${mx - 8}" y="${my + 38}" text-anchor="end" class="pl-rot">${Math.round(e.mix * 100)} % misturado</text>
              <circle cx="${mx + 14}" cy="${my + mh - 8}" r="6" fill="${on('X001') ? '#a8e156' : '#d4dbd9'}" stroke="#2c3a3a"/>
              <text x="${mx - 8}" y="${my + mh - 4}" text-anchor="end" class="pl-rot">X001 vazio</text>
              <path d="M${cxm} ${my + mh} L${cxm} ${my + mh + 20} L${mx + mw + 60} ${my + mh + 20}" fill="none" stroke="#9aa9a6" stroke-width="8"/>
              ${valv(cxm + 40, my + mh + 20, on('Y003'), '')}
              <text x="${cxm + 40}" y="${my + mh + 40}" text-anchor="middle" class="pl-rot">Y003 saída</text>
              <path d="M${mx + mw + 38} ${H - 30} L${mx + mw + 42} ${H - 4} L${mx + mw + 78} ${H - 4} L${mx + mw + 82} ${H - 30}" fill="#f4f7f6" stroke="#2c3a3a" stroke-width="2"/>
              <text x="${mx + mw + 90}" y="${H - 10}" class="pl-rot">produto</text>
              ${jato(mx + mw + 60, my + mh + 24, H - 8, rgb(corMix), on('Y003') && tot > 0.01)}
              <text x="${mx + mw + 80}" y="${my + 40}" class="pl-rot">lotes bons</text>
              <text x="${mx + mw + 80}" y="${my + 62}" class="pl-tit">${e.lotes} ✓${e.ruins ? ` · ${e.ruins} ✗` : ''}</text>
            </svg>`;
        }
    };

    // ------------------------------------------------------------ semáforo de cruzamento (vista de cima)
    // Rua A (horizontal, carros da esquerda para a direita) e rua B (vertical, de cima para baixo).
    const cruzamento = {
        id: 'cruzamento',
        icone: '🚦',
        nome: 'Semáforo de cruzamento',
        descricao: 'Cruzamento de duas ruas com um semáforo para cada uma. Os carros chegam sozinhos, param no vermelho e passam no verde. Chave X000 liga; chave X001 põe no modo noturno (amarelo piscando).',
        exemplo: 'cruzamento',
        dicaSim: 'Simulando: veja os carros obedecendo às luzes. Use as chaves X000 (liga) e X001 (noturno) em Comandos.',
        io: [
            { op: 'X000', nome: 'Chave liga o semáforo', tipo: 'chave' },
            { op: 'X001', nome: 'Chave modo noturno (amarelo piscando)', tipo: 'chave' },
            { op: 'Y000', nome: 'Rua A: verde', tipo: 'saida' },
            { op: 'Y001', nome: 'Rua A: amarelo', tipo: 'saida' },
            { op: 'Y002', nome: 'Rua A: vermelho', tipo: 'saida' },
            { op: 'Y003', nome: 'Rua B: verde', tipo: 'saida' },
            { op: 'Y004', nome: 'Rua B: amarelo', tipo: 'saida' },
            { op: 'Y005', nome: 'Rua B: vermelho', tipo: 'saida' }
        ],
        falhas: [],
        desafios: [
            'Com o exemplo: deixe rodar um ciclo inteiro (A e B) sem alarme (missão).',
            'Mude o programa para a rua B ficar verde junto com a rua A. O que acontece?',
            'A rua A tem mais carros: dê 8 s de verde para ela e 4 s para a rua B.'
        ],
        VA: 110, VB: 80,                          // px/s
        PARA_A: 284, PARA_B: 114,                 // linhas de parada (frente do carro)
        BOX: { x0: 290, x1: 350, y0: 120, y1: 180 },
        CA: 38,                                   // comprimento do carro

        novo() { return { chave: true, noturno: false, a: [], b: [], tA: 0, tB: 1.2, passouA: 0, passouB: 0, alarmes: [], falhas: {},
            luzA: 'off', luzB: 'off', fases: { A: [], B: [] }, feito: false }; },

        sensores(e) { return { X000: !!e.chave, X001: !!e.noturno }; },

        extras(e) {
            return [
                { id: 'chave', icone: e.chave ? '🟢' : '⚪', rotulo: e.chave ? 'X000 liga: ligada' : 'X000 liga: desligada', on: !!e.chave, titulo: 'Chave que liga o semáforo (X000)' },
                { id: 'noturno', icone: '🌙', rotulo: e.noturno ? 'X001 noturno: ligado' : 'X001 noturno: desligado', on: !!e.noturno, titulo: 'Chave do modo noturno (X001)' }
            ];
        },
        alternar(e, id) { if (id === 'chave') e.chave = !e.chave; if (id === 'noturno') e.noturno = !e.noturno; return null; },

        _luz(g, a, r) { const n = g + a + r; return n > 1 ? 'multi' : g ? 'G' : a ? 'Y' : r ? 'R' : 'off'; },
        _naCaixaA(c) { return c > this.BOX.x0 && c - this.CA < this.BOX.x1; },
        _naCaixaB(c) { return c > this.BOX.y0 && c - this.CA < this.BOX.y1; },

        passo(e, y, dt) {
            const s = dt / 1000, ev = {};
            const alarme = (id, texto) => { if (!e.alarmes.some((a) => a.id === id)) e.alarmes.push({ id, texto }); };
            const LA = this._luz(y('Y000'), y('Y001'), y('Y002')), LB = this._luz(y('Y003'), y('Y004'), y('Y005'));
            const trocou = (via, antes, agora) => {
                if (agora === antes) return;
                if (agora === 'multi') alarme('duas' + via, `🚥 Rua ${via} com duas cores acesas ao mesmo tempo.`);
                if (antes === 'G' && agora === 'R') alarme('amarelo' + via, `⚠ Rua ${via} passou do verde direto para o vermelho, sem amarelo.`);
                const f = e.fases[via];
                if (agora !== 'off' && f[f.length - 1] !== agora) f.push(agora);
                if (f.length > 6) f.shift();
            };
            trocou('A', e.luzA, LA); trocou('B', e.luzB, LB);
            e.luzA = LA; e.luzB = LB;
            const libera = (L) => L === 'G' || L === 'Y';
            if (libera(LA) && libera(LB) && (LA === 'G' || LB === 'G')) alarme('conflito', '🚨 Verde numa rua com a outra também liberada: risco de batida no cruzamento!');
            // chegada de carros
            e.tA -= s; e.tB -= s;
            if (e.tA <= 0) { e.tA = 2.4; if (!e.a.length || e.a[e.a.length - 1] > this.CA + 8) e.a.push(0); }
            if (e.tB <= 0) { e.tB = 3.3; if (!e.b.length || e.b[e.b.length - 1] > this.CA + 8) e.b.push(0); }
            const livreB = !e.b.some((c) => this._naCaixaB(c)), livreA = !e.a.some((c) => this._naCaixaA(c));
            const anda = (fila, v, linha, L, livre, fim) => {
                let passou = 0;
                for (let i = 0; i < fila.length; i++) {
                    let nx = fila[i] + v * s;
                    if (i > 0) nx = Math.min(nx, fila[i - 1] - this.CA - 8);                // não encosta no da frente
                    const podeCruzar = L === 'G' || (L === 'Y' && livre);
                    if (fila[i] <= linha && !podeCruzar) nx = Math.min(nx, linha);           // para na linha
                    fila[i] = Math.max(fila[i], nx);
                }
                while (fila.length && fila[0] - this.CA > fim) { fila.shift(); passou++; }
                return passou;
            };
            e.passouA += anda(e.a, this.VA, this.PARA_A, LA, livreB, 640);
            e.passouB += anda(e.b, this.VB, this.PARA_B, LB, livreA, 300);
            if (e.a.some((c) => this._naCaixaA(c)) && e.b.some((c) => this._naCaixaB(c))) alarme('batida', '💥 Batida no cruzamento: carros das duas ruas dentro do cruzamento!');
            const ciclo = (f) => f.join('').includes('GYR');
            if (!e.feito && ciclo(e.fases.A) && ciclo(e.fases.B) && e.passouA && e.passouB) { e.feito = true; ev.cicloCompleto = !e.alarmes.length; }
            return ev;
        },

        desenhar(e, on) {
            const W = 640, H = 300, B = this.BOX;
            const carroA = (x) => `<g><rect x="${x - this.CA}" y="${B.y0 + 34}" width="${this.CA}" height="20" rx="5" fill="#2f6fd6"/><rect x="${x - 14}" y="${B.y0 + 37}" width="9" height="14" rx="2" fill="#d6e6ff"/></g>`;
            const carroB = (yy) => `<g><rect x="${B.x0 + 6}" y="${yy - this.CA}" width="20" height="${this.CA}" rx="5" fill="#f08a3c"/><rect x="${B.x0 + 9}" y="${yy - 14}" width="14" height="9" rx="2" fill="#ffe7d4"/></g>`;
            const poste = (x, yy, g, a, r, rot, lx) => `<g><rect x="${x}" y="${yy}" width="30" height="78" rx="6" fill="#2c3a3a"/>
                <circle cx="${x + 15}" cy="${yy + 14}" r="9" fill="${r ? '#e5484d' : '#4b5655'}"/>
                <circle cx="${x + 15}" cy="${yy + 39}" r="9" fill="${a ? '#ffb300' : '#4b5655'}"/>
                <circle cx="${x + 15}" cy="${yy + 64}" r="9" fill="${g ? '#30c46a' : '#4b5655'}"/>
                <text x="${x + lx}" y="${yy + 44}" text-anchor="${lx < 0 ? 'end' : 'start'}" class="pl-rot">${rot}</text></g>`;
            return `<svg class="planta-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Cruzamento: ${e.passouA} carros passaram na rua A e ${e.passouB} na rua B">
              <rect x="0" y="0" width="${W}" height="${H}" fill="#dfe9e2"/>
              <rect x="0" y="${B.y0}" width="${W}" height="${B.y1 - B.y0}" fill="#5b6664"/>
              <rect x="${B.x0}" y="0" width="${B.x1 - B.x0}" height="${H}" fill="#5b6664"/>
              <line x1="0" y1="${(B.y0 + B.y1) / 2}" x2="${B.x0}" y2="${(B.y0 + B.y1) / 2}" stroke="#f4f4f4" stroke-width="2" stroke-dasharray="14 10"/>
              <line x1="${B.x1}" y1="${(B.y0 + B.y1) / 2}" x2="${W}" y2="${(B.y0 + B.y1) / 2}" stroke="#f4f4f4" stroke-width="2" stroke-dasharray="14 10"/>
              <line x1="${(B.x0 + B.x1) / 2}" y1="0" x2="${(B.x0 + B.x1) / 2}" y2="${B.y0}" stroke="#f4f4f4" stroke-width="2" stroke-dasharray="14 10"/>
              <line x1="${(B.x0 + B.x1) / 2}" y1="${B.y1}" x2="${(B.x0 + B.x1) / 2}" y2="${H}" stroke="#f4f4f4" stroke-width="2" stroke-dasharray="14 10"/>
              <line x1="${this.PARA_A + 2}" y1="${B.y0 + 30}" x2="${this.PARA_A + 2}" y2="${B.y1}" stroke="#fff" stroke-width="4"/>
              <line x1="${B.x0}" y1="${this.PARA_B + 2}" x2="${B.x0 + 30}" y2="${this.PARA_B + 2}" stroke="#fff" stroke-width="4"/>
              ${e.a.map(carroA).join('')}
              ${e.b.map(carroB).join('')}
              ${poste(232, 20, on('Y000'), on('Y001'), on('Y002'), 'Rua A: Y000–Y002', -8)}
              ${poste(372, 190, on('Y003'), on('Y004'), on('Y005'), 'Rua B: Y003–Y005', 38)}
              <text x="16" y="${B.y0 - 10}" class="pl-rot">Rua A → (${e.passouA} passaram)</text>
              <text x="${B.x1 + 10}" y="20" class="pl-rot">Rua B ↓ (${e.passouB} passaram)</text>
              <text x="16" y="${H - 14}" class="pl-rot">X000 ${on('X000') ? 'ligado' : 'desligado'} · X001 noturno ${on('X001') ? 'ligado' : 'desligado'}</text>
            </svg>`;
        }
    };

    // ------------------------------------------------------------ elevador de carga (monta-carga de 3 andares)
    const elevador = {
        id: 'elevador',
        icone: '🛗',
        nome: 'Elevador de carga',
        descricao: 'Monta-carga de 3 andares (térreo, 1º e 2º) com motor de dois sentidos, sensor em cada andar, porta com sensor de fechada e sinaleiro. Leva 2,5 s de um andar ao outro.',
        exemplo: 'elevador',
        dicaSim: 'Simulando: chame o elevador com X000 (térreo), X001 (1º) ou X002 (2º). A porta só abre com ele parado num andar.',
        io: [
            { op: 'X000', nome: 'Botão chama térreo', tipo: 'botao' },
            { op: 'X001', nome: 'Botão chama 1º andar', tipo: 'botao' },
            { op: 'X002', nome: 'Botão chama 2º andar', tipo: 'botao' },
            { op: 'X003', nome: 'Sensor no térreo', tipo: 'sensor' },
            { op: 'X004', nome: 'Sensor no 1º andar', tipo: 'sensor' },
            { op: 'X005', nome: 'Sensor no 2º andar', tipo: 'sensor' },
            { op: 'X006', nome: 'Porta fechada', tipo: 'sensor' },
            { op: 'Y000', nome: 'Motor sobe', tipo: 'saida' },
            { op: 'Y001', nome: 'Motor desce', tipo: 'saida' },
            { op: 'Y002', nome: 'Sinaleiro (em movimento)', tipo: 'saida' }
        ],
        falhas: [
            { id: 's2', nome: 'Sensor do 2º andar (X005) quebrado: nunca liga' },
            { id: 'porta', nome: 'Sensor da porta (X006) travado: diz fechada sempre' }
        ],
        desafios: [
            'Com o exemplo: leve o elevador ao 2º, ao 1º e ao térreo sem alarme (missão).',
            'Abra a porta e chame outro andar. O elevador sai? Por quê?',
            'Ligue a falha do sensor do 2º andar e chame o 2º. Como evitar que bata no topo? (dica: um temporizador de segurança)'
        ],
        VEL: 0.4,                 // andares por segundo
        TOL: 0.03,

        novo() { return { pos: 0, porta: false, alarmes: [], falhas: {}, visitou: {}, moveu: false, feito: false }; },

        _em(e, n) { return Math.abs(e.pos - n) <= this.TOL; },
        sensores(e) {
            return {
                X003: this._em(e, 0), X004: this._em(e, 1), X005: this._em(e, 2) && !e.falhas.s2,
                X006: !e.porta || !!e.falhas.porta
            };
        },

        extras(e) { return [{ id: 'porta', icone: '🚪', rotulo: e.porta ? 'Fechar a porta' : 'Abrir a porta', on: !!e.porta, titulo: 'Porta de grade do elevador (sensor X006 = porta fechada)' }]; },
        alternar(e, id) {
            if (id !== 'porta') return null;
            if (!e.porta && ![0, 1, 2].some((n) => this._em(e, n))) return 'A porta só abre com o elevador parado num andar.';
            e.porta = !e.porta; return null;
        },

        passo(e, y, dt) {
            const s = dt / 1000, ev = {};
            const alarme = (id, texto) => { if (!e.alarmes.some((a) => a.id === id)) e.alarmes.push({ id, texto }); };
            const sobe = y('Y000'), desce = y('Y001');
            if (sobe && desce) { alarme('ambos', '⚡ Motor com SOBE e DESCE ligados juntos. Falta intertravamento.'); return ev; }
            if ((sobe || desce) && e.porta) alarme('porta', '🚪 O elevador andou com a porta aberta! Use o sensor X006 (porta fechada) no programa.');
            if (sobe) { e.pos += this.VEL * s; e.moveu = true; }
            if (desce) { e.pos -= this.VEL * s; e.moveu = true; }
            if (e.pos > 2.12) { e.pos = 2.12; alarme('topo', '💥 O elevador passou do 2º andar e bateu no topo do poço.'); }
            if (e.pos < -0.12) { e.pos = -0.12; alarme('fundo', '💥 O elevador passou do térreo e bateu no fundo do poço.'); }
            if (!sobe && !desce && e.moveu) {
                e.moveu = false;
                [0, 1, 2].forEach((n) => { if (this._em(e, n)) e.visitou[n] = true; });
                if (!e.feito && e.visitou[0] && e.visitou[1] && e.visitou[2]) { e.feito = true; ev.cicloCompleto = !e.alarmes.length; }
            }
            return ev;
        },

        desenhar(e, on) {
            const W = 640, H = 300, x0 = 250, w = 120, base = 282;
            const yA = (n) => base - n * 92;                              // térreo y=282, 1º 190, 2º 98
            const ycab = yA(e.pos);
            const mov = on('Y000') ? '▲' : on('Y001') ? '▼' : '';
            const sens = (n, op) => `<g><circle cx="${x0 + w + 16}" cy="${yA(n) - 8}" r="7" fill="${on(op) ? '#a8e156' : '#d4dbd9'}" stroke="#2c3a3a"/>
                <text x="${x0 + w + 28}" y="${yA(n) - 4}" class="pl-rot">${op}</text></g>`;
            const andar = (n, nome) => `<g><line x1="40" y1="${yA(n)}" x2="${x0}" y2="${yA(n)}" stroke="#2c3a3a" stroke-width="3"/>
                <line x1="${x0 + w}" y1="${yA(n)}" x2="${W - 40}" y2="${yA(n)}" stroke="#2c3a3a" stroke-width="3"/>
                <text x="44" y="${yA(n) - 8}" class="pl-rot">${nome}</text></g>`;
            const grade = [];
            if (!e.porta) for (let i = 1; i < 6; i++) grade.push(`<line x1="${x0 + 8 + i * 17}" y1="${ycab - 66}" x2="${x0 + 8 + i * 17}" y2="${ycab - 2}" stroke="#085357" stroke-width="2"/>`);
            return `<svg class="planta-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Elevador de carga na posição ${e.pos.toFixed(1)} andar">
              <rect x="${x0}" y="14" width="${w}" height="${base - 14 + 6}" fill="#eef2f1" stroke="#2c3a3a" stroke-width="2"/>
              ${andar(0, 'Térreo')}${andar(1, '1º andar')}${andar(2, '2º andar')}
              <line x1="${x0 + w / 2}" y1="14" x2="${x0 + w / 2}" y2="${ycab - 70}" stroke="#55615f" stroke-width="2"/>
              <g transform="translate(${x0 + 8},${ycab - 70})">
                <rect width="${w - 16}" height="70" rx="3" fill="#fbd38d" stroke="#2c3a3a" stroke-width="3"/>
                <rect x="30" y="34" width="44" height="30" fill="#b7791f" stroke="#7b4f12"/><text x="52" y="54" text-anchor="middle" class="pl-rot">carga</text>
              </g>
              ${grade.join('')}
              ${sens(0, 'X003')}${sens(1, 'X004')}${sens(2, 'X005')}
              <g transform="translate(${x0 - 120},6)">
                <rect width="96" height="44" rx="6" fill="${mov ? '#d9f6c0' : '#fff'}" stroke="${mov ? '#1f9d55' : '#2c3a3a'}" stroke-width="${mov ? 3 : 1.5}"/>
                <text x="48" y="19" text-anchor="middle" class="pl-tit">MOTOR ${mov}</text>
                <text x="48" y="36" text-anchor="middle" class="pl-rot">Y000 sobe · Y001 desce</text>
              </g>
              <circle cx="${x0 + w + 70}" cy="30" r="12" fill="${on('Y002') ? '#ffb300' : '#d4dbd9'}" stroke="#2c3a3a"${on('Y002') ? ' class="pl-pisca"' : ''}/>
              <text x="${x0 + w + 88}" y="34" class="pl-rot">Y002</text>
              <text x="${x0 + w + 150}" y="${H - 24}" class="pl-rot">X006 porta ${on('X006') ? 'fechada' : 'aberta'}</text>
            </svg>`;
        }
    };

    // ------------------------------------------------------------ unidade de recebimento de grãos (vista de lado)
    // Caminhão no tombador → moega → elevador de canecas 1 → pré-limpeza (peneira vibratória + ar) → elevador 2 → secador.
    // Massa em "cargas de caminhão" (1 = caminhão cheio). Umidade em fração (0,20 = 20 %).
    const graos = {
        id: 'graos',
        icone: '🌾',
        nome: 'Recebimento de grãos',
        descricao: 'Caminhão no tombador, moega, dois elevadores de canecas, pré-limpeza (peneira vibratória com ar) e secador com controle de temperatura. O grão chega com 20 % de umidade e deve sair do secador com 13 %.',
        exemplo: 'graos',
        dicaSim: 'Simulando: com o caminhão parado no tombador, aperte X000 (OK). Depois acompanhe a moega, os elevadores, a pré-limpeza e o secador.',
        io: [
            { op: 'X000', nome: 'Botão OK (inicia a descarga)', tipo: 'botao' },
            { op: 'X001', nome: 'Caminhão posicionado no tombador', tipo: 'sensor' },
            { op: 'X002', nome: 'Tombador em cima (fim de curso)', tipo: 'sensor' },
            { op: 'X003', nome: 'Tombador embaixo (fim de curso)', tipo: 'sensor' },
            { op: 'X004', nome: 'Moega com grão', tipo: 'sensor' },
            { op: 'X005', nome: 'Termostato: secador a 70 °C ou mais', tipo: 'sensor' },
            { op: 'X006', nome: 'Umidade do grão chegou a 13 %', tipo: 'sensor' },
            { op: 'X007', nome: 'Secador vazio', tipo: 'sensor' },
            { op: 'Y000', nome: 'Tombador sobe', tipo: 'saida' },
            { op: 'Y001', nome: 'Tombador desce', tipo: 'saida' },
            { op: 'Y002', nome: 'Elevador de canecas 1 (moega → pré-limpeza)', tipo: 'saida' },
            { op: 'Y003', nome: 'Pré-limpeza (peneira vibratória + ar)', tipo: 'saida' },
            { op: 'Y004', nome: 'Elevador de canecas 2 (pré-limpeza → secador)', tipo: 'saida' },
            { op: 'Y005', nome: 'Queimador do secador', tipo: 'saida' },
            { op: 'Y006', nome: 'Descarga do secador', tipo: 'saida' }
        ],
        falhas: [
            { id: 'termo', nome: 'Termostato (X005) quebrado: nunca avisa que chegou a 70 °C' },
            { id: 'fcc', nome: 'Fim de curso do tombador em cima (X002) quebrado' }
        ],
        desafios: [
            'Com o exemplo: receba um caminhão inteiro e entregue o grão seco a 13 % sem alarme (missão).',
            'Por que o exemplo liga primeiro o elevador 2, depois a pré-limpeza e só então o elevador 1? Inverta a ordem e veja.',
            'Ligue a falha do termostato. O que acontece com a temperatura? Como proteger o secador (dica: um segundo termostato de segurança ou um temporizador)?'
        ],
        UMID_ENTRA: 0.20, UMID_META: 0.13,
        T_AMB: 25, T_PONTO: 70, T_MAX: 95,

        _caminhao() { return { x: 0, carga: 1, estado: 'parado', espera: 0 }; },
        novo() {
            return { cam: this._caminhao(), ang: 0, forca: 0, moega: 0, pre: 0, impurezas: 0, lim: 0, sec: 0, u: this.UMID_ENTRA, T: this.T_AMB,
                silo: 0, lotes: 0, uSaida: null, descarregando: false, alarmes: [], falhas: {}, feito: false, vib: 0 };
        },

        sensores(e) {
            return {
                X001: !!e.cam && e.cam.estado === 'parado',
                X002: e.ang >= 0.99 && !e.falhas.fcc,
                X003: e.ang <= 0.01,
                X004: e.moega > 0.01,
                X005: e.T >= this.T_PONTO && !e.falhas.termo,
                X006: e.sec > 0.02 && e.u <= this.UMID_META + 0.0005,
                X007: e.sec <= 0.01
            };
        },

        extras(e) { return [{ id: 'caminhao', icone: '🚛', rotulo: e.cam ? 'Caminhão no pátio' : 'Chamar outro caminhão', on: !!e.cam, titulo: 'Traz um caminhão cheio para o tombador (só com o tombador embaixo)' }]; },
        alternar(e, id) {
            if (id !== 'caminhao') return null;
            if (e.cam) return 'Já tem um caminhão no tombador.';
            if (e.ang > 0.01) return 'Abaixe o tombador antes de chamar outro caminhão.';
            e.cam = { x: -1, carga: 1, estado: 'chegando', espera: 0 }; return null;
        },

        passo(e, y, dt) {
            const s = dt / 1000, ev = {};
            const alarme = (id, texto) => { if (!e.alarmes.some((a) => a.id === id)) e.alarmes.push({ id, texto }); };
            const sobe = y('Y000'), desce = y('Y001'), el1 = y('Y002'), pre = y('Y003'), el2 = y('Y004'), quei = y('Y005'), desc = y('Y006');
            // caminhão chegando / saindo
            const c = e.cam;
            if (c && c.estado === 'chegando') { c.x = Math.min(0, c.x + 0.5 * s); if (c.x >= 0) c.estado = 'parado'; }
            if (c && c.estado === 'parado' && c.carga <= 0.005 && e.ang <= 0.01) { c.espera += s; if (c.espera > 1) c.estado = 'saindo'; }
            if (c && c.estado === 'saindo') { c.x += 0.5 * s; if (c.x > 1.3) e.cam = null; }
            // tombador (4 s para subir)
            if (sobe && desce) alarme('tombAmbos', '⚡ Tombador com SOBE e DESCE ligados juntos. Falta intertravamento.');
            else if (sobe) { if (e.ang >= 1) e.forca += s; else { e.ang = Math.min(1, e.ang + 0.25 * s); e.forca = 0; } }
            else if (desce) { if (e.ang <= 0) e.forca += s; else { e.ang = Math.max(0, e.ang - 0.25 * s); e.forca = 0; } }
            else e.forca = 0;
            if (e.forca > 1.5) alarme('tombForca', '🔥 Pistão do tombador forçando no fim do curso: desligue sobe/desce no fim de curso.');
            if ((sobe || desce) && (!c || c.estado !== 'parado')) alarme('tombSem', '🚛 Tombador mexeu sem caminhão posicionado.');
            // caminhão → moega
            if (c && c.estado === 'parado' && e.ang > 0.4 && c.carga > 0) {
                const q = Math.min(c.carga, 0.15 * Math.min(1, (e.ang - 0.4) / 0.5) * s);
                c.carga -= q; e.moega += q;
            }
            if (e.moega > 1.2) { e.moega = 1.2; alarme('moega', '🌾 A moega transbordou: o elevador 1 não está tirando o grão.'); }
            // elevador 1: moega → pré-limpeza
            if (el1) { const q = Math.min(e.moega, 0.12 * s); e.moega -= q; e.pre += q; }
            // pré-limpeza: tira 4 % de impurezas leves com o ar
            e.vib = pre ? (e.vib + s * 30) % 2 : 0;
            if (pre) { const q = Math.min(e.pre, 0.15 * s); e.pre -= q; e.impurezas += q * 0.04; e.lim += q * 0.96; }
            if (e.pre > 0.15) alarme('preEmbucha', '🧱 A pré-limpeza embuchou: o elevador 1 manda grão com ela parada. Ligue de trás para a frente (elevador 2, pré-limpeza, elevador 1).');
            // elevador 2: pré-limpeza → secador
            if (el2) { const q = Math.min(e.lim, 0.15 * s); e.lim -= q; if (q > 0) { e.u = (e.u * e.sec + this.UMID_ENTRA * q) / (e.sec + q); e.sec += q; } }
            if (e.lim > 0.15) alarme('el2Embucha', '🧱 Grão acumulando na saída da pré-limpeza: o elevador 2 está parado.');
            // secador: temperatura e secagem
            if (quei) e.T += 8 * s; else e.T -= (e.T - this.T_AMB) * 0.08 * s;
            if (e.T >= this.T_MAX) alarme('fogo', `🔥 Secador passou de ${this.T_MAX} °C: risco de queimar o grão e de incêndio. O queimador deve desligar no termostato (X005).`);
            if (quei && e.sec <= 0.02) alarme('secoVazio', '♨ Queimador ligado com o secador vazio (gasto de lenha/gás à toa).');
            if (e.sec > 0.02 && e.T > 55) e.u = Math.max(0.08, e.u - 0.005 * (e.T - 55) / 15 * s);
            // descarga do secador
            if (desc && e.sec > 0.01) {
                if (!e.descarregando) {
                    e.descarregando = true; e.uSaida = e.u;
                    if (e.u > this.UMID_META + 0.006) alarme('umido', `💧 O grão saiu do secador úmido (${(e.u * 100).toFixed(1)} %). Tem que esperar chegar a 13 % (X006).`);
                    if (e.u < this.UMID_META - 0.015) alarme('seco', `🌵 O grão saiu seco demais (${(e.u * 100).toFixed(1)} %): perdeu peso e pode quebrar.`);
                }
                const q = Math.min(e.sec, 0.15 * s); e.sec -= q; e.silo += q;
            }
            if (e.descarregando && e.sec <= 0.01) {
                e.descarregando = false; e.sec = 0; e.u = this.UMID_ENTRA; e.lotes++;
                if (!e.feito && !e.alarmes.length && e.silo >= 0.9) { e.feito = true; ev.cicloCompleto = true; }
            }
            return ev;
        },

        desenhar(e, on) {
            const W = 640, H = 300, chao = 236;
            const piv = 196;                                     // pivô do tombador (lado da moega)
            const c = e.cam, deg = e.ang * 32;
            const bal = (v, cap) => Math.max(0, Math.min(1, v / cap));
            const caneca = (x, y1, y2, ligado) => `<g><rect x="${x}" y="${y1}" width="16" height="${y2 - y1}" fill="#e9eeec" stroke="#2c3a3a" stroke-width="2"/>
                <line x1="${x + 8}" y1="${y2 - 4}" x2="${x + 8}" y2="${y1 + 4}" stroke="${ligado ? '#c58f1b' : '#b8c2bf'}" stroke-width="6" stroke-dasharray="5 7"${ligado ? ' class="pl-fluxo"' : ''}/>
                <path d="M${x - 4} ${y1} L${x + 8} ${y1 - 12} L${x + 20} ${y1} Z" fill="${ligado ? '#d9f6c0' : '#fff'}" stroke="#2c3a3a"/></g>`;
            const jato = (x1, y1, x2, y2, ativo) => ativo ? `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#e0b03c" stroke-width="5" stroke-dasharray="4 4" class="pl-fluxo"/>` : '';
            const fluiCam = c && c.estado === 'parado' && e.ang > 0.4 && c.carga > 0;
            const caminhao = c ? `<g transform="translate(${c.x * 260},0)"><g transform="rotate(${c.estado === 'parado' ? deg : 0} ${piv} ${chao - 8})">
                <rect x="14" y="${chao - 18}" width="184" height="10" fill="#6b7a7f"/>
                <rect x="20" y="${chao - 64}" width="38" height="44" rx="6" fill="#2f6fd6"/><rect x="26" y="${chao - 58}" width="22" height="16" rx="2" fill="#d6e6ff"/>
                <rect x="62" y="${chao - 70}" width="134" height="52" fill="#e3ebe9" stroke="#2c3a3a" stroke-width="2"/>
                <rect x="64" y="${chao - 18 - 50 * bal(c.carga, 1)}" width="130" height="${50 * bal(c.carga, 1)}" fill="#e0b03c"/>
                <circle cx="46" cy="${chao - 8}" r="10" fill="#2c3a3a"/><circle cx="150" cy="${chao - 8}" r="10" fill="#2c3a3a"/><circle cx="176" cy="${chao - 8}" r="10" fill="#2c3a3a"/>
              </g></g>` : '';
            return `<svg class="planta-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Recebimento de grãos: secador ${Math.round(e.T)} °C, umidade ${(e.u * 100).toFixed(1)} %">
              <rect x="0" y="${chao}" width="${W}" height="${H - chao}" fill="#d9ccb4"/>
              <rect x="10" y="${chao - 4}" width="${piv - 6}" height="6" fill="#55615f"/>
              <path d="M${piv + 4} ${chao} L${piv + 64} ${chao} L${piv + 44} ${chao + 50} L${piv + 24} ${chao + 50} Z" fill="#f4f7f6" stroke="#2c3a3a" stroke-width="2"/>
              <rect x="${piv + 24}" y="${chao + 50 - 46 * bal(e.moega, 1.2)}" width="20" height="${46 * bal(e.moega, 1.2)}" fill="#e0b03c"/>
              <text x="${piv + 34}" y="${H - 4}" text-anchor="middle" class="pl-rot">moega</text>
              ${jato(piv + 4, chao - 20, piv + 30, chao + 8, fluiCam)}
              ${caminhao}
              <text x="16" y="20" class="pl-rot">tombador: ${Math.round(e.ang * 100)} % · Y000 sobe · Y001 desce</text>
              ${caneca(piv + 70, 40, chao + 50, on('Y002'))}
              <text x="${piv + 78}" y="${chao + 64}" text-anchor="middle" class="pl-rot">Y002</text>
              <path d="M${piv + 86} 40 L${piv + 104} 74" stroke="#9aa9a6" stroke-width="6"/>
              <g transform="translate(${piv + 100 + (on('Y003') ? (e.vib > 1 ? 2 : -2) : 0)},76)">
                <rect width="96" height="44" rx="4" fill="${on('Y003') ? '#d9f6c0' : '#fff'}" stroke="#2c3a3a" stroke-width="2"/>
                <line x1="8" y1="18" x2="88" y2="26" stroke="#2c3a3a" stroke-dasharray="3 3"/><line x1="8" y1="30" x2="88" y2="38" stroke="#2c3a3a" stroke-dasharray="3 3"/>
                <text x="48" y="13" text-anchor="middle" class="pl-rot">pré-limpeza</text>
                <text x="48" y="58" text-anchor="middle" class="pl-rot">Y003</text>
              </g>
              ${on('Y003') ? `<g class="pl-fluxo"><line x1="${piv + 148}" y1="74" x2="${piv + 148}" y2="38" stroke="#a7b3af" stroke-width="3" stroke-dasharray="2 6"/></g>` : ''}
              <text x="${piv + 140}" y="148" text-anchor="middle" class="pl-rot">impurezas ${(e.impurezas * 100).toFixed(1)} %</text>
              <path d="M${piv + 190} 120 L${piv + 214} ${chao + 40}" stroke="#9aa9a6" stroke-width="6"/>
              ${caneca(piv + 216, 30, chao + 50, on('Y004'))}
              <text x="${piv + 224}" y="${chao + 64}" text-anchor="middle" class="pl-rot">Y004</text>
              <path d="M${piv + 232} 30 L${piv + 262} 52" stroke="#9aa9a6" stroke-width="6"/>
              <rect x="${piv + 262}" y="44" width="96" height="${chao - 44}" fill="#f4f7f6" stroke="#2c3a3a" stroke-width="3"/>
              <rect x="${piv + 264}" y="${chao - (chao - 48) * bal(e.sec, 1)}" width="92" height="${(chao - 48) * bal(e.sec, 1)}" fill="${e.u <= this.UMID_META + 0.0005 ? '#d6a64a' : '#e8c46a'}"/>
              <text x="${piv + 310}" y="66" text-anchor="middle" class="pl-tit">SECADOR</text>
              <text x="${piv + 310}" y="86" text-anchor="middle" class="pl-tit">${Math.round(e.T)} °C</text>
              <text x="${piv + 310}" y="104" text-anchor="middle" class="pl-rot">umidade ${e.sec > 0.01 ? (e.u * 100).toFixed(1) + ' %' : '—'}</text>
              <g transform="translate(${piv + 362},${chao - 46})">
                <rect width="30" height="40" rx="4" fill="${on('Y005') ? '#ffe0b2' : '#fff'}" stroke="#2c3a3a"/>
                ${on('Y005') ? '<path d="M15 34 C5 24 12 14 15 6 C18 14 25 24 15 34 Z" fill="#ff7a1a" class="pl-pisca"/>' : ''}
                <text x="15" y="54" text-anchor="middle" class="pl-rot">Y005</text>
              </g>
              <path d="M${piv + 300} ${chao} L${piv + 300} ${chao + 18} L${piv + 380} ${chao + 18}" fill="none" stroke="#9aa9a6" stroke-width="6"/>
              <rect x="${piv + 316}" y="${chao + 10}" width="16" height="16" fill="${on('Y006') ? '#a8e156' : '#d4dbd9'}" stroke="#2c3a3a"/>
              ${jato(piv + 384, chao + 18, piv + 384, H - 12, on('Y006') && e.sec > 0.01)}
              <path d="M${piv + 362} ${H - 4} Q${piv + 384} ${H - 4 - Math.min(30, e.silo * 30)} ${piv + 406} ${H - 4} Z" fill="#d6a64a"/>
              <text x="${piv + 330}" y="${H - 4}" text-anchor="end" class="pl-rot">Y006 · seco: ${Math.round(e.silo * 100)} %${e.uSaida !== null ? ` a ${(e.uSaida * 100).toFixed(1)} %` : ''}</text>
            </svg>`;
        }
    };

    const LISTA = [portao, caixa, esteira, misturador, cruzamento, elevador, graos];
    const porId = (id) => LISTA.find((p) => p.id === id) || null;

    return { LISTA, porId, escX };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = Plantas;
