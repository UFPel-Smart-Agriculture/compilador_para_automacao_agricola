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

### Codificação das instruções — ✅ cap. 05 a 11
Cada passo é uma palavra de 16 bits, enviada com o byte baixo primeiro.

**Instruções básicas** (1 palavra): `[instrução][tipo] [número]`
- 1º dígito hex = instrução; 2º dígito = tipo do dispositivo (+ bits altos do número); byte baixo = número.

| 1º dígito | Instrução | Fonte |
|---|---|---|
| 2 | LD | cap. 05 |
| 3 | LDI | cap. 06 |
| 4 | AND | cap. 07 |
| 5 | ANI | cap. 08 |
| 6 | OR | cap. 08 |
| 7 | ORI | cap. 11 |
| C | OUT (Y, M) | cap. 05 |
| D | SET | cap. 11 |
| E | RST | cap. 11 |

| 2º dígito | Dispositivo | Número | Fonte |
|---|---|---|---|
| 4 | X | octal convertido: X010 → 08h | cap. 11 |
| 5 | Y | octal convertido: Y010 → 08h | cap. 11 |
| 6 | T | T0 → 00h | cap. 11 |
| 8–B | M (M0–M1023) | 2º dígito = 8 + (número ÷ 256); byte baixo = número mod 256. M300 = 12Ch → `9` + `2C` | cap. 11 |
| E | C | C0 → 00h | cap. 11 |
| F | M especial M8000–M8255 (contatos) | byte baixo = número − 8000: M8000 → 00h, M8013 → 0Dh, M8122 → 7Ah, M8232 → E8h. **1 palavra só** (não 2) | cap. 13 |

**Blocos e pilha** (1 palavra, sem dispositivo) — ✅ cap. 11 e 12

| Instrução | Código |
|---|---|
| ANB | FFF8h |
| ORB | FFF9h |
| MPS | FFFAh |
| MRD | FFFBh |
| MPP | FFFCh |

**Pulsos** (2 palavras: código da instrução + dispositivo) — ✅ cap. 12
- A 2ª palavra é o dispositivo no formato `8` + tipo + número: X006 → `8406`, M10 → `880A`.

| Instrução | 1ª palavra | Exemplo |
|---|---|---|
| LDP | 01CAh | `LDP X006` = `01CA 8406` |
| LDF | 01CBh | `LDF X007` = `01CB 8407` |
| PLS | 0008h | `PLS M10` = `0008 880A` |
| PLF | 0009h | `PLF M11` = `0009 880B` |
| ANDP / ANDF / ORP / ORF | provavelmente 01CC / 01CD / 01CE / 01CFh | 🟡 falta captura |

**Temporizador e contador** (3 palavras): `OUT T0 K10` = `0600 800A 8000`; `OUT C0 K5` = `0E00 8005 8000` (cap. 11)
- 1ª palavra: `0` + tipo (6 = T, E = C) + número.
- 2ª e 3ª: a constante K em dois bytes, cada um numa palavra com 80h na frente: K10 = 000Ah → `800A` (byte baixo) + `8000` (byte alto).

**Fixos:** `END` = 000Fh; vazio/NOP = FFFFh.

### Instruções aplicadas (FNC) — ✅ cap. 14
**1ª palavra** = 10h + 2 × nº FNC; **+1** na versão de 32 bits (prefixo D).

| Instrução | FNC | 16 bits | 32 bits (D…) |
|---|---|---|---|
| CMP | 10 | 0024h | — (cap. 15) |
| MOV | 12 | 0028h | — (cap. 15) |
| BCD (binário → BCD) | 18 | 0034h | (cap. 19) |
| BIN (BCD → binário) | 19 | 0036h | (cap. 19) |
| ADD | 20 | 0038h | 0039h |
| SUB | 21 | 003Ah | 003Bh |
| MUL | 22 | 003Ch | 003Dh |
| DIV | 23 | 003Eh | 003Fh |
| INC | 24 | 0040h | 0041h |
| DEC | 25 | 0042h | 0043h (pela regra; não capturado) |
| SQR (raiz quadrada) | 48 | — | 0071h (cap. 18) |
| FLT (inteiro → ponto flutuante) | 49 | 0072h | (cap. 19) |
| EXP (exponencial) | 124 | — | 0109h (cap. 18) |
| INT (ponto flutuante → inteiro) | 129 | 0112h | (cap. 19) |
| SIN | 130 | — | 0115h (cap. 18) |
| COS | 131 | — | 0117h (cap. 18) |
| TAN | 132 | — | 0119h (cap. 18) |
| ATAN | 135 | — | 011Fh (cap. 18) |
| RD3A (lê entrada analógica) | 176 | 0170h | (cap. 20) |
| WR3A (escreve saída analógica) | 177 | 0172h | (cap. 20) |
| LD= | 224 | 01D0h | — (cap. 15, 17) |
| LD> | 225 | 01D2h | — (cap. 17) |
| LD< | 226 | 01D4h | — (cap. 17) |
| LD<> | 228 | 01D8h (pela regra; não capturado) | |
| LD<= | 229 | 01DAh | — (cap. 17) |
| LD>= | 230 | 01DCh | — (cap. 17) |

**Versão de pulso (sufixo P):** soma **1000h** à 1ª palavra. `ADDP` = 1038h. ✅ cap. 15

**Operandos** — um byte por palavra, com o tipo na frente; 2 palavras em 16 bits, 4 em 32 bits:

| Operando | Prefixo | Valor | Exemplo |
|---|---|---|---|
| K (constante) | 80h | o próprio número; negativo em complemento de 2 | K10 = `800A 8000`; K-5 = FFFBh = `80FB 80FF`; K1000 em 32 bits = `80E8 8003 8000 8000` |
| D (registrador) | 86h | endereço em bytes = 2 × n | D0 = `8600 8600`; D4 = `8608 8600`; D10 = `8614 8600`; D200 = 0190h = `8690 8601`; D0 em 32 bits = `8600 8600 8000 8000` |
| T, C (valor atual) | 86h + área | como o D: A = `86`·lo(2n), B = `8`·área·hi(2n); área **D = 6, T = 2, C = 4** | T1 = `8602 8200`; T10 = `8614 8200`; C0 = `8600 8400`; C5 = `860A 8400` ✅ cap. 15–16 |
| Bit / grupo de bits | 84h | A = `84`·nº, B = `8`·(2·Kn)·tipo; tipo **X = 4, Y = 5, M = 8**; sem Kn → 2·Kn = 0 | M0 (no CMP) = `8400 8008`; M20 = `8414 8008`; M100 = `8464 8008`; K2X000 = `8400 8404`; K4X000 = `8400 8804`; K4M0 = `8400 8808`; K4Y000 = `8400 8805` ✅ cap. 15–16 |

Exemplos: `ADD K10 K20 D0` = `0038 800A 8000 8014 8000 8600 8600` (7 passos);
`DADD K1000 K5000 D0` = `0039 80E8 8003 8000 8000 8088 8013 8000 8000 8600 8600 8000 8000` (13 passos).
Os passos batem com a tela do GX Works2.

Exemplos da cap. 15: `MOV K-5 D200` = `0028 80FB 80FF 8690 8601`; `LD= D0 K30` = `01D0 8600 8600 801E 8000`;
`ADDP D0 K1 D0` = `1038 8600 8600 8001 8000 8600 8600`; `CMP D0 K50 M20` = `0024 8600 8600 8032 8000 8414 8008`;
`MOV T0 D1` = `0028 8600 8200 8602 8600`; `MOV K4X000 D2` = `0028 8400 8804 8604 8600`.

Falta captura: LD<>, AND=…/OR=… (FNC 232–246), MOV/CMP em 32 bits, K negativo em 32 bits,
K1/K3, KnX/KnY começando fora de 000 (octal?), M acima de 255 e T/C/KnM em 32 bits.

Ainda sem captura: bobina/SET/RST em relé especial (ex.: `OUT M8200`), contatos de pulso em relé especial, M1024–M7679, S, RST T/C, ANDP/ANDF/ORP/ORF.

**Exemplo completo (cap. 11):**
```
2408 792C C508                    LD X010 / ORI M300 / OUT Y010
2400 4401 2402 4403 FFF9 C864     LD X000 / AND X001 / LD X002 / AND X003 / ORB / OUT M100
2864 0600 800A 8000               LD M100 / OUT T0 K10
2600 D501                         LD T0 / SET Y001
2402 0E00 8005 8000               LD X002 / OUT C0 K5
2E00 E501                         LD C0 / RST Y001
000F                              END
```
Os números de passo batem com o manual: OUT T/C ocupam 3 passos, as demais 1.

**Exemplo com blocos, pilha e pulsos (cap. 12):**
```
2400 2401 6402 FFF8 C500                          LD X000 / LD X001 / OR X002 / ANB / OUT Y000
2403 FFFA 4404 C501 FFFB 4405 C502 FFFC C503      LD X003 / MPS / AND X004 / OUT Y001 / MRD / AND X005 / OUT Y002 / MPP / OUT Y003
01CA 8406 0008 880A                               LDP X006 / PLS M10
01CB 8407 0009 880B                               LDF X007 / PLF M11
000F                                              END
```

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
