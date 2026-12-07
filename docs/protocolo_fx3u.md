<!-- © 2026 Editor Ladder — Marlon Soares Sigales e Ádamo de Sousa Araújo. Todos os direitos reservados; copiar, reproduzir ou alterar exige autorização dos autores (ver LICENSE). -->
# Protocolo da porta de programação — FX3U (anotações de estudo)

Montado só a partir de capturas do cabo entre o software de programação e o nosso próprio CLP
(`tools/espiao_serial.py`). Nada aqui vem de descompilar software.

Legenda: ✅ confirmado por captura · 🟡 hipótese (falta confirmar) · ❓ desconhecido

## Camada física
| Item | Valor | Situação | Fonte |
|---|---|---|---|
| Formato | 7 bits, paridade par, 1 stop (7E1) | ✅ | cap. 01 (somas conferem) |
| Velocidade | 38 400 bps nesta sessão | ✅ | cap. 01 |
| Começa em 9 600 bps e troca depois? | **Não**: a conversa já começa a 38 400 bps, com ENQ; nada antes dele | ✅ | cap. 01 completa |
| Tempo de resposta do CLP | ~10 ms para o ACK, ~18–20 ms para a resposta de leitura | ✅ | cap. 01 |

## Quadro (frame)
```
PC→CLP:  [ENQ] STX  <comando 1 car.> <dados em ASCII hex>  ETX  <soma: 2 car. hex>
CLP→PC:  ACK                       (resposta ao ENQ)
CLP→PC:  STX  <dados em ASCII hex>  ETX  <soma>
```
- **Soma** = soma dos bytes depois do STX até o ETX (inclusive), só o byte baixo, escrita em 2 caracteres hex maiúsculos. ✅ (todas as mensagens da cap. 01)
- **ENQ → ACK**: o PC manda ENQ (05h) no começo da conversa e o CLP responde ACK (06h). ✅
  O PC manda o ENQ e o primeiro pedido de uma vez, sem esperar o ACK; o CLP responde ACK e depois os dados. ✅ (cap. 01, duas vezes)
- A resposta de leitura **não** traz ACK, só STX…ETX+soma. ✅
- Cada byte de dados vai como **2 caracteres hex** ("B15E" = bytes B1h, 5Eh). ✅
- Palavras de 16 bits vêm com o **byte baixo primeiro** (little-endian): B1h 5Eh → 5EB1h = 24241. ✅ (bate com D8001, ver abaixo)

## Comandos
| Cmd | Formato | O que faz | Situação | Fonte |
|---|---|---|---|---|
| `0` | `0` + endereço (4 hex) + nº de bytes (2 hex) | Lê bytes da memória de dispositivos (endereço "curto") | ✅ | cap. 01 |
| `E0` | `E0` + endereço (5 hex) + nº de bytes (2 hex) | **Lê** com endereço longo. O 1º dígito do endereço é a área: `0xxxx` = dispositivos (D8000 em 08000h), `1xxxx` = parâmetros + programa | ✅ | cap. 02, 05 |
| `E1` | `E1` + endereço (5 hex) + nº de bytes (2 hex) + dados (hex) | **Escreve** com endereço longo; resposta ACK | ✅ | cap. 05 |
| `F7` | `F7` + início (5 hex) + fim (5 hex) + byte (2 hex) | **Preenche** uma faixa com um byte. Ex.: `F7 1805C 1FD5C FF` apaga 16 000 passos com FFh (NOP) | ✅ | cap. 05 |
| `E8` | `E8` + endereço de bit (4 hex) | Desliga (força) um bit; resposta ACK. Par do `E7` | ✅ | cap. 05 |
| `B` | só `B` | Fecha a gravação (vem logo depois do programa); resposta ACK | 🟡 | cap. 05 |
| `F5` | `F501` + `1` + endereço (4 hex) | Lê uma palavra da área 1 (parâmetros). `F501 1 8006` → 0010h; `F501 1 80CC` → 0040h | 🟡 | cap. 02, 05 |
| `F5` | `F501` + `0` + endereço de bit (4 hex) | Lê um bit; resposta `0` ou `1`. `0060` parece ser RUN(1)/STOP(0); `4261` e `6960` ainda desconhecidos | 🟡 | cap. 03, 05 |
| `E7` | `E7` + endereço de bit (4 hex), ex. `E72560` | Liga (força) um bit; resposta só ACK. Aqui foi usado logo antes da gravação, e depois o estado passou de 1 para 0: provável **STOP remoto** | 🟡 | cap. 03 |
| máx. por pedido | 254 bytes (FEh); para 256 o PC pede 254 + 2 | | ✅ | cap. 02 |

## Endereços (comando `0`)
| Endereço | Conteúdo | Valor lido | Situação |
|---|---|---|---|
| 0E00h + 2·(n−8000) | registradores especiais D8000… (2 bytes cada) | — | 🟡 (casa com os dois casos abaixo) |
| 0E02h | **D8001** — modelo e versão do CLP | 24241 → "24" = família FX3U, versão 2.41 | ✅ |
| 0ECAh | **D8101** — modelo e versão (código da série) | 16241 → "16" + versão 2.41 | ✅ |

### Endereços com `E00` (área estendida)
| Endereço | Conteúdo | Valor lido | Situação |
|---|---|---|---|
| 8000h + 2·(n−8000) | registradores especiais D8000…D8127 (2 bytes cada) | — | ✅ (vários valores conferem) |
| 8000h | D8000 — tempo do watchdog | 200 ms (padrão) | ✅ |
| 8002h | D8001 — modelo/versão | 24241 | ✅ (igual ao lido com `0 0E02`) |
| 8004h | D8002 — capacidade de memória | 8 (= 8 mil passos) | 🟡 |
| 8006h | D8003 — tipo de memória | 10h | 🟡 |
| 800Ch | D8006 — tensão de bateria baixa | 30 (3,0 V) | 🟡 |
| 8016h–8024h | D8011…D8018 — relógio (s, min, h, dia, mês, ano) | 10→11 s, 46 min, 0 h, 1/1/1970 | ✅ (os segundos mudaram entre as duas leituras; o relógio do CLP não está acertado) |
| 8026h | D8019 — dia da semana | 4 (quinta, 1/1/1970) | ✅ |
| 808Ch | D8070 — tempo de link paralelo | 500 ms (padrão) | 🟡 |
| 80CAh | D8101 — modelo/versão | 16241 | ✅ (igual ao lido com `0 0ECA`) |
| 80CCh | D8102 — capacidade de memória | 8 | 🟡 |
| 8370h (16 bytes) | D8440…D8447? | tudo zero | ❓ |
| 8014h (6 bytes) | D8010–D8012 — tempo de varredura atual / mínimo / máximo (0,1 ms) | 0 / 10 / 10 → 1,0 ms | 🟡 |
| 8152h (2 bytes) | D8169 — estado da proteção por palavra-chave | 0 | 🟡 |

### Área 1 (`E0 1xxxx` / `E1 1xxxx`): parâmetros e programa — ✅ cap. 05
| Endereço | Tamanho | Conteúdo gravado pelo GX Works2 | Situação |
|---|---|---|---|
| 18000h | 2 | capacidade de memória: 0010h = 16 (mil passos). Antes da gravação estava 0002h | ✅ |
| 18008h–1802Fh | 40 | título/comentário do programa: 40 espaços (20h) | 🟡 |
| 18030h–18043h | 20 | faixas retentivas (latch), em pares início/fim: M500–M1023 (09F4h–0BFFh), S500–S999 (01F4h–03E7h), C100–C199 (0E64h–0EC7h), C220–C255 (0EDCh–0EFFh), D200–D511 (0190h–03FEh, em bytes) | ✅ (são os valores padrão) |
| 18044h–1805Bh | 24 | zeros (palavra-chave/senha vazia) | 🟡 |
| **1805Ch** | 2 por passo | **início do programa** | ✅ |

### Codificação das instruções (cada passo = 1 palavra de 16 bits, byte baixo primeiro) — ✅ cap. 05
| Instrução | Código | Bytes no cabo |
|---|---|---|
| `LD X000` | 2400h | `00 24` |
| `LDI X000` | 3400h | `00 34` | (cap. 06)
| `AND X001` | 4401h | `01 44` | (cap. 07)
| `AND X002` | 4402h | `02 44` | (cap. 07)
| `AND X003` | 4403h | `03 44` | (cap. 07)
| `OR Y000` | 6500h | `00 65` | (cap. 08)
| `ANI X001` | 5401h | `01 54` | (cap. 08)
| `OR M0` | 6800h | `00 68` | (cap. 09)
| `OUT M0` | C800h | `00 C8` | (cap. 09)
| `LD M0` | 2800h | `00 28` | (cap. 09)
| `LD X002` / `OR M1` / `OUT M1` / `LD M1` / `OUT Y001` | 2402h / 6801h / C801h / 2801h / C501h | | (cap. 10) |
| `OUT Y000` | C500h | `00 C5` |
| `END` | 000Fh | `0F 00` |
| `NOP` (vazio) | FFFFh | `FF FF` |

**Regra:** byte alto = instrução + tipo de dispositivo; byte baixo = número do dispositivo. ✅ (cap. 06 e 07)
- O byte alto se divide em dois dígitos hex: **1º dígito = instrução**, **2º dígito = tipo de dispositivo**. ✅ (cap. 05–08)

| 1º dígito | Instrução | | 2º dígito | Dispositivo |
|---|---|---|---|---|
| 2 | LD | | 4 | X |
| 3 | LDI | | 5 | Y |
| 4 | AND | | 8 | M (M0–M255, pelo menos) ✅ cap. 09 |
| | | | ? | S, T, C e M acima de 255 (falta ver) |
| 5 | ANI | | | |
| 6 | OR | | | |
| 7 | ORI (provável) 🟡 | | | |
| C | OUT | | | |

- Byte baixo = número do dispositivo: X000 = 00h, X001 = 01h, X002 = 02h, X003 = 03h, Y000 = 00h, Y001 = 01h, M0 = 00h, M1 = 01h.
- Gravar o mesmo programa duas vezes gera exatamente os mesmos bytes (cap. 10): a codificação é determinística. ✅
- Falta ver X010 em diante (octal: X010 = 08h?) e os outros tipos (Y, M, T, C) nos contatos.

Falta descobrir: como o número do dispositivo entra no código (X001, Y001, M, T, C) e os códigos de AND, OR, ANI, ANB, ORB, MPS, SET, RST, temporizador etc.

## Sequências observadas
### Connection Test (cap. 01) — resultado OK
1. ENQ → ACK
2. Lê D8001 (2 bytes) → 24241
3. Lê D8101 (2 bytes) → 16241
4. Repete 2 e 3 mais uma vez.

O software identifica o CLP pela versão em D8001/D8101.

### Abrir o diálogo Online → Write to PLC, sem gravar (cap. 02)
1. Identifica o CLP (como no Connection Test).
2. `E01 8000 02` → 0002h; `E01 8044 0C` → zeros (senha?).
3. `E00 8000 FE` + `E00 80FE 02` → os 256 bytes de D8000…D8127.
4. `E00 8370 10` (duas vezes) → zeros.
5. Repete tudo; no fim, `F501108006` → 0010h (duas vezes).

Nenhuma escrita: o diálogo só consulta o CLP.

### Write to PLC com Parameter + MAIN (cap. 05) — ✅ gravou
Parâmetros:
1. Estado `F501 0 0060` → 0 (o CLP já estava em STOP, de uma tentativa anterior).
2. Lê título (`E0 18008 08`), `F501 1 80CC`, `E0 18002 02`.
3. **`E1 18000 5C` + 92 bytes** → ACK (bloco de parâmetros).
4. `F501 0 4261` → 1; `E1 37460 06 000404040404` → ACK (área 3, desconhecida); `E1 18002 02 0000` → ACK.

Programa:
5. **`E7 7660`** → ACK (liga um bit: "modo gravação"?).
6. **`F7 1805C 1FD5C FF`** → ACK (apaga os 16 000 passos com NOP).
7. `F501 0 6960` → 0.
8. **`E1 1805C FE` + 254 bytes** → ACK (programa: `00 24 00 C5 0F 00` + FFs).
9. **`E8 7660`** → ACK (desliga o bit).
10. **`B`** → ACK (fecha a gravação).

Nas tentativas que deram "range setting is wrong", o GX não chegou ao passo 3.

### Write to PLC → Execute, só MAIN (cap. 03) — terminou em erro do GX Works2
1. Mesmas consultas do diálogo (identificação, `E01`, D8000…D8127).
2. Lê D8010–D8012 (tempo de varredura) e o estado com `F50100060` → `1` (RUN?).
3. `E72560` → ACK (STOP remoto?). Lê de novo: estado → `0` (STOP?).
4. `F501108006` duas vezes, D8101, D8169.
5. O GX Works2 mostrou **"The range setting is wrong" (ES:01802005)** e não mandou nenhum byte de programa.
   Hipótese: o projeto pede mais memória de programa do que o CLP tem (D8002 = 8 → 8 mil passos).
   Depois do erro, o CLP pode ter ficado em STOP.

### OK na mensagem de erro (cap. 04)
O GX Works2 só refaz as consultas do diálogo (identificação, `E01 8000`, `E01 8044`, D8000…D8127, `F501108006`)
três vezes. Nenhum comando novo e nenhuma escrita; também não manda RUN de volta.

## Próximas capturas (roteiro)
2. Read from PLC com programa vazio.
3. Write `LD X000 / OUT Y000`.
4. Write `LD X001 / OUT Y000` (comparar com a 3).
5. RUN / STOP remoto.
6. Monitor de X e Y.
