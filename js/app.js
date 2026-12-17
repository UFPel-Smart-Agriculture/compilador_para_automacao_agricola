/**
 * © 2026 Editor Ladder — Marlon Soares Sigales e Ádamo de Sousa Araújo. Todos os direitos reservados; copiar, reproduzir ou alterar exige autorização dos autores (ver LICENSE).
 *
 * Interface: etapas no menu lateral, edição do ladder, simulação, lista de instruções, arquivos e jogo de missões.
 * O projeto fica salvo sozinho neste navegador (localStorage); toda alteração pode ser desfeita (↶).
 */

'use strict';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const escAttr = esc;

const CHAVE_PROJETO = 'editor-ladder-projeto';
const SECOES = ['projeto', 'ladder', 'lista', 'arquivo', 'plantas', 'missoes', 'ajuda'];
const NC = Ladder.NC;

const FERRAMENTAS = [
    { id: 'SEL', simb: '↖', nome: 'Selecionar', tecla: 'Esc', dica: 'Clique num elemento para mudar o dispositivo, o K ou o rótulo. Setas movem o cursor.' },
    { id: 'NA', simb: '┤ ├', nome: 'Contato NA', tecla: 'F5', grupo: 'contato', dica: 'Contato aberto: conduz quando o dispositivo está ligado.' },
    { id: 'NF', simb: '┤/├', nome: 'Contato NF', tecla: 'F6', grupo: 'contato', dica: 'Contato fechado: conduz quando o dispositivo está desligado.' },
    { id: 'P', simb: '┤↑├', nome: 'Subida', grupo: 'contato', dica: 'Pulso na subida: conduz só na varredura em que o dispositivo liga.' },
    { id: 'F', simb: '┤↓├', nome: 'Descida', grupo: 'contato', dica: 'Pulso na descida: conduz só na varredura em que o dispositivo desliga.' },
    { id: 'H', simb: '───', nome: 'Fio', tecla: 'F9', dica: 'Fio horizontal: liga uma célula à próxima.' },
    { id: 'V', simb: ' │ ', nome: 'Vertical', tecla: '⇧F9', dica: 'Liga o lado direito da célula clicada à linha de baixo (ramo em paralelo). Clique de novo para tirar.' },
    { id: 'OUT', simb: '( )', nome: 'Bobina', tecla: 'F7', grupo: 'saida', dica: 'Saída: liga o dispositivo (Y ou M) enquanto houver energia. Vai para a última coluna.' },
    { id: 'SET', simb: '[S]', nome: 'SET', grupo: 'saida', dica: 'Liga e mantém ligado, mesmo sem energia depois.' },
    { id: 'RST', simb: '[R]', nome: 'RST', grupo: 'saida', dica: 'Desliga (Y, M) ou zera (temporizador T, contador C).' },
    { id: 'TMR', simb: '[T]', nome: 'Tempor.', tecla: 'F8', grupo: 'tmr', dica: 'Temporizador: conta enquanto houver energia; fecha os contatos ao chegar em K (T0–T199: K × 100 ms).' },
    { id: 'CNT', simb: '[C]', nome: 'Contador', grupo: 'cnt', dica: 'Contador: soma 1 a cada vez que a energia chega; fecha os contatos ao chegar em K. Zere com RST.' },
    { id: 'PLS', simb: '[P↑]', nome: 'PLS', grupo: 'saida', dica: 'Liga o relé M por uma só varredura quando a energia chega.' },
    { id: 'PLF', simb: '[P↓]', nome: 'PLF', grupo: 'saida', dica: 'Liga o relé M por uma só varredura quando a energia some.' },
    { id: 'DEL', simb: '✖', nome: 'Apagar', tecla: 'Del', dica: 'Apaga o elemento da célula clicada.' }
];
const PADRAO_OP = { contato: 'X000', saida: 'Y000', tmr: 'T0', cnt: 'C0' };
const PADRAO_K = { tmr: 10, cnt: 5 };
const TIPOS = { X: 'Entrada', Y: 'Saída', M: 'Relé auxiliar', S: 'Estado', T: 'Temporizador', C: 'Contador' };

const App = {
    p: Ladder.novoProjeto(),
    hist: [], fut: [],
    cursor: { d: 0, r: 0, c: 0 },
    ferr: 'NA',
    ultOp: Object.assign({}, PADRAO_OP),
    ultK: Object.assign({}, PADRAO_K),
    comp: null,
    sim: null, simTimer: null, simUltimo: 0, simDesenho: 0,
    jogo: Jogo.novoEstado(),
    exemploIntacto: false,

    // ------------------------------------------------------------ início
    iniciar() {
        let salvo = null;
        try { salvo = JSON.parse(localStorage.getItem(CHAVE_PROJETO) || 'null'); } catch (_) { salvo = null; }
        if (salvo && Array.isArray(salvo.degraus)) this.p = Ladder.normalizarProjeto(salvo);
        else { this.p = Exemplos.projeto('selo'); this.exemploIntacto = true; $('#sim-pulso').checked = true; }
        this.jogo = Jogo.carregar();
        this.montarFerramentas();
        this.montarExemplos();
        this.ligar();
        this.escolherFerramenta('NA');
        this.atualizar(false);
        this.mostrarJogo();
        this.rota();
    },

    // ------------------------------------------------------------ alterações com desfazer
    mudar(fn, msg) {
        this.hist.push(JSON.stringify(this.p));
        if (this.hist.length > 80) this.hist.shift();
        this.fut = [];
        this.exemploIntacto = false;
        fn();
        this.atualizar(true);
        if (msg) this.aviso(msg);
    },
    desfazer() {
        if (this.sim || !this.hist.length) return;
        this.fut.push(JSON.stringify(this.p));
        this.p = Ladder.normalizarProjeto(JSON.parse(this.hist.pop()));
        this.ajustarCursor();
        this.atualizar(true);
        this.aviso('↶ Alteração desfeita.');
    },
    refazer() {
        if (this.sim || !this.fut.length) return;
        this.hist.push(JSON.stringify(this.p));
        this.p = Ladder.normalizarProjeto(JSON.parse(this.fut.pop()));
        this.ajustarCursor();
        this.atualizar(true);
        this.aviso('↷ Alteração refeita.');
    },
    ajustarCursor() {
        const c = this.cursor;
        c.d = Math.min(c.d, this.p.degraus.length - 1);
        c.r = Math.min(c.r, this.p.degraus[c.d].linhas.length - 1);
    },

    /** Recompila, redesenha e guarda no navegador. */
    atualizar(guardar) {
        this.comp = Ladder.compilar(this.p);
        if (guardar) { try { localStorage.setItem(CHAVE_PROJETO, JSON.stringify(this.p)); } catch (_) { this.aviso('Não foi possível guardar no navegador; use 💾 Salvar.'); } }
        $('#topo-projeto').textContent = this.p.nome;
        if (document.activeElement !== $('#p-nome')) $('#p-nome').value = this.p.nome;
        if (document.activeElement !== $('#p-desc')) $('#p-desc').value = this.p.descricao;
        $('#btn-desfazer').disabled = !this.hist.length || !!this.sim;
        $('#btn-refazer').disabled = !this.fut.length || !!this.sim;
        this.desenhar();
        this.mostrarMensagens();
        this.mostrarIL();
        this.mostrarRotulos();
        this.estadoCLP();
        this.conferirMissoesDoPrograma();
    },

    // ------------------------------------------------------------ barra de ferramentas
    montarFerramentas() {
        $('#ferramentas').innerHTML = FERRAMENTAS.map((f) => `<button type="button" class="ferramenta" data-ferr="${f.id}" title="${escAttr(f.nome + (f.tecla ? ` (${f.tecla})` : '') + ': ' + f.dica)}">
            <span class="simb">${esc(f.simb)}</span><small>${esc(f.nome)}</small></button>`).join('');
    },
    ferramenta(id) { return FERRAMENTAS.find((f) => f.id === id); },
    escolherFerramenta(id) {
        if (this.sim) return;
        const f = this.ferramenta(id);
        if (!f) return;
        this.ferr = id;
        $$('#ferramentas .ferramenta').forEach((b) => b.classList.toggle('ativa', b.dataset.ferr === id));
        $('#dica-ferramenta').textContent = f.dica;
        if (f.grupo) { $('#f-op').value = this.ultOp[f.grupo]; $('#f-k').value = this.ultK[f.grupo] || ''; }
        else if (id === 'SEL') this.carregarCampos();
        this.mostrarCampos();
        this.desenhar();
    },
    mostrarCampos() {
        const f = this.ferramenta(this.ferr);
        let temOp = !!f.grupo, temK = f.grupo === 'tmr' || f.grupo === 'cnt';
        if (this.ferr === 'SEL') { const cel = this.celCursor(); temOp = !!(cel && cel.op); temK = !!(cel && (cel.t === 'TMR' || cel.t === 'CNT')); }
        $('#f-op').closest('.campo').hidden = !temOp;
        $('#campo-k').hidden = !temK;
        $('#campo-rotulo').hidden = !temOp;
        if (temOp) $('#f-rot').value = this.p.rotulos[Ladder.normalizar($('#f-op').value)] || '';
    },
    celCursor() { const c = this.cursor, d = this.p.degraus[c.d]; return d && d.linhas[c.r] ? d.linhas[c.r][c.c] : null; },
    carregarCampos() {
        const cel = this.celCursor();
        if (cel && cel.op) { $('#f-op').value = cel.op; $('#f-k').value = cel.k || ''; }
    },

    // ------------------------------------------------------------ edição
    /** Aplica a ferramenta atual na célula (d, r, c). */
    aplicar(d, r, c) {
        if (this.sim) return;
        const deg = this.p.degraus[d];
        if (!deg) return;
        this.cursor = { d, r, c };
        const f = this.ferr, op = $('#f-op').value, k = $('#f-k').value, rot = $('#f-rot').value.trim();
        const def = this.ferramenta(f);
        if (f === 'SEL') { this.carregarCampos(); this.mostrarCampos(); this.desenhar(); return; }
        if (f === 'DEL') {
            if (!deg.linhas[r][c] && !(c < NC - 1 && deg.v[r][c])) { this.desenhar(); return; }
            this.mudar(() => { if (deg.linhas[r][c]) deg.linhas[r][c] = null; else deg.v[r][c] = false; });
            return;
        }
        if (f === 'V') {
            if (c >= NC - 1) { this.aviso('A ligação vertical fica entre colunas de contato; clique numa célula à esquerda da coluna de saídas.'); return; }
            if (r === deg.linhas.length - 1 && deg.linhas.length >= Ladder.MAX_LINHAS) { this.aviso(`Um degrau tem no máximo ${Ladder.MAX_LINHAS} linhas.`); return; }
            this.mudar(() => {
                if (r === deg.linhas.length - 1) { deg.linhas.push(Array(NC).fill(null)); deg.v.push(Array(NC).fill(false)); }
                deg.v[r][c] = !deg.v[r][c];
            });
            return;
        }
        if (f === 'H' || def.grupo === 'contato') {
            if (c === NC - 1) { this.aviso('A última coluna é só para saídas (bobinas). Ponha contatos e fios à esquerda.'); return; }
            const cel = f === 'H' ? { t: 'H' } : { t: f, op };
            const erro = Ladder.validarCelula(cel);
            if (erro) { this.aviso('⚠ ' + erro); $('#f-op').focus(); return; }
            if (cel.op) { this.ultOp.contato = cel.op; $('#f-op').value = cel.op; }
            this.mudar(() => {
                deg.linhas[r][c] = cel;
                if (cel.op && rot) this.p.rotulos[cel.op] = rot;
                if (c < NC - 2) this.cursor.c = c + 1;
            });
            return;
        }
        // saídas: sempre na última coluna, com fio automático até ela
        const cel = { t: f, op };
        if (f === 'TMR' || f === 'CNT') cel.k = Number(k);
        const erro = Ladder.validarCelula(cel);
        if (erro) { this.aviso('⚠ ' + erro); $('#f-op').focus(); return; }
        this.ultOp[def.grupo] = cel.op; if (cel.k) this.ultK[def.grupo] = cel.k;
        $('#f-op').value = cel.op;
        this.mudar(() => {
            const lin = deg.linhas[r];
            lin[NC - 1] = cel;
            let ult = -1;
            for (let i = 0; i < NC - 1; i++) if (lin[i]) ult = i;
            const de = ult >= 0 ? ult + 1 : Math.min(c, NC - 2);
            for (let i = de; i < NC - 1; i++) if (!lin[i]) lin[i] = { t: 'H' };
            if (rot) this.p.rotulos[cel.op] = rot;
            this.cursor = { d, r: Math.min(r + 1, deg.linhas.length - 1), c: 0 };
        });
    },

    /** Com "Selecionar": muda o dispositivo, o K ou o rótulo do elemento sob o cursor. */
    editarSelecionado() {
        if (this.ferr !== 'SEL' || this.sim) return;
        const cel = this.celCursor();
        if (!cel || !cel.op) return;
        const novo = Object.assign({}, cel, { op: $('#f-op').value });
        if (cel.k) novo.k = Number($('#f-k').value);
        const erro = Ladder.validarCelula(novo);
        if (erro) { this.aviso('⚠ ' + erro); return; }
        const rot = $('#f-rot').value.trim();
        if (novo.op === cel.op && novo.k === cel.k && (this.p.rotulos[novo.op] || '') === rot) return;
        const { d, r, c } = this.cursor;
        this.mudar(() => {
            this.p.degraus[d].linhas[r][c] = novo;
            if (rot) this.p.rotulos[novo.op] = rot; else delete this.p.rotulos[novo.op];
        });
    },

    acaoDegrau(acao, d) {
        const ds = this.p.degraus, deg = ds[d];
        if (this.sim || !deg) return;
        if (acao === 'subir' && d > 0) this.mudar(() => { [ds[d - 1], ds[d]] = [ds[d], ds[d - 1]]; this.cursor.d = d - 1; });
        else if (acao === 'descer' && d < ds.length - 1) this.mudar(() => { [ds[d + 1], ds[d]] = [ds[d], ds[d + 1]]; this.cursor.d = d + 1; });
        else if (acao === 'inserir') this.mudar(() => { ds.splice(d + 1, 0, Ladder.degrauVazio()); this.cursor = { d: d + 1, r: 0, c: 0 }; }, 'Degrau novo inserido abaixo.');
        else if (acao === 'mais-linha') {
            if (deg.linhas.length >= Ladder.MAX_LINHAS) { this.aviso(`Um degrau tem no máximo ${Ladder.MAX_LINHAS} linhas.`); return; }
            this.mudar(() => { deg.linhas.push(Array(NC).fill(null)); deg.v.push(Array(NC).fill(false)); });
        } else if (acao === 'menos-linha' && deg.linhas.length > 1) {
            this.mudar(() => { deg.linhas.pop(); deg.v.pop(); deg.v[deg.v.length - 1] = Array(NC).fill(false); this.ajustarCursor(); }, 'Última linha do degrau removida (↶ desfaz).');
        } else if (acao === 'excluir') {
            this.mudar(() => { if (ds.length > 1) ds.splice(d, 1); else ds[0] = Ladder.degrauVazio(); this.ajustarCursor(); }, 'Degrau excluído (↶ desfaz).');
        }
    },

    // ------------------------------------------------------------ desenho
    desenhar() {
        const errosPorDeg = {};
        (this.comp ? this.comp.erros : []).forEach((e) => { (errosPorDeg[e.degrau] = errosPorDeg[e.degrau] || new Set()).add(`${e.linha},${e.coluna}`); });
        const passoDe = {};
        (this.comp ? this.comp.lista : []).forEach((i) => { if (passoDe[i.degrau] === undefined) passoDe[i.degrau] = i.passo; });
        const sim = this.sim;
        const total = this.p.degraus.length;
        $('#ladder').innerHTML = this.p.degraus.map((deg, di) => {
            const fl = sim ? Ladder.fluxo(deg, (op) => Simulador.ler(sim, op), (r, c) => !!sim.pulsos[`${di},${r},${c}`]) : null;
            const svg = Editor.degrauSVG(deg, {
                di, cursor: this.cursor, erros: errosPorDeg[di], rotulos: this.p.rotulos, fluxo: fl,
                ativa: (op) => Simulador.ler(sim, op), valor: (op) => Simulador.valorAtual(sim, op)
            });
            const dis = sim ? ' disabled' : '';
            return `<div class="degrau${errosPorDeg[di] ? ' com-erro' : ''}" data-degrau="${di}">
                <div class="degrau-topo">
                    <span class="degrau-num">Degrau ${di + 1}</span>
                    <span class="degrau-passo">${passoDe[di] !== undefined ? `passo ${passoDe[di]}` : 'sem instruções'}</span>
                    <input type="text" class="degrau-com" data-com="${di}" value="${escAttr(deg.comentario)}" placeholder="Comentário do degrau (o que ele faz)" maxlength="300"${dis}>
                    <span class="degrau-acoes nao-imprimir">
                        <button type="button" data-deg="subir" data-d="${di}" title="Subir o degrau"${dis || (di === 0 ? ' disabled' : '')}>▲</button>
                        <button type="button" data-deg="descer" data-d="${di}" title="Descer o degrau"${dis || (di === total - 1 ? ' disabled' : '')}>▼</button>
                        <button type="button" data-deg="mais-linha" data-d="${di}" title="Mais uma linha (ramo) neste degrau"${dis}>＋ linha</button>
                        <button type="button" data-deg="menos-linha" data-d="${di}" title="Tirar a última linha do degrau"${dis || (deg.linhas.length < 2 ? ' disabled' : '')}>− linha</button>
                        <button type="button" data-deg="inserir" data-d="${di}" title="Inserir um degrau novo abaixo"${dis}>＋ degrau</button>
                        <button type="button" data-deg="excluir" data-d="${di}" title="Excluir este degrau (dá para desfazer)"${dis}>🗑</button>
                    </span>
                </div>
                <div class="ladder-rolagem">${svg}</div>
            </div>`;
        }).join('') + `<div class="degrau"><div class="degrau-topo"><span class="degrau-num">END</span><span class="degrau-passo">passo ${this.comp ? this.comp.passos - 1 : 0}</span></div></div>`;
    },

    mostrarMensagens() {
        const c = this.comp;
        const li = (m, cls) => `<li class="${cls}" data-ir="${m.degrau},${m.linha},${m.coluna}" title="Clique para ir até o ponto">${cls === 'msg-erro' ? '⛔' : '⚠'} Degrau ${m.degrau + 1}, linha ${m.linha + 1}: ${esc(m.msg)}</li>`;
        const h = c.erros.map((m) => li(m, 'msg-erro')).concat(c.avisos.map((m) => li(m, 'msg-aviso')));
        if (!c.erros.length) h.unshift(`<li class="msg-ok">✔ Programa sem erros: ${c.lista.length} instruções, ${c.passos} passos de programa.</li>`);
        $('#mensagens').innerHTML = h.join('');
        $('#il-erros').innerHTML = c.erros.length ? c.erros.map((m) => li(m, 'msg-erro')).join('') : '';
    },

    mostrarIL() {
        const c = this.comp;
        const fx = CodigoFX.gerar(c);
        let ult = -1;
        const linhas = [];
        c.lista.forEach((i, n) => {
            const d = this.p.degraus[i.degrau];
            if (i.degrau !== ult && d) linhas.push(`<tr class="il-degrau"><td colspan="6">Degrau ${i.degrau + 1}${d.comentario ? ' — ' + esc(d.comentario) : ''}</td></tr>`);
            ult = i.degrau;
            const pal = fx.porInstrucao[n];
            const erro = fx.erros.find((e) => e.n === n);
            const cod = pal ? pal.map(CodigoFX.hex4).join(' ') : `<span class="muted" title="${escAttr(erro ? erro.msg : '')}">—</span>`;
            linhas.push(`<tr><td class="mono">${i.passo}</td><td class="mono"><b>${esc(i.op)}</b></td><td class="mono">${esc(i.a)}</td><td class="mono">${i.k != null ? 'K' + i.k : ''}</td><td class="mono">${cod}</td><td>${esc(this.p.rotulos[i.a] || '')}</td></tr>`);
        });
        $('#tab-il tbody').innerHTML = linhas.join('');
        const usados = Ladder.dispositivos(this.p);
        const n = (t) => usados.filter((x) => x[0] === t).length;
        $('#il-resumo').innerHTML = [`${c.lista.length} instruções`, `${c.passos} passos (o FX3U guarda até 64 000)`, `${n('X')} entradas`, `${n('Y')} saídas`, `${n('M')} relés M`, `${n('T')} temporizadores`, `${n('C')} contadores`, fx.completo ? 'Código FX: pronto ✔' : `Código FX: ${fx.erros.length} instrução(ões) ainda sem código confirmado`]
            .map((t) => `<span>${esc(t)}</span>`).join('');
    },

    mostrarRotulos() {
        if (document.activeElement && document.activeElement.dataset && document.activeElement.dataset.rotulo) return; // não atrapalha a digitação
        const usados = Ladder.dispositivos(this.p);
        $('#tab-rotulos tbody').innerHTML = usados.length ? usados.map((op) => `<tr><td class="mono"><b>${esc(op)}</b></td><td>${esc(TIPOS[op[0]] || '')}</td>
            <td><input type="text" maxlength="40" data-rotulo="${escAttr(op)}" value="${escAttr(this.p.rotulos[op] || '')}" placeholder="ex.: ${op[0] === 'X' ? 'Botão liga' : op[0] === 'Y' ? 'Motor' : 'descrição'}"></td></tr>`).join('')
            : '<tr><td colspan="3" class="muted">Nenhum dispositivo no programa ainda.</td></tr>';
    },

    montarExemplos() {
        $('#exemplos').innerHTML = Exemplos.LISTA.map((e) => `<div class="exemplo"><b>${e.icone} ${esc(e.nome)}</b><p>${esc(e.descricao)}</p>
            <button type="button" class="btn btn-secondary btn-sm" data-exemplo="${escAttr(e.id)}">Carregar e abrir ▶</button></div>`).join('');
    },
    carregarExemplo(id, ficar) {
        const ex = Exemplos.LISTA.find((e) => e.id === id), p = Exemplos.projeto(id);
        if (!p) return;
        this.parar();
        this.mudar(() => { this.p = p; this.cursor = { d: 0, r: 0, c: 0 }; this.exemploIntacto = true; }, `Exemplo "${ex.nome}" carregado (↶ volta ao anterior).`);
        $('#sim-pulso').checked = !!ex.pulso;
        this.marcar('exemplo', id);
        if (ex.planta) this.usarPlanta(ex.planta);
        if (!ficar) location.hash = '#ladder';
    },

    // ------------------------------------------------------------ plantas virtuais (js/plantas.js)
    pl: { def: Plantas.LISTA[0], e: Plantas.LISTA[0].novo(), ligada: false },
    usarPlanta(id) {
        const def = Plantas.porId(id);
        if (!def) return;
        if (this.pl.def !== def) this.pl = { def, e: def.novo(), ligada: true };
        this.pl.ligada = true;
        this.aplicarSensores();
        this.desenharPlanta();
    },
    /** Copia os sensores da cena para as entradas X do simulador. */
    aplicarSensores() {
        if (!this.sim || !this.pl.ligada) return;
        const sen = this.pl.def.sensores(this.pl.e);
        Object.keys(sen).forEach((op) => Simulador.entrada(this.sim, op, sen[op]));
    },
    desenharPlanta() {
        if (!$('#pl-cena')) return;
        const { def, e, ligada } = this.pl;
        const sim = this.sim, sen = def.sensores(e);
        const on = (op) => (sim ? Simulador.ler(sim, op) : (op in sen ? sen[op] : false));
        $('#pl-lista').innerHTML = Plantas.LISTA.map((p) => `<div class="exemplo${p === def && ligada ? ' ativa' : ''}"><b>${p.icone} ${esc(p.nome)}</b>${p === def ? `<p>${esc(p.descricao)}</p>` : ''}
            ${p === def && ligada ? '<button type="button" class="btn btn-secondary btn-sm" data-acao="pl-desligar" title="O simulador volta a usar só as entradas do painel">Ligada ✓ · desligar</button>'
        : `<button type="button" class="btn btn-secondary btn-sm" data-acao="pl-usar" data-planta="${escAttr(p.id)}">Usar esta planta</button>`}</div>`).join('');
        $('#pl-titulo').textContent = `${def.icone} ${def.nome}${ligada ? '' : ' (desligada)'}`;
        // Programa feito para outra coisa (ex.: o selo do início) não lê os sensores da planta: avisa em vez de deixar o aluno perdido.
        const sensoresPl = def.io.filter((i) => i.tipo === 'sensor' || i.tipo === 'chave').map((i) => i.op);
        const lidos = ((this.comp && this.comp.lista) || []).map((l) => l.a);
        const usa = !sensoresPl.length || sensoresPl.some((op) => lidos.includes(op));
        const desc = $('#pl-descricao');
        desc.classList.toggle('msg-aviso', ligada && !usa);
        desc.textContent = !ligada ? 'Clique em "Usar esta planta" para ligar a cena ao simulador.'
            : !usa ? `⚠ O programa aberto ("${this.p.nome}") não usa os sensores da planta (${sensoresPl.join(', ')}), então ela não vai funcionar direito. Clique em 📥 Carregar programa de exemplo ou faça o seu usando as entradas e saídas da tabela.`
                : sim ? (def.dicaSim || 'Simulando: use os botões em Comandos.') : 'Clique em ▶ Simular para o programa comandar a planta.';
        $('#pl-cena').innerHTML = def.desenhar(e, on);
        const dis = !sim || !ligada ? ' disabled' : '';
        $('#pl-botoes').innerHTML = def.io.filter((i) => i.tipo === 'botao').map((i) => `<button type="button" class="sim-x${on(i.op) ? ' on' : ''}" data-plx="${escAttr(i.op)}"${dis} title="Segure para acionar"><b>${esc(i.op)}</b><small>${esc(i.nome)}</small></button>`).join('')
            + (def.extras ? def.extras(e) : []).map((x) => `<button type="button" class="sim-x${x.on ? ' on' : ''}" data-acao="pl-extra" data-extra="${escAttr(x.id)}" title="${escAttr(x.titulo)}"><b>${esc(x.icone)}</b><small>${esc(x.rotulo)}</small></button>`).join('');
        $('#pl-io').innerHTML = def.io.map((i) => `<tr class="${on(i.op) ? 'on' : 'off'}"><td>${esc(i.op)}</td><td>${esc(i.nome)}</td><td class="muted">${i.tipo === 'saida' ? 'saída' : i.tipo === 'sensor' ? 'sensor (a cena aciona)' : i.tipo === 'chave' ? 'chave (botão ao lado)' : 'botão'}</td></tr>`).join('');
        $('#pl-alarmes').innerHTML = e.alarmes.length ? e.alarmes.map((a) => `<li class="msg-erro">${esc(a.texto)}</li>`).join('') + '<li class="msg-aviso">Use ↺ Reiniciar planta depois de corrigir o programa.</li>' : '';
        $('#pl-falhas').innerHTML = def.falhas.map((f) => `<label><input type="checkbox" data-falha="${escAttr(f.id)}"${e.falhas[f.id] ? ' checked' : ''}> ${esc(f.nome)}</label>`).join('');
        $('#pl-desafios').innerHTML = def.desafios.map((d) => `<li>${esc(d)}</li>`).join('');
    },

    // ------------------------------------------------------------ simulação
    simular() { if (this.sim) this.parar(); else this.iniciarSim(); },
    iniciarSim() {
        this.atualizar(false);
        if (this.comp.erros.length) { location.hash = '#ladder'; this.aviso('⛔ Corrija os erros marcados em vermelho antes de simular.'); return; }
        if (this.comp.lista.length <= 1) { this.aviso('O programa ainda está vazio: ponha contatos e uma saída.'); return; }
        this.sim = Simulador.novo(this.comp.lista);
        this.simUltimo = performance.now();
        ['#btn-simular', '#btn-simular-pl'].forEach((b) => { $(b).textContent = '■ Parar'; $(b).classList.replace('btn-primary', 'btn-perigo'); });
        $('#sim-estado').textContent = 'Simulando (RUN)';
        $('#sim-estado').classList.add('rodando');
        $$('#ferramentas .ferramenta').forEach((b) => { b.disabled = true; });
        $('#operando').hidden = true;
        this.montarPainel();
        $('#btn-desfazer').disabled = true; $('#btn-refazer').disabled = true;
        this.simTimer = setInterval(() => this.passoSim(), 40);
        this.passoSim(true);
    },
    parar() {
        if (!this.sim) return;
        clearInterval(this.simTimer);
        this.sim = null;
        ['#btn-simular', '#btn-simular-pl'].forEach((b) => { $(b).textContent = '▶ Simular'; $(b).classList.replace('btn-perigo', 'btn-primary'); });
        this.desenharPlanta();
        $('#sim-estado').textContent = 'Editando';
        $('#sim-estado').classList.remove('rodando');
        $$('#ferramentas .ferramenta').forEach((b) => { b.disabled = false; });
        $('#operando').hidden = false;
        $('#sim-painel').hidden = true;
        this.atualizar(false);
    },
    passoSim(forcar) {
        const s = this.sim;
        if (!s) return;
        const agora = performance.now();
        const dt = Math.min(500, Math.max(1, agora - this.simUltimo));
        this.simUltimo = agora;
        const pl = this.pl.ligada ? this.pl : null;
        if (pl) this.aplicarSensores();
        Simulador.varrer(s, dt);
        if (pl) {
            const ev = pl.def.passo(pl.e, (op) => Simulador.ler(s, op), dt);
            this.aplicarSensores();
            if (ev.cicloCompleto) this.marcar(pl.def.id);
        }
        // missões ligadas à simulação
        if (Object.keys(s.bits).some((k) => k[0] === 'Y')) this.marcar('saidaLigada');
        if (Object.values(s.t).some((t) => t.on)) this.marcar('tempo');
        if (Object.values(s.c).some((c) => c.on)) this.marcar('contagem');
        if (forcar || agora - this.simDesenho > 90) {
            this.simDesenho = agora;
            if (!$('#sec-ladder').hidden) { this.desenhar(); this.atualizarPainel(); }
            if (!$('#sec-plantas').hidden) this.desenharPlanta();
        }
    },
    montarPainel() {
        const usados = Ladder.dispositivos(this.p);
        const rot = (op) => esc(this.p.rotulos[op] || '');
        const grupo = (titulo, itens) => (itens.length ? `<div class="sim-grupo"><h3>${titulo}</h3><div class="sim-itens">${itens.join('')}</div></div>` : '');
        const xs = usados.filter((o) => o[0] === 'X');
        $('#sim-painel').innerHTML =
            grupo('🔘 Entradas X (clique)', xs.map((op) => `<button type="button" class="sim-x" data-x="${escAttr(op)}" title="${escAttr((this.p.rotulos[op] || op) + ': clique para ligar ou desligar (ou segure, no modo botão de pulso)')}"><b>${esc(op)}</b><small>${rot(op) || '&nbsp;'}</small></button>`)) +
            grupo('💡 Saídas Y', usados.filter((o) => o[0] === 'Y').map((op) => `<span class="lampada" data-lamp="${escAttr(op)}"><i></i><b>${esc(op)}</b><small>${rot(op)}</small></span>`)) +
            grupo('🔁 Relés M', usados.filter((o) => o[0] === 'M' || o[0] === 'S').map((op) => `<span class="lampada" data-lamp="${escAttr(op)}"><i></i><b>${esc(op)}</b><small>${rot(op)}</small></span>`)) +
            grupo('⏱️ Temporizadores e 🔢 contadores', usados.filter((o) => o[0] === 'T' || o[0] === 'C').map((op) => `<span class="lampada" data-lamp="${escAttr(op)}"><i></i><b>${esc(op)}</b><small data-val="${escAttr(op)}"></small></span>`));
        if (!xs.length) $('#sim-painel').insertAdjacentHTML('afterbegin', '<p class="muted">O programa não usa entradas X.</p>');
        if (this.pl.ligada) $('#sim-painel').insertAdjacentHTML('afterbegin', `<p class="muted">🏭 Planta "${esc(this.pl.def.nome)}" ligada: ${esc(this.pl.def.io.filter((i) => i.tipo !== 'botao' && i.tipo !== 'saida').map((i) => i.op).join(', '))} vêm da cena (aba Plantas virtuais).</p>`);
        $('#sim-painel').hidden = false;
    },
    atualizarPainel() {
        const s = this.sim;
        if (!s) return;
        $$('#sim-painel [data-x]').forEach((b) => b.classList.toggle('on', Simulador.ler(s, b.dataset.x)));
        $$('#sim-painel [data-lamp]').forEach((l) => l.classList.toggle('on', Simulador.ler(s, l.dataset.lamp)));
        $$('#sim-painel [data-val]').forEach((v) => {
            const op = v.dataset.val, k = this.kDe(op);
            v.textContent = `${Simulador.valorAtual(s, op)}${k ? ' / ' + k : ''}${op[0] === 'T' ? ` × ${Ladder.baseTempo(op)} ms` : ''}${this.p.rotulos[op] ? ' · ' + this.p.rotulos[op] : ''}`;
        });
    },
    kDe(op) {
        for (const d of this.p.degraus) for (const l of d.linhas) { const c = l[NC - 1]; if (c && c.op === op && c.k) return c.k; }
        return null;
    },
    entradaX(op, v) {
        if (!this.sim) return;
        Simulador.entrada(this.sim, op, v);
        this.passoSim(true);
    },

    // ------------------------------------------------------------ arquivos
    nomeArquivo(ext) { return (this.p.nome || 'programa').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w-]+/g, '-').replace(/^-+|-+$/g, '').toLowerCase() + ext; },
    baixar(nome, texto, tipo) {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob([texto], { type: tipo }));
        a.download = nome;
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    },
    salvarArquivo() {
        const dados = Object.assign({ app: Ladder.APP, versao: Ladder.VERSAO, salvoEm: new Date().toISOString() }, JSON.parse(JSON.stringify(this.p)));
        this.baixar(this.nomeArquivo('.json'), JSON.stringify(dados, null, 1), 'application/json');
        this.marcar('salvou');
        this.aviso('💾 Projeto salvo no arquivo ' + this.nomeArquivo('.json'));
    },
    abrirArquivo(arq) {
        if (!arq) return;
        const r = new FileReader();
        r.onload = () => {
            let d;
            try { d = JSON.parse(r.result); } catch (_) { this.aviso('⛔ Este arquivo não é um projeto válido (JSON com erro).'); return; }
            if (!d || !Array.isArray(d.degraus) || (d.app && d.app !== Ladder.APP)) { this.aviso('⛔ Este arquivo não é um projeto do Editor Ladder.'); return; }
            if (Number(d.versao) > Ladder.VERSAO) this.aviso('Arquivo de uma versão mais nova do app; o que não for reconhecido será ignorado.');
            this.parar();
            this.mudar(() => { this.p = Ladder.normalizarProjeto(d); this.cursor = { d: 0, r: 0, c: 0 }; }, `📂 Projeto "${Ladder.normalizarProjeto(d).nome}" aberto (↶ volta ao anterior).`);
            location.hash = '#ladder';
        };
        r.readAsText(arq);
    },
    exportarIL() {
        const cab = [`; ${this.p.nome}`, this.p.descricao ? `; ${this.p.descricao.replace(/\n/g, ' ')}` : '', `; Gerado pelo Editor Ladder em ${new Date().toLocaleString('pt-BR')}`,
            this.comp.erros.length ? '; ATENÇÃO: o programa tem erros; a lista está incompleta.' : '', ';'].filter(Boolean);
        const rot = Object.entries(this.p.rotulos).map(([k, v]) => `;   ${k.padEnd(6)} ${v}`);
        const txt = cab.concat(rot.length ? ['; Rótulos:'].concat(rot, [';']) : []).concat(Ladder.textoIL(this.comp, this.p)).join('\r\n') + '\r\n';
        this.baixar(this.nomeArquivo('-lista.txt'), txt, 'text/plain');
        this.aviso('📜 Lista de instruções exportada.');
    },
    async copiarIL() {
        const txt = Ladder.textoIL(this.comp, this.p);
        try { await navigator.clipboard.writeText(txt); this.aviso('📋 Lista copiada.'); } catch (_) {
            const t = document.createElement('textarea'); t.value = txt; document.body.appendChild(t); t.select();
            try { document.execCommand('copy'); this.aviso('📋 Lista copiada.'); } catch (__) { this.aviso('Não foi possível copiar; use "Exportar".'); }
            t.remove();
        }
    },

    // ------------------------------------------------------------ gravar no CLP (js/gravador.js)
    clp: { porta: null, info: null, ocupado: false },
    /** O que impede a gravação agora (lista de textos) e o código pronto. */
    estadoCLP() {
        const problemas = [];
        const fx = CodigoFX.gerar(this.comp);
        if (!Gravador.disponivel()) problemas.push('Este navegador não acessa a porta serial: use o Chrome ou o Edge no computador.');
        if (this.comp.erros.length) problemas.push('O programa tem erros (etapa 2). Corrija antes de gravar.');
        else if (!fx.completo) problemas.push(`Há ${fx.erros.length} instrução(ões) ainda sem código para o CLP (veja a coluna "Código FX" na etapa 3).`);
        if (fx.palavras.length > Gravador.MAX_PASSOS) problemas.push(`O programa tem ${fx.palavras.length} passos; esta versão grava até ${Gravador.MAX_PASSOS}.`);
        if (!this.clp.info) problemas.push('Verifique o CLP (botão 1) antes de gravar.');
        else if (!this.clp.info.familiaFX3U) problemas.push('O CLP conectado não se identificou como família FX3U.');
        else if (this.clp.info.capacidade !== 0x0010) problemas.push('A capacidade gravada no CLP não é 16 mil passos: grave os parâmetros uma vez pelo software do fabricante.');
        else if (!this.clp.info.emStop) problemas.push('O CLP está em RUN: coloque em STOP e verifique de novo.');
        if (!$('#clp-ok').checked) problemas.push('Marque a confirmação de que o programa do CLP será apagado.');
        const li = (m, c) => `<li class="${c}">${esc(m)}</li>`;
        $('#clp-estado').innerHTML = problemas.length ? problemas.map((m) => li('• ' + m, 'msg-aviso')).join('') : li(`✔ Pronto para gravar: ${fx.palavras.length} passos.`, 'msg-ok');
        $('#btn-clp-gravar').disabled = !!problemas.length || this.clp.ocupado;
        $('#btn-clp-conectar').disabled = !Gravador.disponivel() || this.clp.ocupado;
        return { problemas, fx };
    },
    logCLP(msg, cls) {
        const li = document.createElement('li');
        li.textContent = msg;
        if (cls) li.className = cls;
        $('#clp-log').appendChild(li);
    },
    async comPortaCLP(fn) {
        const baud = Number($('#clp-baud').value) || 38400;
        const t = Gravador.webSerial(this.clp.porta);
        this.clp.ocupado = true; this.estadoCLP();
        try {
            await t.abrir(baud);
            return await fn(Gravador.sessao(t, (m) => this.logCLP(m)));
        } finally {
            await t.fechar();
            this.clp.ocupado = false; this.estadoCLP();
        }
    },
    async conectarCLP() {
        if (!Gravador.disponivel()) return;
        $('#clp-log').innerHTML = '';
        try {
            this.clp.porta = await navigator.serial.requestPort();
        } catch (_) { this.logCLP('Nenhuma porta escolhida.'); return; }
        try {
            this.clp.info = await this.comPortaCLP((s) => s.conferir());
            const i = this.clp.info;
            $('#clp-info').innerHTML = [`D8001 = ${i.d8001}`, i.familiaFX3U ? `FX3U, versão ${i.versao.toFixed(2)}` : 'não é FX3U', `capacidade ${i.capacidade === 16 ? '16 mil passos' : i.capacidade.toString(16) + 'h'}`, i.emStop ? 'STOP' : 'RUN']
                .map((x) => `<span>${esc(x)}</span>`).join('');
        } catch (e) {
            this.clp.info = null;
            $('#clp-info').innerHTML = '';
            this.logCLP('⛔ ' + e.message, 'erro');
        }
        this.estadoCLP();
    },
    async gravarCLP() {
        const { problemas, fx } = this.estadoCLP();
        if (problemas.length || !this.clp.porta) return;
        $('#clp-log').innerHTML = '';
        try {
            await this.comPortaCLP((s) => s.gravar(fx.palavras));
            this.logCLP('Pronto! Coloque o CLP em RUN para o programa funcionar.', 'ok');
            this.aviso('✔ Programa gravado no CLP.');
        } catch (e) {
            this.logCLP('⛔ ' + e.message, 'erro');
        }
        this.clp.info = null; // pede nova verificação antes de outra gravação
        $('#clp-info').innerHTML = '';
        $('#clp-ok').checked = false;
        this.estadoCLP();
    },

    // ------------------------------------------------------------ jogo
    marcar(marca, valor) {
        if (marca !== 'exemplo' && this.jogo.marcas[marca]) return;
        if (marca === 'exemplo' && this.jogo.marcas.exemplos[valor]) return;
        const r = Jogo.registrar(this.jogo, marca, valor);
        this.jogo = r.estado;
        Jogo.salvar(this.jogo);
        r.novas.forEach((m, i) => setTimeout(() => this.comemorar(m), i * 1600));
        this.mostrarJogo();
    },
    conferirMissoesDoPrograma() {
        if (this.exemploIntacto) return; // só conta o que a pessoa fez
        const cels = this.p.degraus.flatMap((d) => d.linhas.flat()).filter(Boolean);
        if (cels.some((c) => Ladder.CONTATOS.includes(c.t))) this.marcar('contato');
        if (cels.some((c) => Ladder.SAIDAS.includes(c.t))) this.marcar('bobina');
        if (this.comp.erros.length) return;
        // selo: no mesmo degrau, OUT Yn e um contato lendo o próprio Yn
        const porDeg = {};
        this.comp.lista.forEach((i) => { (porDeg[i.degrau] = porDeg[i.degrau] || []).push(i); });
        const selo = Object.values(porDeg).some((l) => l.some((i) => i.op === 'OUT' && i.a[0] === 'Y' && l.some((j) => /^(LD|AND|OR)$/.test(j.op) && j.a === i.a)));
        if (selo) this.marcar('selo');
        const comSaida = this.p.degraus.filter((d) => d.linhas.some((l) => l[NC - 1])).length;
        if (comSaida >= 5) this.marcar('grande');
    },
    mostrarJogo() {
        const e = this.jogo, n = Jogo.nivel(e.xp);
        const barra = (cls) => `<span class="barra-xp ${cls}"><i style="width:${n.pct}%"></i></span>`;
        $('#xp-topo').innerHTML = `<span>${n.icone}</span><b>${esc(n.nome)}</b>${barra('mini')}<span class="xp-num">${e.xp} XP</span>`;
        $('#sidebar-nivel').innerHTML = `<b>${n.icone} ${esc(n.nome)}</b><span>${e.xp} XP${n.prox ? ` · faltam ${n.prox.xp - e.xp} para ${esc(n.prox.nome)}` : ''}</span>${barra('')}`;
        $('#jogo-nivel').innerHTML = `<div class="nivel"><span class="nivel-icone">${n.icone}</span><div><small>Nível ${n.indice + 1}</small><b>${esc(n.nome)}</b>
            <span class="muted">${e.xp} XP${n.prox ? ` · próximo nível: ${esc(n.prox.nome)} (${n.prox.xp} XP)` : ' · nível máximo!'}</span></div></div>${barra('grande')}`;
        const p = Jogo.proxima(e);
        $('#jogo-proxima').innerHTML = p ? `<div class="proximo-passo"><div class="proximo-passo-texto"><span class="proximo-passo-rotulo">Próxima missão</span><b>${p.icone} ${esc(p.nome)}</b> (+${p.bonus} XP)<small>${esc(p.texto)} ${esc(p.dica)}</small></div></div>`
            : '<div class="proximo-passo"><div class="proximo-passo-texto"><b>🏆 Todas as missões cumpridas!</b></div></div>';
        const ganhas = Jogo.MISSOES.filter((m) => e.medalhas[m.id]).length;
        $('#jogo-contagem').textContent = `(${ganhas} de ${Jogo.MISSOES.length})`;
        $('#jogo-medalhas').innerHTML = Jogo.MISSOES.map((m) => `<div class="medalha${e.medalhas[m.id] ? ' ganha' : ''}" title="${escAttr(m.texto)}"><span>${m.icone}</span><b>${esc(m.nome)}</b>
            <small>${e.medalhas[m.id] ? 'em ' + esc(e.medalhas[m.id].split('-').reverse().join('/')) : esc(m.texto)}</small></div>`).join('');
    },
    comemorar(m) {
        const xp = document.createElement('div'); xp.className = 'xp-voa'; xp.textContent = `+${m.bonus} XP`;
        document.body.appendChild(xp); setTimeout(() => xp.remove(), 1500);
        const el = document.createElement('div'); el.className = 'medalha-pop';
        el.innerHTML = `<span>${m.icone}</span><div><b>Medalha: ${esc(m.nome)}</b><small>${esc(m.texto)}</small></div>`;
        document.body.appendChild(el);
        setTimeout(() => el.classList.add('sai'), 2600); setTimeout(() => el.remove(), 3200);
        if (!window.matchMedia || !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
            const c = document.createElement('div'); c.className = 'confete';
            const cores = ['#a8e156', '#409580', '#085357', '#d4a017', '#1b6064'];
            for (let i = 0; i < 40; i++) {
                const p = document.createElement('i');
                p.style.left = Math.random() * 100 + 'vw'; p.style.background = cores[i % cores.length];
                p.style.animationDelay = Math.random() * 0.5 + 's';
                c.appendChild(p);
            }
            document.body.appendChild(c); setTimeout(() => c.remove(), 2600);
        }
    },

    // ------------------------------------------------------------ navegação e avisos
    rota() {
        let s = (location.hash || '#projeto').slice(1);
        const gravar = s === 'gravar'; // atalho: etapa 4, já no cartão "Gravar no CLP"
        if (gravar) s = 'arquivo';
        if (!SECOES.includes(s)) s = 'projeto';
        SECOES.forEach((x) => { $(`#sec-${x}`).hidden = x !== s; });
        $$('.sidebar-link').forEach((a) => a.classList.toggle('ativo', a.getAttribute('href') === '#' + s));
        if (s === 'lista') this.marcar('lista');
        if (s === 'plantas') { if (!this.pl.ligada) this.usarPlanta(this.pl.def.id); else this.desenharPlanta(); }
        if (s === 'ladder' && this.sim) { this.desenhar(); this.atualizarPainel(); }
        this.menu(false);
        window.scrollTo(0, 0);
        if (gravar) { this.estadoCLP(); $('#card-clp').scrollIntoView({ block: 'start' }); }
    },
    menu(abrir) {
        document.body.classList.toggle('sidebar-aberta', abrir);
        $('.sidebar-toggle').setAttribute('aria-expanded', String(abrir));
    },
    aviso(txt) {
        const el = $('#aviso');
        el.textContent = txt;
        el.classList.add('visivel');
        clearTimeout(this._aviso);
        this._aviso = setTimeout(() => el.classList.remove('visivel'), 4000);
    },
    irPara(d, r, c) {
        location.hash = '#ladder';
        this.cursor = { d, r, c };
        this.escolherFerramenta('SEL');
        const el = $(`.degrau[data-degrau="${d}"]`);
        if (el) el.scrollIntoView({ block: 'center' });
    },

    // ------------------------------------------------------------ eventos
    ligar() {
        window.addEventListener('hashchange', () => this.rota());
        $('.sidebar-toggle').addEventListener('click', () => this.menu(!document.body.classList.contains('sidebar-aberta')));
        $('#clp-ok').addEventListener('change', () => this.estadoCLP());
        $('#arquivo-abrir').addEventListener('change', (ev) => { this.abrirArquivo(ev.target.files[0]); ev.target.value = ''; });

        document.addEventListener('click', (ev) => {
            const t = ev.target;
            const a = t.closest('[data-acao]');
            if (a) {
                const acao = a.dataset.acao;
                const acoes = {
                    'fechar-menu': () => this.menu(false), salvar: () => this.salvarArquivo(), abrir: () => $('#arquivo-abrir').click(),
                    desfazer: () => this.desfazer(), refazer: () => this.refazer(), simular: () => this.simular(),
                    'add-degrau': () => this.mudar(() => { this.p.degraus.push(Ladder.degrauVazio()); this.cursor = { d: this.p.degraus.length - 1, r: 0, c: 0 }; }, 'Degrau novo no fim.'),
                    novo: () => { this.parar(); this.mudar(() => { this.p = Ladder.novoProjeto(); this.cursor = { d: 0, r: 0, c: 0 }; }, 'Programa em branco (↶ volta ao anterior).'); },
                    'exportar-il': () => this.exportarIL(), 'copiar-il': () => this.copiarIL(), imprimir: () => window.print(),
                    'pl-usar': () => this.usarPlanta(a.dataset.planta), 'pl-desligar': () => { this.pl.ligada = false; this.desenharPlanta(); this.aviso('Planta desligada do simulador.'); },
                    'pl-exemplo': () => { this.usarPlanta(this.pl.def.id); this.carregarExemplo(this.pl.def.exemplo, true); },
                    'pl-reiniciar': () => { const f = this.pl.e.falhas; this.pl.e = this.pl.def.novo(); this.pl.e.falhas = f; this.aplicarSensores(); this.desenharPlanta(); },
                    'pl-extra': () => {
                        const msg = this.pl.def.alternar(this.pl.e, a.dataset.extra);
                        if (msg) { this.aviso(msg); return; }
                        this.aplicarSensores(); this.desenharPlanta();
                    },
                    'clp-conectar': () => this.conectarCLP(), 'clp-gravar': () => this.gravarCLP(),
                    'zerar-jogo': () => { this.jogo = Jogo.novoEstado(); Jogo.salvar(this.jogo); this.mostrarJogo(); this.aviso('Progresso do jogo zerado.'); }
                };
                if (acoes[acao]) acoes[acao]();
                return;
            }
            const f = t.closest('[data-ferr]');
            if (f) { this.escolherFerramenta(f.dataset.ferr); return; }
            const cel = t.closest('.celula');
            if (cel) {
                const d = +cel.dataset.d, r = +cel.dataset.r, c = +cel.dataset.c;
                if (this.sim) { // na simulação, clicar num contato X liga/desliga a entrada
                    const x = this.p.degraus[d].linhas[r][c];
                    if (x && x.op && x.op[0] === 'X' && !$('#sim-pulso').checked) this.entradaX(x.op, !Simulador.ler(this.sim, x.op));
                    return;
                }
                this.aplicar(d, r, c);
                return;
            }
            const g = t.closest('[data-deg]');
            if (g) { this.acaoDegrau(g.dataset.deg, +g.dataset.d); return; }
            const ex = t.closest('[data-exemplo]');
            if (ex) { this.carregarExemplo(ex.dataset.exemplo); return; }
            const ir = t.closest('[data-ir]');
            if (ir) { const [d, r, c] = ir.dataset.ir.split(',').map(Number); this.irPara(d, r, c); return; }
            const x = t.closest('[data-x]');
            if (x && !$('#sim-pulso').checked) this.entradaX(x.dataset.x, !Simulador.ler(this.sim, x.dataset.x));
        });

        // entradas como botão de pulso: liga ao apertar, desliga ao soltar
        document.addEventListener('pointerdown', (ev) => {
            const b = ev.target.closest('[data-plx]');
            if (!b || !this.sim) return;
            ev.preventDefault();
            this._segurando = b.dataset.plx;
            this.entradaX(b.dataset.plx, true);
        });
        document.addEventListener('change', (ev) => {
            const f = ev.target.closest('[data-falha]');
            if (f) { this.pl.e.falhas[f.dataset.falha] = f.checked; this.aplicarSensores(); this.desenharPlanta(); }
        });
        const pressionar = (ev, v) => {
            const x = ev.target.closest('[data-x]');
            if (!x || !$('#sim-pulso').checked || !this.sim) return;
            if (v) { this._segurando = x.dataset.x; ev.preventDefault(); }
            this.entradaX(x.dataset.x, v);
        };
        document.addEventListener('pointerdown', (ev) => pressionar(ev, true));
        document.addEventListener('pointerup', () => { if (this._segurando) { this.entradaX(this._segurando, false); this._segurando = null; } });
        document.addEventListener('pointercancel', () => { if (this._segurando) { this.entradaX(this._segurando, false); this._segurando = null; } });

        $('#p-nome').addEventListener('change', (ev) => { const v = ev.target.value.trim() || 'Novo programa'; if (v !== this.p.nome) this.mudar(() => { this.p.nome = v; }); });
        $('#p-desc').addEventListener('change', (ev) => { if (ev.target.value !== this.p.descricao) this.mudar(() => { this.p.descricao = ev.target.value; }); });
        document.addEventListener('change', (ev) => {
            const t = ev.target;
            if (t.dataset.com !== undefined) { const d = +t.dataset.com; if (this.p.degraus[d] && t.value !== this.p.degraus[d].comentario) this.mudar(() => { this.p.degraus[d].comentario = t.value.trim(); }); }
            if (t.dataset.rotulo) {
                const op = t.dataset.rotulo, v = t.value.trim();
                if ((this.p.rotulos[op] || '') !== v) { t.blur(); this.mudar(() => { if (v) this.p.rotulos[op] = v; else delete this.p.rotulos[op]; }); }
            }
            if (t.id === 'f-op' || t.id === 'f-k' || t.id === 'f-rot') {
                if (this.ferr === 'SEL') this.editarSelecionado();
                else if (t.id === 'f-op') { const n = Ladder.normalizar(t.value); if (n) t.value = n; $('#f-rot').value = this.p.rotulos[n] || ''; }
            }
        });
        $('#f-op').addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); ev.target.dispatchEvent(new Event('change', { bubbles: true })); if (this.ferr !== 'SEL') { const { d, r, c } = this.cursor; this.aplicar(d, r, c); } } });

        document.addEventListener('keydown', (ev) => this.teclado(ev));
    },

    teclado(ev) {
        const tag = (ev.target.tagName || '').toLowerCase();
        const digitando = tag === 'input' || tag === 'textarea' || tag === 'select';
        if ((ev.ctrlKey || ev.metaKey) && !digitando) {
            if (ev.key === 'z' || ev.key === 'Z') { ev.preventDefault(); if (ev.shiftKey) this.refazer(); else this.desfazer(); return; }
            if (ev.key === 'y' || ev.key === 'Y') { ev.preventDefault(); this.refazer(); return; }
        }
        if ($('#sec-ladder').hidden) return;
        if (ev.key === 'F3') { ev.preventDefault(); this.simular(); return; }
        if (digitando || this.sim) return;
        const mapa = { F5: 'NA', F6: 'NF', F7: 'OUT', F8: 'TMR', F9: ev.shiftKey ? 'V' : 'H', Escape: 'SEL' };
        if (mapa[ev.key]) { ev.preventDefault(); this.escolherFerramenta(mapa[ev.key]); return; }
        const c = this.cursor, deg = this.p.degraus[c.d];
        const mover = (d, r, col) => { this.cursor = { d, r, c: col }; if (this.ferr === 'SEL') { this.carregarCampos(); this.mostrarCampos(); } this.desenhar(); };
        if (ev.key === 'ArrowRight') { ev.preventDefault(); mover(c.d, c.r, Math.min(NC - 1, c.c + 1)); }
        else if (ev.key === 'ArrowLeft') { ev.preventDefault(); mover(c.d, c.r, Math.max(0, c.c - 1)); }
        else if (ev.key === 'ArrowDown') {
            ev.preventDefault();
            if (c.r < deg.linhas.length - 1) mover(c.d, c.r + 1, c.c); else if (c.d < this.p.degraus.length - 1) mover(c.d + 1, 0, c.c);
        } else if (ev.key === 'ArrowUp') {
            ev.preventDefault();
            if (c.r > 0) mover(c.d, c.r - 1, c.c); else if (c.d > 0) mover(c.d - 1, this.p.degraus[c.d - 1].linhas.length - 1, c.c);
        } else if (ev.key === 'Delete' || ev.key === 'Backspace') {
            ev.preventDefault();
            if (deg.linhas[c.r][c.c]) this.mudar(() => { deg.linhas[c.r][c.c] = null; });
        } else if (ev.key === 'Enter' && this.ferr !== 'SEL') { ev.preventDefault(); this.aplicar(c.d, c.r, c.c); }
    }
};

document.addEventListener('DOMContentLoaded', () => App.iniciar());
