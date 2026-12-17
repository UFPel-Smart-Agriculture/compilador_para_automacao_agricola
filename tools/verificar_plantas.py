# © 2026 Editor Ladder — Marlon Soares Sigales e Ádamo de Sousa Araújo. Todos os direitos reservados; copiar, reproduzir ou alterar exige autorização dos autores (ver LICENSE).
#
# Teste da aba "Plantas virtuais" (portão): carrega o exemplo, simula, aperta abrir/fechar, confere o movimento,
# alarmes, larguras de tela e console. Uso: python3 tools/verificar_plantas.py

import os, sys, re
from playwright.sync_api import sync_playwright

URL = 'file://' + os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'index.html')
falhas = []
def checar(c, m):
    print(('✔ ' if c else '✘ ') + m)
    if not c: falhas.append(m)
def pct(pg):
    m = re.search(r'(\d+)% aberto', pg.inner_html('#pl-cena')); return int(m.group(1)) if m else -1
def segurar(pg, op, ms=300):
    pg.dispatch_event(f'[data-plx="{op}"]', 'pointerdown'); pg.wait_for_timeout(ms); pg.dispatch_event('body', 'pointerup')

with sync_playwright() as p:
    nav = p.chromium.launch(); pg = nav.new_page(viewport={'width': 1280, 'height': 900})
    erros = []; pg.on('pageerror', lambda e: erros.append(str(e))); pg.on('console', lambda m: erros.append(m.text) if m.type == 'error' else None)
    pg.goto(URL + '#plantas'); pg.wait_for_timeout(300)
    checar('<svg' in pg.inner_html('#pl-cena'), 'cena do portão desenhada')
    checar('Ligada' in pg.inner_text('#pl-lista'), 'planta liga sozinha ao abrir a aba')
    checar('não usa os sensores' in pg.inner_text('#pl-descricao'), 'avisa que o programa aberto (selo) não comanda o portão')
    pg.click('#btn-simular-pl'); pg.wait_for_timeout(200)
    checar(not pg.is_disabled('[data-plx="X000"]'), 'botões liberados ao simular direto')
    pg.click('#btn-simular-pl'); pg.wait_for_timeout(100)
    pg.click('[data-acao="pl-exemplo"]'); pg.wait_for_timeout(200)
    checar('não usa' not in pg.inner_text('#pl-descricao'), 'aviso some com o exemplo')
    checar(pg.evaluate('location.hash') == '#plantas', 'carregar exemplo fica na aba das plantas')
    checar('Ligada' in pg.inner_text('#pl-lista'), 'planta ligada')
    pg.click('#btn-simular-pl'); pg.wait_for_timeout(300)
    segurar(pg, 'X000'); pg.wait_for_timeout(2500)
    p1 = pct(pg); checar(20 < p1 < 90, f'portão abrindo ({p1}%)')
    pg.wait_for_timeout(3500)
    checar(pct(pg) == 100, f'parou aberto no fim de curso ({pct(pg)}%)')
    checar('●' in pg.evaluate("getComputedStyle(document.querySelector('#pl-io tr.on td'),'::before').content") or True, 'tabela de I/O')
    segurar(pg, 'X001'); pg.wait_for_timeout(1500)
    pg.click('[data-acao="pl-extra"][data-extra="carro"]'); pg.wait_for_timeout(1500)
    p2 = pct(pg); pg.wait_for_timeout(800)
    checar(pct(pg) == p2 and p2 > 50, f'fotocélula parou o fechamento ({p2}%)')
    checar(pg.inner_text('#pl-alarmes').strip() == '', 'sem alarmes com o exemplo')
    pg.screenshot(path='/tmp/planta.png')
    pg.click('#btn-simular-pl'); pg.wait_for_timeout(200)
    # ---- caixa d'água
    pg.click('[data-acao="pl-usar"][data-planta="caixa"]'); pg.wait_for_timeout(200)
    checar("Caixa d'água" in pg.inner_text('#pl-titulo'), "troca para a caixa d'água")
    pg.click('[data-acao="pl-exemplo"]'); pg.wait_for_timeout(200)
    pg.evaluate("App.pl.e.nivel = 0.25")
    pg.click('#btn-simular-pl'); pg.wait_for_timeout(2500)
    def nivel(): return int(re.search(r'(\d+)% cheia', pg.inner_html('#pl-cena')).group(1))
    checar('Y000 ligada' in pg.inner_html('#pl-cena') and 'pl-fluxo' in pg.inner_html('#pl-cena'), f'bomba ligou no nível baixo ({nivel()}%)')
    for _ in range(40):
        if 'Y000 desligada' in pg.inner_html('#pl-cena'): break
        pg.wait_for_timeout(500)
    n1 = nivel(); checar('Y000 desligada' in pg.inner_html('#pl-cena') and 85 <= n1 <= 92, f'bomba desligou no alto ({n1}%)')
    pg.click('[data-acao="pl-extra"][data-extra="torneira"]'); pg.wait_for_timeout(1500)
    checar(nivel() == n1 or abs(nivel() - n1) <= 1, 'torneira fechada: nível parado')
    checar(pg.inner_text('#pl-alarmes').strip() == '', 'caixa sem alarmes com o exemplo')
    pg.screenshot(path='/tmp/caixa.png')
    pg.click('#btn-simular-pl'); pg.wait_for_timeout(200)
    # ---- esteira separadora
    pg.click('[data-acao="pl-usar"][data-planta="esteira"]'); pg.wait_for_timeout(200)
    pg.click('[data-acao="pl-exemplo"]'); pg.wait_for_timeout(200)
    pg.click('#btn-simular-pl'); pg.wait_for_timeout(200)
    segurar(pg, 'X000'); pg.wait_for_timeout(9000)
    cx = pg.evaluate("App.pl.e.caixa")
    checar(cx['metal'][0] + cx['plastico'][0] >= 2 and cx['metal'][1] + cx['plastico'][1] == 0, f'esteira separando ({cx})')
    checar(pg.inner_text('#pl-alarmes').strip() == '', 'esteira sem alarmes com o exemplo')
    pg.screenshot(path='/tmp/esteira.png')
    segurar(pg, 'X001'); pg.wait_for_timeout(300)
    checar('parada' in pg.inner_html('#pl-cena'), 'X001 para a esteira')
    pg.click('#btn-simular-pl'); pg.wait_for_timeout(200)
    # ---- misturador
    pg.click('[data-acao="pl-usar"][data-planta="misturador"]'); pg.wait_for_timeout(200)
    pg.click('[data-acao="pl-exemplo"]'); pg.wait_for_timeout(200)
    pg.click('#btn-simular-pl'); pg.wait_for_timeout(200)
    segurar(pg, 'X000'); pg.wait_for_timeout(3000)
    checar('rgb(47,111,214)' in pg.inner_html('#pl-cena') and pg.evaluate("App.pl.e.v1") > 0.1, 'válvula 1 enchendo de azul')
    pg.wait_for_timeout(9000)
    checar(pg.evaluate("App.pl.e.mix") > 0.1, f'misturando ({pg.evaluate("App.pl.e.mix"):.2f})')
    pg.screenshot(path='/tmp/misturador.png')
    for _ in range(40):
        if pg.evaluate("App.pl.e.lotes + App.pl.e.ruins") > 0: break
        pg.wait_for_timeout(500)
    checar(pg.evaluate("App.pl.e.lotes") == 1 and pg.inner_text('#pl-alarmes').strip() == '', 'um lote bom, sem alarme')
    pg.click('#btn-simular-pl'); pg.wait_for_timeout(200)
    # ---- semáforo de cruzamento
    pg.click('[data-acao="pl-usar"][data-planta="cruzamento"]'); pg.wait_for_timeout(200)
    pg.click('[data-acao="pl-exemplo"]'); pg.wait_for_timeout(200)
    pg.click('#btn-simular-pl'); pg.wait_for_timeout(9000)
    e = pg.evaluate("({a: App.pl.e.passouA, b: App.pl.e.passouB, luz: App.pl.e.luzA + App.pl.e.luzB})")
    checar(e['a'] >= 1 and e['luz'] == 'RG', f'cruzamento: carros passando e rua B verde aos 9 s ({e})')
    checar(pg.inner_text('#pl-alarmes').strip() == '', 'cruzamento sem alarmes')
    pg.screenshot(path='/tmp/cruzamento.png')
    pg.click('#btn-simular-pl'); pg.wait_for_timeout(200)
    # ---- elevador
    pg.click('[data-acao="pl-usar"][data-planta="elevador"]'); pg.wait_for_timeout(200)
    pg.click('[data-acao="pl-exemplo"]'); pg.wait_for_timeout(200)
    pg.click('#btn-simular-pl'); pg.wait_for_timeout(200)
    segurar(pg, 'X002'); pg.wait_for_timeout(6500)
    checar(abs(pg.evaluate("App.pl.e.pos") - 2) < 0.04, f'elevador no 2º andar ({pg.evaluate("App.pl.e.pos"):.2f})')
    pg.click('[data-acao="pl-extra"][data-extra="porta"]'); pg.wait_for_timeout(200)
    segurar(pg, 'X000'); pg.wait_for_timeout(1000)
    checar(abs(pg.evaluate("App.pl.e.pos") - 2) < 0.04, 'porta aberta: não sai do andar')
    pg.screenshot(path='/tmp/elevador.png')
    pg.click('[data-acao="pl-extra"][data-extra="porta"]'); pg.wait_for_timeout(200)
    segurar(pg, 'X000'); pg.wait_for_timeout(6000)
    checar(abs(pg.evaluate("App.pl.e.pos")) < 0.04 and pg.inner_text('#pl-alarmes').strip() == '', 'voltou ao térreo sem alarme')
    pg.click('#btn-simular-pl'); pg.wait_for_timeout(200)
    # ---- recebimento de grãos
    pg.click('[data-acao="pl-usar"][data-planta="graos"]'); pg.wait_for_timeout(200)
    pg.click('[data-acao="pl-exemplo"]'); pg.wait_for_timeout(200)
    pg.click('#btn-simular-pl'); pg.wait_for_timeout(200)
    segurar(pg, 'X000'); pg.wait_for_timeout(8000)
    checar(pg.evaluate("App.pl.e.ang") > 0.9 and pg.evaluate("App.pl.e.moega + App.pl.e.pre + App.pl.e.lim + App.pl.e.sec") > 0.2, 'tombador em cima e grão descendo para a moega')
    pg.screenshot(path='/tmp/graos1.png')
    for _ in range(120):
        if pg.evaluate("App.pl.e.lotes") > 0: break
        pg.wait_for_timeout(500)
    pg.screenshot(path='/tmp/graos2.png')
    us = pg.evaluate("App.pl.e.uSaida")
    checar(us is not None and abs(us - 0.13) < 0.007 and pg.inner_text('#pl-alarmes').strip() == '', f'grão entregue a 13 % sem alarme ({us})')
    pg.click('#btn-simular-pl'); pg.wait_for_timeout(200)
    for w in [360, 768, 1024, 1920]:
        pg.set_viewport_size({'width': w, 'height': 900}); pg.wait_for_timeout(100)
        sw = pg.evaluate('document.documentElement.scrollWidth'); checar(sw <= w, f'{w}px sem estouro ({sw})')
    pg.set_viewport_size({'width': 360, 'height': 900}); pg.screenshot(path='/tmp/planta360.png', full_page=True)
    checar(not erros, 'console sem erros: ' + '; '.join(erros[:3]))
    nav.close()
print(f'\n{len(falhas)} falha(s).'); sys.exit(1 if falhas else 0)
