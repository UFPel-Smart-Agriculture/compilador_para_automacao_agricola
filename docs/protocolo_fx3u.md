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
| `0` | `0` + endereço (4 hex) + nº de bytes (2 hex) | Lê bytes da memória de dispositivos | ✅ | cap. 01 |

## Endereços (comando `0`)
| Endereço | Conteúdo | Valor lido | Situação |
|---|---|---|---|
| 0E00h + 2·(n−8000) | registradores especiais D8000… (2 bytes cada) | — | 🟡 (casa com os dois casos abaixo) |
| 0E02h | **D8001** — modelo e versão do CLP | 24241 → "24" = família FX3U, versão 2.41 | ✅ |
| 0ECAh | **D8101** — modelo e versão (código da série) | 16241 → "16" + versão 2.41 | ✅ |

## Sequências observadas
### Connection Test (cap. 01) — resultado OK
1. ENQ → ACK
2. Lê D8001 (2 bytes) → 24241
3. Lê D8101 (2 bytes) → 16241
4. Repete 2 e 3 mais uma vez.

O software identifica o CLP pela versão em D8001/D8101.

## Próximas capturas (roteiro)
2. Read from PLC com programa vazio.
3. Write `LD X000 / OUT Y000`.
4. Write `LD X001 / OUT Y000` (comparar com a 3).
5. RUN / STOP remoto.
6. Monitor de X e Y.
