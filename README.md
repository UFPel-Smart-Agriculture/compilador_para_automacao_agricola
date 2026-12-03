<!-- © 2026 Editor Ladder — Marlon Soares Sigales e Ádamo de Sousa Araújo. Todos os direitos reservados; copiar, reproduzir ou alterar exige autorização dos autores (ver LICENSE). -->
# Editor Ladder

Editor e simulador de diagrama ladder para o ensino de CLP em escolas e na universidade, com lista de instruções
compatível com a família FX3U. Roda no navegador, sem instalar nada (HTML + CSS + JavaScript puro, GitHub Pages).

- App: https://ufpel-smart-agriculture.github.io/compilador_para_automacao_agricola/
- Código: https://github.com/UFPel-Smart-Agriculture/compilador_para_automacao_agricola

## O que faz (fase 1)
- **Desenho em ladder**: contatos NA, NF, de subida e de descida; fio; ligação vertical (ramos em paralelo); bobina,
  SET, RST, PLS, PLF, temporizador (T0–T245) e contador (C0–C199). Comentário por degrau e rótulo por dispositivo.
- **Lista de instruções** gerada do desenho (LD, AND, OR, ANB, ORB, MPS/MRD/MPP, OUT, SET, RST, PLS, PLF, END),
  com número de passo como no manual da família.
- **Simulação**: executa a própria lista de instruções, varredura por varredura. Entradas X por clique (chave ou botão
  de pulso), saídas Y como lâmpadas, temporizadores e contadores com valor corrente, fluxo de energia no desenho.
  Relés especiais M8000, M8002 e M8013.
- **Arquivos**: o projeto fica salvo no navegador; salvar/abrir em `.json` (com nome do app e versão, aceita arquivos
  antigos); exportar a lista em `.txt`; imprimir ladder e lista.
- **Exemplos prontos**: partida com selo, SET/RST, liga com atraso, pisca-pisca, contador de peças, semáforo.
- **Missões e medalhas** (mesmo padrão do Apoio à Escrita de Patentes).
- Atalhos de teclado: F5 NA, F6 NF, F7 bobina, F8 temporizador, F9 fio, Shift+F9 vertical, F3 simular, Ctrl+Z/Y.

## Fases seguintes (ver todoQA.txt)
- Fase 2: tradução da lista de instruções para o código binário que o CLP guarda.
- Fase 3: gravação e leitura direta no CLP pelo cabo de programação (Web Serial API, Chrome/Edge).

## Estrutura
```
index.html          página única, etapas no menu lateral
css/style.css       identidade visual da Central de Aplicativos + partes do editor
js/ladder.js        modelo, validação e tradução ladder → lista de instruções (puro, testável no Node)
js/simulador.js     interpretador da lista de instruções (puro)
js/exemplos.js      exemplos prontos
js/jogo.js          missões, medalhas e níveis
js/editor.js        desenho dos degraus em SVG
js/app.js           interface: edição, simulação, arquivos, navegação
tests/              node tests/testes.js  ou  tests/testes.html
tools/verificar_interface.py   Playwright: etapas, edição, simulação, arquivos, 360/768/1024/1920 px
```

## Testes
```
node tests/testes.js
python3 tools/verificar_interface.py
```

## Aviso
Aplicativo independente, sem ligação com a Mitsubishi Electric. "MELSEC" e "FX3U" são marcas do seu dono.

© 2026 Marlon Soares Sigales e Ádamo de Sousa Araújo — Inova Agro UFPel EMBRAPII. Todos os direitos reservados (ver LICENSE).
