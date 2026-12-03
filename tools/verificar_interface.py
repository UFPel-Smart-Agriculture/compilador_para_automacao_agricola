# © 2026 Editor Ladder — Marlon Soares Sigales e Ádamo de Sousa Araújo. Todos os direitos reservados; copiar, reproduzir ou alterar exige autorização dos autores (ver LICENSE).
#
# Teste da interface com Playwright: todas as etapas, edição, simulação, arquivos e as 4 larguras de tela
# (360, 768, 1024, 1920 px) sem estouro horizontal e sem erro no console.
# Uso: python3 tools/verificar_interface.py   (precisa de: pip install playwright && playwright install chromium)

import json, os, sys, tempfile
from playwright.sync_api import sync_playwright

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
URL = 'file://' + os.path.join(RAIZ, 'index.html')
SECOES = ['projeto', 'ladder', 'lista', 'arquivo', 'missoes', 'ajuda']
falhas = []

def checar(cond, msg):
    print(('✔ ' if cond else '✘ ') + msg)
    if not cond: falhas.append(msg)

def il(pg):
    return pg.eval_on_selector_all('#tab-il tbody tr:not(.il-degrau)', 'rs => rs.map(r => [...r.cells].slice(1,4).map(c => c.textContent).join(" ").trim())')

def celula(pg, d, r, c):
    pg.click(f'.celula[data-d="{d}"][data-r="{r}"][data-c="{c}"]', force=True)

with sync_playwright() as p:
    nav = p.chromium.launch()
    erros = []
    ctx = nav.new_context(viewport={'width': 1280, 'height': 900}, accept_downloads=True)
    pg = ctx.new_page()
    pg.on('console', lambda m: erros.append(m.text) if m.type == 'error' else None)
    pg.on('pageerror', lambda e: erros.append(str(e)))
    pg.goto(URL)
    pg.wait_for_timeout(300)

    # pré-preenchido com o exemplo do selo
    pg.goto(URL + '#lista'); pg.wait_for_timeout(200)
    checar(il(pg)[:4] == ['LD X000', 'OR Y000', 'ANI X001', 'OUT Y000'], 'abre com o exemplo do selo pronto')

    # programa em branco e desenho de um selo à mão
    pg.goto(URL + '#projeto'); pg.click('[data-acao="novo"]')
    pg.goto(URL + '#ladder'); pg.wait_for_timeout(100)
    pg.click('[data-ferr="NA"]'); pg.fill('#f-op', 'x0'); celula(pg, 0, 0, 0)
    pg.click('[data-ferr="NF"]'); pg.fill('#f-op', 'X1'); pg.fill('#f-rot', 'Botão desliga'); celula(pg, 0, 0, 1)
    pg.click('[data-ferr="OUT"]'); pg.fill('#f-op', 'Y0'); celula(pg, 0, 0, 4)
    pg.click('[data-ferr="V"]'); celula(pg, 0, 0, 0)
    pg.click('[data-ferr="NA"]'); pg.fill('#f-op', 'Y0'); celula(pg, 0, 1, 0)
    pg.goto(URL + '#lista'); pg.wait_for_timeout(100)
    checar(il(pg) == ['LD X000', 'OR Y000', 'ANI X001', 'OUT Y000', 'END'], 'selo desenhado à mão gera a lista certa: ' + str(il(pg)))
    checar(pg.inner_text('#tab-il').count('Botão desliga') >= 1, 'rótulo digitado aparece na lista')

    # erro: contato na coluna de saída e operando inválido
    pg.goto(URL + '#ladder'); pg.click('[data-ferr="NA"]'); pg.fill('#f-op', 'X9'); celula(pg, 0, 0, 2)
    checar('inválido' in pg.inner_text('#aviso'), 'X9 é recusado com aviso')
    # desfazer e refazer
    pg.click('[data-ferr="DEL"]'); celula(pg, 0, 1, 0)
    pg.goto(URL + '#lista'); checar(il(pg) == ['LD X000', 'ANI X001', 'OUT Y000', 'END'], 'apagar o contato do selo')
    pg.click('#btn-desfazer'); checar(il(pg)[1] == 'OR Y000', 'desfazer volta o contato')
    pg.click('#btn-refazer'); checar(il(pg)[1] == 'ANI X001', 'refazer apaga de novo')
    pg.click('#btn-desfazer')

    # simulação com botão de pulso
    pg.goto(URL + '#ladder'); pg.check('#sim-pulso'); pg.click('#btn-simular'); pg.wait_for_timeout(150)
    pg.dispatch_event('[data-x="X000"]', 'pointerdown'); pg.wait_for_timeout(150)
    pg.dispatch_event('[data-x="X000"]', 'pointerup'); pg.wait_for_timeout(250)
    checar(pg.get_attribute('[data-lamp="Y000"]', 'class').find('on') >= 0, 'simulação: Y000 fica ligado pelo selo')
    checar(pg.is_disabled('[data-ferr="NA"]'), 'simulação trava a edição')
    pg.click('#btn-simular'); pg.wait_for_timeout(100)
    checar(not pg.is_disabled('[data-ferr="NA"]'), 'parar volta à edição')

    # todos os exemplos carregam e simulam sem erro
    for ex in pg.eval_on_selector_all('[data-exemplo]', 'b => b.map(x => x.dataset.exemplo)'):
        pg.goto(URL + '#projeto'); pg.click(f'[data-exemplo="{ex}"]'); pg.wait_for_timeout(100)
        pg.click('#btn-simular'); pg.wait_for_timeout(250); pg.click('#btn-simular')
        checar('sem erros' in pg.inner_text('#mensagens'), f'exemplo {ex} sem erros')

    # salvar e abrir (inclusive arquivo antigo, sem versão)
    pg.goto(URL + '#arquivo')
    with pg.expect_download() as dl: pg.click('#sec-arquivo [data-acao="salvar"]')
    caminho = dl.value.path(); dados = json.load(open(caminho, encoding='utf-8'))
    checar(dados.get('app') == 'editor-ladder' and dados.get('versao') == 1, 'arquivo salvo tem nome do app e versão')
    with pg.expect_download() as dl2: pg.click('[data-acao="exportar-il"]')
    checar('LD' in open(dl2.value.path(), encoding='utf-8').read(), 'lista exportada em .txt')
    antigo = os.path.join(tempfile.mkdtemp(), 'antigo.json')
    json.dump({'nome': 'Arquivo antigo', 'degraus': [{'linhas': [[{'t': 'NA', 'op': 'X2'}, {'t': 'H'}, {'t': 'H'}, {'t': 'H'}, {'t': 'H'}, {'t': 'H'}, {'t': 'H'}, {'t': 'H'}, {'t': 'OUT', 'op': 'Y5'}]]}]}, open(antigo, 'w'))
    pg.set_input_files('#arquivo-abrir', antigo); pg.wait_for_timeout(200)
    pg.goto(URL + '#lista'); checar(il(pg) == ['LD X002', 'OUT Y005', 'END'], 'abre arquivo antigo (sem versão)')
    ruim = os.path.join(tempfile.mkdtemp(), 'ruim.json'); open(ruim, 'w').write('{ isto não é json')
    pg.set_input_files('#arquivo-abrir', ruim); pg.wait_for_timeout(200)
    checar('não é um projeto' in pg.inner_text('#aviso'), 'arquivo estragado é recusado com aviso')

    # recarregar mantém o projeto
    pg.reload(); pg.wait_for_timeout(200)
    checar(pg.inner_text('#topo-projeto') == 'Arquivo antigo', 'projeto continua depois de recarregar a página')

    # 4 larguras, todas as etapas: nada estoura na horizontal
    for larg in [360, 768, 1024, 1920]:
        pg.set_viewport_size({'width': larg, 'height': 900})
        pg.goto(URL + '#projeto'); pg.click('[data-exemplo="semaforo"]'); pg.wait_for_timeout(100)
        for s in SECOES:
            pg.goto(URL + '#' + s); pg.wait_for_timeout(80)
            sw = pg.evaluate('document.documentElement.scrollWidth')
            checar(sw <= larg, f'{larg}px #{s}: sem estouro (scrollWidth={sw})')
        pg.goto(URL + '#ladder'); pg.click('#btn-simular'); pg.wait_for_timeout(200)
        pg.screenshot(path=f'/tmp/ladder-{larg}.png', full_page=False)
        sw = pg.evaluate('document.documentElement.scrollWidth')
        checar(sw <= larg, f'{larg}px simulação: sem estouro (scrollWidth={sw})')
        pg.click('#btn-simular')

    checar(not erros, 'console sem erros: ' + '; '.join(erros[:3]))
    nav.close()

print(f'\n{len(falhas)} falha(s).')
sys.exit(1 if falhas else 0)
