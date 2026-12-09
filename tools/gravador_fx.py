# © 2026 Editor Ladder — Marlon Soares Sigales e Ádamo de Sousa Araújo. Todos os direitos reservados; copiar, reproduzir ou alterar exige autorização dos autores (ver LICENSE).
#
# Gravador experimental (fase 3): grava um programa na memória do CLP da família FX3U pela porta de programação,
# repetindo a sequência que o software do fabricante usou nas capturas 05–20 (docs/protocolo_fx3u.md).
# Só grava o PROGRAMA (não mexe nos parâmetros já gravados no CLP).
#
# USE SÓ NO CLP RESERVA. O programa que estiver no CLP é apagado.
#
# Uso:
#   python gravador_fx.py --teste                          (confere os quadros com as capturas, sem hardware)
#   python gravador_fx.py --porta COM19 --simular           (mostra o que seria enviado, sem abrir a porta)
#   python gravador_fx.py --porta COM19                     (grava o pisca: LD M8013 / OUT Y000 / END)
#   python gravador_fx.py --porta COM19 --palavras "2F0D C500 000F"   (código copiado da coluna "Código FX" do Editor Ladder)
# Dica: com o espião rodando, use --porta COM10 para registrar a própria gravação.

import argparse
import sys
import time

try:
    import serial  # pyserial
except ImportError:  # pragma: no cover
    serial = None

STX, ETX, ENQ, ACK, NAK = 0x02, 0x03, 0x05, 0x06, 0x15
INICIO_PROGRAMA = 0x1805C       # área 1, logo depois dos 92 bytes de parâmetros (cap. 05)
FIM_16K = 0x1FD5C               # 16 000 passos (capacidade gravada nos parâmetros: 0010h)
PISCA = [0x2F0D, 0xC500, 0x000F]  # LD M8013 (relógio de 1 s) / OUT Y000 / END


def quadro(corpo: str) -> bytes:
    """STX + corpo + ETX + soma (2 hex) — soma dos bytes depois do STX até o ETX, inclusive."""
    c = corpo.encode('ascii') + bytes([ETX])
    return bytes([STX]) + c + f'{sum(c) & 0xFF:02X}'.encode('ascii')


def hex_bytes(palavras, total_palavras=127):
    """Palavras → texto hex dos bytes, byte baixo primeiro, completando com NOP (FFFFh)."""
    p = list(palavras) + [0xFFFF] * max(0, total_palavras - len(palavras))
    return ''.join(f'{w & 0xFF:02X}{(w >> 8) & 0xFF:02X}' for w in p)


def sequencia(palavras):
    """Lista (descrição, quadro, resposta esperada) da gravação do programa. Não inclui a parte de conexão."""
    if len(palavras) > 127:
        raise ValueError('nesta versão o programa cabe em 127 passos (254 bytes, um pedido só)')
    return [
        ('liga o bit de gravação (E7 7660)', quadro('E77660'), 'ACK'),
        ('apaga os 16 000 passos com NOP (F7)', quadro(f'F7{INICIO_PROGRAMA:05X}{FIM_16K:05X}0FF'), 'ACK'),  # como na cap. 05: …1FD5C 0FF
        ('grava o programa (E1 1805C FE)', quadro(f'E1{INICIO_PROGRAMA:05X}FE' + hex_bytes(palavras)), 'ACK'),
        ('desliga o bit de gravação (E8 7660)', quadro('E87660'), 'ACK'),
        ('fecha a gravação (B)', quadro('B'), 'ACK'),
    ]


class CLP:
    def __init__(self, porta, baud):
        self.s = serial.Serial(porta, baudrate=baud, bytesize=7, parity='E', stopbits=1, timeout=1.0, write_timeout=1)

    def enviar(self, dados: bytes):
        self.s.reset_input_buffer()
        self.s.write(dados)

    def ler_ack(self):
        b = self.s.read(1)
        if not b:
            raise RuntimeError('o CLP não respondeu (tempo esgotado)')
        if b[0] == NAK:
            raise RuntimeError('o CLP respondeu NAK (recusou o pedido)')
        if b[0] != ACK:
            raise RuntimeError(f'resposta inesperada: {b.hex()}')

    def ler_dados(self):
        b = self.s.read(1)
        if not b:
            raise RuntimeError('o CLP não respondeu (tempo esgotado)')
        if b[0] == NAK:
            raise RuntimeError('o CLP respondeu NAK')
        if b[0] != STX:
            raise RuntimeError(f'resposta inesperada: {b.hex()}')
        corpo = bytearray()
        while True:
            c = self.s.read(1)
            if not c:
                raise RuntimeError('resposta cortada')
            corpo += c
            if c[0] == ETX:
                break
        soma = self.s.read(2).decode('ascii', 'replace')
        if f'{sum(corpo) & 0xFF:02X}' != soma:
            raise RuntimeError('soma da resposta não confere')
        return corpo[:-1].decode('ascii')

    def pedir(self, corpo):
        self.enviar(quadro(corpo))
        return self.ler_dados()


def palavra(txt4):
    """'B15E' (byte baixo primeiro) → 5EB1h."""
    b = bytes.fromhex(txt4)
    return b[0] | (b[1] << 8)


def gravar(a, palavras):
    seq = sequencia(palavras)
    print('Programa a gravar:', ' '.join(f'{w:04X}' for w in palavras))
    if a.simular:
        for d, q, _ in seq:
            print(f'  {d:40s} {q.decode("ascii", "replace")[:70]}')
        return 0
    clp = CLP(a.porta, a.baud)
    print('1. Conectando (ENQ)…')
    clp.enviar(bytes([ENQ])); clp.ler_ack()
    v = palavra(clp.pedir('00E0202'))
    print(f'   D8001 = {v}')
    if v // 1000 != 24:
        raise RuntimeError('o CLP não se identificou como família FX3U (D8001 = 24xxx); nada foi gravado')
    cap = palavra(clp.pedir('E01800002'))
    print(f'   capacidade nos parâmetros = {cap:04X}h')
    if cap != 0x0010:
        raise RuntimeError('a capacidade gravada no CLP não é 16 mil passos (0010h); grave os parâmetros pelo software do fabricante uma vez; nada foi gravado')
    run = clp.pedir('F50100060')
    print(f'   estado RUN/STOP (bit 0060) = {run}')
    if run.strip() != '0':
        raise RuntimeError('o CLP está em RUN. Coloque em STOP (chave do CLP ou Remote Operation → STOP) e rode de novo; nada foi gravado')
    if not a.sim:
        resp = input('\nIsso APAGA o programa do CLP e grava o novo. Digite GRAVAR para continuar: ')
        if resp.strip().upper() != 'GRAVAR':
            print('Cancelado. Nada foi gravado.')
            return 1
    for i, (d, q, _) in enumerate(seq, 2):
        print(f'{i}. {d}…')
        clp.enviar(q)
        clp.ler_ack()
        time.sleep(0.02)
    print('Conferindo (lê de volta o começo do programa)…')
    n = min(len(palavras), 20)
    lido = clp.pedir(f'E0{INICIO_PROGRAMA:05X}{2 * n:02X}')
    if lido.upper() != hex_bytes(palavras[:n], 0).upper():
        raise RuntimeError(f'a leitura de volta não confere: {lido}')
    print('✔ Gravado e conferido. Coloque o CLP em RUN (chave ou Remote Operation → RUN).')
    return 0


def teste():
    """Confere os quadros montados com os bytes das capturas (sem hardware)."""
    ok = True
    casos = [
        (quadro('E77660'), b'\x02E77660\x0352'),
        (quadro('E87660'), b'\x02E87660\x0353'),
        (quadro('B'), b'\x02B\x0345'),
        (quadro('F71805C1FD5C0FF'), b'\x02F71805C1FD5C0FF\x0380'),
        (quadro('00E0202'), b'\x0200E0202\x036C'),
        (quadro('F50100060'), b'\x02F50100060\x03D5'),
    ]
    for q, esperado in casos:
        ok &= q == esperado
    # a sequência montada tem que ser idêntica aos quadros capturados
    seq = sequencia([0x2400, 0xC500, 0x000F])
    ok &= [q for _, q, _ in seq if not q.startswith(b'\x02E1')] == [b'\x02E77660\x0352', b'\x02F71805C1FD5C0FF\x0380', b'\x02E87660\x0353', b'\x02B\x0345']
    # quadro do programa da captura 05 (LD X000 / OUT Y000 / END), soma 29h
    prog = sequencia([0x2400, 0xC500, 0x000F])[2][1]
    ok &= prog.startswith(b'\x02E11805CFE002400C50F00FFFF') and prog.endswith(b'\x0329') and len(prog) == 1 + 9 + 508 + 1 + 2
    # quadro do programa da captura 06 (LDI X000), só para garantir a soma
    ok &= sequencia([0x3400, 0xC500, 0x000F])[2][1].startswith(b'\x02E11805CFE003400C50F00')
    print('TESTE', 'OK' if ok else 'FALHOU')
    return 0 if ok else 1


def main():
    p = argparse.ArgumentParser(description='Gravador experimental de programa no CLP FX3U (só o programa).')
    p.add_argument('--porta', help='porta do cabo (ex.: COM19) ou COM10 com o espião rodando')
    p.add_argument('--baud', type=int, default=38400)
    p.add_argument('--palavras', help='código do programa em hex, ex.: "2F0D C500 000F" (padrão: pisca de 1 s no Y000)')
    p.add_argument('--simular', action='store_true', help='só mostra os quadros; não abre a porta')
    p.add_argument('--sim', action='store_true', help='não pede a confirmação GRAVAR')
    p.add_argument('--teste', action='store_true', help='confere os quadros com as capturas, sem hardware')
    a = p.parse_args()
    if a.teste:
        return teste()
    palavras = [int(x, 16) for x in a.palavras.split()] if a.palavras else PISCA
    if not palavras or palavras[-1] != 0x000F:
        print('O programa precisa terminar com END (000F).')
        return 1
    if not a.simular:
        if serial is None:
            print('Falta o pyserial: pip install pyserial'); return 1
        if not a.porta:
            p.error('informe --porta (ex.: --porta COM19)')
    try:
        return gravar(a, palavras)
    except Exception as e:
        print(f'\n⛔ {e}')
        return 1


if __name__ == '__main__':
    sys.exit(main())
