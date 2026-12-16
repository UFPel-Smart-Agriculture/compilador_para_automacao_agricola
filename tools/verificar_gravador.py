# © 2026 Editor Ladder — Marlon Soares Sigales e Ádamo de Sousa Araújo. Todos os direitos reservados; copiar, reproduzir ou alterar exige autorização dos autores (ver LICENSE).
#
# Teste da tela "Gravar no CLP" com uma porta serial falsa (o navegador acha que há um FX3U no cabo).
# Uso: python3 tools/verificar_gravador.py

import os, sys
from playwright.sync_api import sync_playwright

URL = 'file://' + os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'index.html') + '#arquivo'
FALSO = r"""
(() => {
  const run = () => window.__clpRun || '0';
  let fila = []; window.__gravado = null;
  const resp = (c) => { const b = [...c].map(x => x.charCodeAt(0)).concat(3); const s = (b.reduce((a, x) => a + x, 0) & 255).toString(16).toUpperCase().padStart(2, '0'); fila.push(2, ...b, ...[...s].map(x => x.charCodeAt(0))); };
  const porta = {
    async open() {},
    async close() {},
    readable: { getReader() { let fim = false; return { async read() { while (!fila.length) { if (fim) return { done: true }; await new Promise(r => setTimeout(r, 2)); } const v = new Uint8Array(fila); fila = []; return { value: v, done: false }; }, async cancel() { fim = true; }, releaseLock() {} }; } },
    writable: { getWriter() { return { async write(b) {
        b = [...b];
        if (b.length === 1 && b[0] === 5) { fila.push(6); return; }
        const c = String.fromCharCode(...b.slice(1, b.indexOf(3)));
        if (c === '00E0202') resp('B15E'); else if (c === 'E01800002') resp('1000'); else if (c === 'F50100060') resp(run());
        else if (c.startsWith('E11805CFE')) { window.__gravado = c.slice(9); fila.push(6); }
        else if (c.startsWith('E01805C')) resp(window.__gravado.slice(0, 2 * parseInt(c.slice(7, 9), 16)));
        else fila.push(6);
      }, releaseLock() {} }; } }
  };
  Object.defineProperty(navigator, 'serial', { value: { requestPort: async () => porta } });
})();
"""
falhas = []
def checar(c, m):
    print(('✔ ' if c else '✘ ') + m)
    if not c: falhas.append(m)

with sync_playwright() as p:
    nav = p.chromium.launch(); pg = nav.new_page(viewport={'width': 1280, 'height': 900})
    erros = []; pg.on('pageerror', lambda e: erros.append(str(e))); pg.on('console', lambda m: erros.append(m.text) if m.type == 'error' else None)
    pg.add_init_script(FALSO)
    pg.goto(URL.replace('#arquivo', '#projeto')); pg.wait_for_timeout(200)
    pg.click('[data-exemplo="pisca"]'); pg.wait_for_timeout(100)
    pg.goto(URL); pg.wait_for_timeout(200)
    checar(pg.is_disabled('#btn-clp-gravar'), 'gravar começa desabilitado')
    checar('Verifique o CLP' in pg.inner_text('#clp-estado'), 'pede verificação antes')
    # RUN: recusa
    pg.evaluate("window.__clpRun = '1'"); pg.click('#btn-clp-conectar'); pg.wait_for_timeout(700)
    pg.check('#clp-ok'); pg.wait_for_timeout(50)
    checar('RUN' in pg.inner_text('#clp-estado') and pg.is_disabled('#btn-clp-gravar'), 'CLP em RUN bloqueia a gravação')
    # STOP: grava
    pg.evaluate("window.__clpRun = '0'"); pg.click('#btn-clp-conectar'); pg.wait_for_timeout(700)
    checar('FX3U, versão 2.41' in pg.inner_text('#clp-info'), 'mostra modelo e versão')
    checar(not pg.is_disabled('#btn-clp-gravar'), 'com STOP + confirmação, libera gravar: ' + pg.inner_text('#clp-estado'))
    if falhas: print(pg.inner_text('#clp-log')); sys.exit(1)
    pg.click('#btn-clp-gravar'); pg.wait_for_timeout(800)
    log = pg.inner_text('#clp-log')
    checar('Gravado e conferido' in log, 'grava e confere: ' + log.splitlines()[-1] if log else 'sem log')
    gr = pg.evaluate('window.__gravado') or ''
    checar(gr.startswith('0024'), 'bytes gravados começam pelo programa do exemplo (LD X000 = 00 24): ' + gr[:24])
    checar(pg.is_disabled('#btn-clp-gravar') and not pg.is_checked('#clp-ok'), 'depois de gravar, pede nova verificação e confirmação')
    for w in [360, 768, 1024, 1920]:
        pg.set_viewport_size({'width': w, 'height': 900}); pg.wait_for_timeout(80)
        sw = pg.evaluate('document.documentElement.scrollWidth'); checar(sw <= w, f'{w}px sem estouro ({sw})')
    pg.screenshot(path='/tmp/clp.png', full_page=True)
    checar(not erros, 'console sem erros: ' + '; '.join(erros[:3]))
    nav.close()
print(f'\n{len(falhas)} falha(s).'); sys.exit(1 if falhas else 0)
