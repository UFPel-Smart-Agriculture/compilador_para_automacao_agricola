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
| `E00` | `E00` + endereço (4 hex) + nº de bytes (2 hex) | Lê bytes com endereço "estendido"; em 8000h estão os registradores especiais D8000… | ✅ | cap. 02 |
| `E01` | `E01` + endereço (4 hex) + nº de bytes (2 hex) | Lê outra área (provavelmente a memória de programa/parâmetros) | 🟡 | cap. 02 |
| `F5…` | `F501108006` | ❓ — resposta `1000` (= 0010h) | ❓ | cap. 02, 03 |
| `F5…` | `F50100060` | Resposta de 1 caractere: `1` antes do `E7`, `0` depois. Provável **estado RUN (1) / STOP (0)** | 🟡 | cap. 03 |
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

### Endereços com `E01`
| Endereço | Valor lido | Situação |
|---|---|---|
| 8000h (2 bytes) | 0002h | ❓ |
| 8044h (12 bytes) | tudo zero — talvez a área da palavra-chave (senha); zero = sem senha | 🟡 |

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
