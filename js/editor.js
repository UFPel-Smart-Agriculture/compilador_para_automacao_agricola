/**
 * © 2026 Editor Ladder — Marlon Soares Sigales e Ádamo de Sousa Araújo. Todos os direitos reservados; copiar, reproduzir ou alterar exige autorização dos autores (ver LICENSE).
 *
 * Desenho do diagrama ladder em SVG (um SVG por degrau). Só monta o texto do SVG; os cliques são tratados em js/app.js
 * pelos atributos data-d (degrau), data-r (linha) e data-c (coluna) de cada célula.
 */

'use strict';

const Editor = (() => {
    const W = 86, H = 60, X0 = 26, TOPO = 4;
    const NC = Ladder.NC;
    const escX = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const curto = (t, n) => { t = String(t || ''); return t.length > n ? t.slice(0, n - 1) + '…' : t; };

    const largura = () => X0 + NC * W + 12;

    function linha(x1, y1, x2, y2, on) { return `<line class="fio${on ? ' on' : ''}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`; }

    /** Desenho de um contato entre x e x+W na altura y (meio da linha). */
    function contato(cel, x, y, est) {
        const m = x + W / 2, a = 11, on1 = est && est.ent, on2 = est && est.ent && est.passa;
        let s = linha(x, y, m - a, y, on1) + linha(m + a, y, x + W, y, on2);
        if (est && est.passa) s += `<rect class="fecha" x="${m - a}" y="${y - 11}" width="${2 * a}" height="22"/>`;
        s += linha(m - a, y - 12, m - a, y + 12, on1) + linha(m + a, y - 12, m + a, y + 12, on2);
        if (cel.t === 'NF') s += linha(m - a - 3, y + 11, m + a + 3, y - 11, false);
        if (cel.t === 'P') s += `<text x="${m}" y="${y + 5}" text-anchor="middle" class="op">↑</text>`;
        if (cel.t === 'F') s += `<text x="${m}" y="${y + 5}" text-anchor="middle" class="op">↓</text>`;
        return s;
    }

    /** Desenho de uma saída na última coluna. */
    function saida(cel, x, y, est, valor) {
        const on = est && est.ent, m = x + W / 2;
        let s = '';
        if (cel.t === 'OUT') {
            s += linha(x, y, m - 13, y, on) + linha(m + 13, y, x + W, y, false);
            s += `<path class="fio${on ? ' on' : ''}" d="M ${m - 7} ${y - 13} Q ${m - 16} ${y} ${m - 7} ${y + 13}"/>`;
            s += `<path class="fio${on ? ' on' : ''}" d="M ${m + 7} ${y - 13} Q ${m + 16} ${y} ${m + 7} ${y + 13}"/>`;
            if (est && est.ativa) s += `<ellipse class="bobina-on" cx="${m}" cy="${y}" rx="9" ry="11"/>`;
        } else {
            const x1 = x + 5, x2 = x + W - 5;
            s += linha(x, y, x1, y, on) + linha(x2, y, x + W, y, false);
            s += `<rect class="${est && est.ativa ? 'bobina-on' : ''}" x="${x1}" y="${y - 12}" width="${x2 - x1}" height="24" rx="3" fill="${est && est.ativa ? '' : '#fff'}" stroke="${on ? '#1f9d55' : '#2c3a3a'}" stroke-width="${on ? 3 : 1.6}"/>`;
            const txt = cel.t === 'TMR' || cel.t === 'CNT' ? `${cel.op} K${cel.k}` : `${cel.t} ${cel.op}`;
            s += `<text x="${x + W / 2}" y="${y + 4}" text-anchor="middle" class="op">${escX(curto(txt, 11))}</text>`;
        }
        if (valor != null) s += `<text x="${x + W - 4}" y="${y - 16}" text-anchor="end" class="val">=${valor}</text>`;
        return s;
    }

    /**
     * Monta o SVG de um degrau.
     * opt: { di, cursor: {d,r,c}, erros: Set('r,c'), rotulos, fluxo: {'r,c': {ent, passa}} | null, ativa(op), valor(op), editando }
     */
    function degrauSVG(deg, opt) {
        const R = deg.linhas.length, alt = TOPO * 2 + R * H, larg = largura();
        const f = opt.fluxo, sim = !!f;
        const est = (r, c) => (f ? f[`${r},${c}`] : null);
        let s = `<svg class="ladder-svg" width="${larg}" height="${alt}" viewBox="0 0 ${larg} ${alt}" role="img" aria-label="Degrau ${opt.di + 1}">`;
        s += `<line class="trilho${sim ? ' on' : ''}" x1="${X0}" y1="${TOPO}" x2="${X0}" y2="${alt - TOPO}"/>`;
        s += `<line class="trilho" x1="${X0 + NC * W}" y1="${TOPO}" x2="${X0 + NC * W}" y2="${alt - TOPO}"/>`;
        for (let r = 0; r < R; r++) {
            const y0 = TOPO + r * H, ym = y0 + H / 2 + 2;
            for (let c = 0; c < NC; c++) {
                const x = X0 + c * W, cel = deg.linhas[r][c];
                const e = est(r, c);
                if (!cel) {
                    if (!sim) s += `<rect class="vazia" x="${x + 3}" y="${y0 + 3}" width="${W - 6}" height="${H - 6}" rx="4"/>`;
                } else if (cel.t === 'H') {
                    s += linha(x, ym, x + W, ym, e && e.ent);
                } else if (c < NC - 1) {
                    s += contato(cel, x, ym, e);
                    s += `<text x="${x + W / 2}" y="${y0 + 13}" text-anchor="middle" class="op">${escX(curto(cel.op, 9))}</text>`;
                } else {
                    const ativa = sim && opt.ativa ? opt.ativa(cel.op) : false;
                    const valor = sim && opt.valor && (cel.t === 'TMR' || cel.t === 'CNT') ? opt.valor(cel.op) : null;
                    s += saida(cel, x, ym, e ? Object.assign({ ativa }, e) : (sim ? { ativa } : null), valor);
                    if (cel.t === 'OUT') s += `<text x="${x + W / 2}" y="${y0 + 13}" text-anchor="middle" class="op">${escX(cel.op)}</text>`;
                }
                if (cel && cel.op && opt.rotulos && opt.rotulos[cel.op]) s += `<text x="${x + W / 2}" y="${y0 + H - 5}" text-anchor="middle" class="rot">${escX(curto(opt.rotulos[cel.op], 15))}</text>`;
                if (sim && cel && c < NC - 1 && cel.op && opt.valor && /^[TC]/.test(cel.op)) {
                    const v = opt.valor(cel.op);
                    if (v) s += `<text x="${x + W - 3}" y="${y0 + 13}" text-anchor="end" class="val">${v}</text>`;
                }
                if (opt.erros && opt.erros.has(`${r},${c}`)) s += `<rect class="erro" x="${x + 2}" y="${y0 + 2}" width="${W - 4}" height="${H - 4}" rx="4"/>`;
            }
            // ligações verticais (lado direito da célula c até a linha de baixo)
            for (let c = 0; c < NC - 1 && r < R - 1; c++) {
                if (!deg.v[r][c]) continue;
                const xv = X0 + (c + 1) * W;
                const o = (rr, cc) => { const k = est(rr, cc); return !!(k && k.ent && k.passa); };
                const i = (rr, cc) => { const k = est(rr, cc); return !!(k && k.ent); };
                const on = sim && (o(r, c) || o(r + 1, c) || i(r, c + 1) || i(r + 1, c + 1));
                s += linha(xv, ym, xv, ym + H, on);
            }
        }
        // cursor e áreas de clique (por cima de tudo)
        for (let r = 0; r < R; r++) for (let c = 0; c < NC; c++) {
            const x = X0 + c * W, y0 = TOPO + r * H;
            const cel = deg.linhas[r][c];
            const tip = cel ? (cel.t === 'H' ? 'Fio' : `${Ladder.NOMES[cel.t]}: ${cel.op}${cel.k ? ' K' + cel.k : ''}`) : (c === NC - 1 ? 'Coluna de saídas (bobinas)' : 'Célula vazia');
            if (opt.cursor && opt.cursor.d === opt.di && opt.cursor.r === r && opt.cursor.c === c && !sim) s += `<rect class="cursor" x="${x + 1.5}" y="${y0 + 1.5}" width="${W - 3}" height="${H - 3}" rx="4"/>`;
            s += `<rect class="celula" data-d="${opt.di}" data-r="${r}" data-c="${c}" x="${x}" y="${y0}" width="${W}" height="${H}"><title>${escX(tip)} (linha ${r + 1}, coluna ${c + 1})</title></rect>`;
        }
        return s + '</svg>';
    }

    return { W, H, X0, largura, degrauSVG };
})();
