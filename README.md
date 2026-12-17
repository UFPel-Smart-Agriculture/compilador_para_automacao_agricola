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
- **Plantas virtuais**: o programa comanda uma máquina animada — portão elétrico (motor, fins de curso, fotocélula,
  sinaleiro) caixa d'água (bomba, boias de nível alto e baixo, torneira) esteira separadora de peças metálicas e não
  metálicas (sensores indutivo e capacitivo, dois atuadores) misturador de líquidos (duas válvulas, misturador e
  saída, com receita temporizada), semáforo de cruzamento (carros, modo noturno), elevador de carga de 3 andares e recebimento de grãos (tombador,
  moega, elevadores de canecas, pré-limpeza e secador com controle de temperatura e umidade); a cena aciona os sensores sozinha e acusa
  erros como motor nos dois sentidos, batida no carro, transbordo ou bomba ligando e desligando sem parar.
- **Missões e medalhas** (mesmo padrão do Apoio à Escrita de Patentes).
- Atalhos de teclado: F5 NA, F6 NF, F7 bobina, F8 temporizador, F9 fio, Shift+F9 vertical, F3 simular, Ctrl+Z/Y.

## Fases seguintes (ver todoQA.txt)
- Fase 2: tradução da lista de instruções para o código binário que o CLP guarda.
- Fase 3: gravação e leitura direta no CLP pelo cabo de programação (Web Serial API, Chrome/Edge).

## Captura da porta serial (estudo para a fase 3)
`tools/espiao_serial.py` fica entre o software de programação e o CLP, repassa os bytes sem alterar nada e grava
cada mensagem (hora, sentido, hex, texto, conferência da soma STX…ETX) em `capturas/*.txt` e `*.csv`.
Só observa o cabo do seu próprio CLP; não lê nem altera o software de programação.

1. Instale o **com0com** (par de portas virtuais; use a versão assinada 2.2.2.0 no Windows 64 bits) e crie um par,
   por exemplo COM10 ⇄ COM11.
2. `pip install pyserial` e confira a porta real do cabo no Gerenciador de Dispositivos (ex.: COM3).
3. No software de programação, aponte a conexão para **COM10** e fixe a velocidade em **9,6 kbps**
   (se ele trocar de velocidade no meio da conversa, a captura fica embaralhada).
4. Rode `python tools/espiao_serial.py --pc COM11 --clp COM3 --nome teste_conexao` e faça a operação.
   Ctrl+C encerra e grava o resumo.
5. Teste sem hardware: `python tools/espiao_serial.py --teste`.

Roteiro de capturas: teste de conexão; ler um programa vazio; gravar `LD X000 / OUT Y000`; gravar `LD X001 / OUT Y000`
(comparar as duas mostra onde fica cada instrução); RUN/STOP; monitorar X e Y. Uma captura por arquivo, com `--nome`.

## Estrutura
```
index.html          página única, etapas no menu lateral
css/style.css       identidade visual da Central de Aplicativos + partes do editor
js/ladder.js        modelo, validação e tradução ladder → lista de instruções (puro, testável no Node)
js/simulador.js     interpretador da lista de instruções (puro)
js/codigo_fx.js     lista de instruções → código de máquina da família FX3U (fase 2; só o que foi confirmado em captura)
js/gravador.js      gravação do programa no CLP pela porta de programação (fase 3; Web Serial, Chrome/Edge)
js/exemplos.js      exemplos prontos
js/plantas.js       plantas virtuais (modelo e desenho de cada máquina; puro, testável no Node)
js/jogo.js          missões, medalhas e níveis
js/editor.js        desenho dos degraus em SVG
js/app.js           interface: edição, simulação, arquivos, navegação
tests/              node tests/testes.js  ou  tests/testes.html
tools/verificar_interface.py   Playwright: etapas, edição, simulação, arquivos, 360/768/1024/1920 px
tools/espiao_serial.py         captura da porta serial entre o software de programação e o CLP
tools/gravador_fx.py           gravador experimental do programa no CLP (fase 3; usar só no CLP reserva)
tools/verificar_gravador.py    Playwright: tela "Gravar no CLP" com uma porta serial falsa
tools/verificar_plantas.py     Playwright: aba Plantas virtuais (as 7 plantas)
```

## Testes
```
node tests/testes.js
python3 tools/verificar_interface.py
python3 tools/verificar_plantas.py
```

## Aviso
Aplicativo independente, sem ligação com a Mitsubishi Electric. "MELSEC" e "FX3U" são marcas do seu dono.

© 2026 Marlon Soares Sigales e Ádamo de Sousa Araújo. Todos os direitos reservados (ver LICENSE).
