# © 2026 Editor Ladder — Marlon Soares Sigales e Ádamo de Sousa Araújo. Todos os direitos reservados; copiar, reproduzir ou alterar exige autorização dos autores (ver LICENSE).
#
# Espião da porta serial: fica no meio do caminho entre o software de programação e o CLP, repassa todos os bytes
# nos dois sentidos sem alterar nada e grava cada mensagem com hora, sentido, hexadecimal e texto.
#
#   Software de programação ──► COM virtual A ══(com0com)══ COM virtual B ◄── este script ──► COM real ──► CLP
#
# Serve para estudar o protocolo da porta de programação do seu próprio CLP (fase 3 do Editor Ladder).
# Não lê nem altera o software de programação: só observa o cabo.
#
# Uso (Windows):
#   pip install pyserial
#   python espiao_serial.py --pc COM11 --clp COM3
#   python espiao_serial.py --pc COM11 --clp COM3 --baud 9600 --nome leitura_programa_vazio
# Parar: Ctrl+C. Os arquivos ficam em capturas/<data>_<nome>.txt e .csv
# Testar sem CLP: python espiao_serial.py --teste

import argparse
import csv
import datetime as dt
import os
import sys
import threading
import time

try:
    import serial  # pyserial
except ImportError:  # pragma: no cover
    serial = None

CONTROLE = {0x02: '<STX>', 0x03: '<ETX>', 0x05: '<ENQ>', 0x06: '<ACK>', 0x10: '<DLE>', 0x15: '<NAK>', 0x0D: '<CR>', 0x0A: '<LF>'}


def texto(dados):
    """Bytes em texto legível: caracteres de controle com nome (<STX>, <ETX>...), resto como ASCII ou ·."""
    out = []
    for b in dados:
        b7 = b & 0x7F  # 7 bits de dados (7E1): o 8º bit pode vir com a paridade
        if b7 in CONTROLE:
            out.append(CONTROLE[b7])
        elif 32 <= b7 < 127:
            out.append(chr(b7))
        else:
            out.append('·')
    return ''.join(out)


def soma_confere(dados):
    """Confere o padrão STX ... ETX + 2 dígitos hex de soma (soma dos bytes depois do STX até o ETX, inclusive).
    Devolve 'ok', 'erro' ou '' (quando a mensagem não tem esse formato)."""
    d = bytes(b & 0x7F for b in dados)
    i, j = d.find(b'\x02'), d.find(b'\x03')
    if i < 0 or j < 0 or j < i or len(d) < j + 3:
        return ''
    try:
        esperado = int(d[j + 1:j + 3].decode('ascii'), 16)
    except ValueError:
        return ''
    return 'ok' if (sum(d[i + 1:j + 1]) & 0xFF) == esperado else 'erro'


class Registro:
    """Junta os bytes de cada sentido em mensagens (pausa maior que 'pausa_ms' fecha a mensagem) e grava."""

    def __init__(self, base, pausa_ms=15, eco=True):
        self.t0 = time.perf_counter()
        self.pausa = pausa_ms / 1000
        self.eco = eco
        self.trava = threading.Lock()
        self.buf = {}
        self.ultimo = {}
        self.txt = open(base + '.txt', 'w', encoding='utf-8')
        self.csvf = open(base + '.csv', 'w', newline='', encoding='utf-8')
        self.csv = csv.writer(self.csvf, delimiter=';')
        self.csv.writerow(['n', 'tempo_ms', 'sentido', 'bytes', 'hex', 'texto', 'soma'])
        self.n = 0
        self.total = {'PC→CLP': 0, 'CLP→PC': 0}

    def chegou(self, sentido, dados):
        agora = time.perf_counter()
        with self.trava:
            if sentido in self.buf and agora - self.ultimo[sentido] > self.pausa:
                self._fechar(sentido)
            if sentido not in self.buf:
                self.buf[sentido] = (agora, bytearray())
            self.buf[sentido][1].extend(dados)
            self.ultimo[sentido] = agora
            self.total[sentido] += len(dados)

    def varrer(self):
        """Fecha mensagens paradas há mais que a pausa (chamado periodicamente)."""
        agora = time.perf_counter()
        with self.trava:
            for s in list(self.buf):
                if agora - self.ultimo[s] > self.pausa:
                    self._fechar(s)

    def _fechar(self, sentido):
        t, dados = self.buf.pop(sentido)
        self.n += 1
        ms = (t - self.t0) * 1000
        hx = dados.hex(' ').upper()
        tx = texto(dados)
        sm = soma_confere(dados)
        linha = f'{self.n:5d} {ms:11.1f} ms  {sentido}  [{len(dados):4d}]  {tx}' + (f'   (soma {sm})' if sm else '') + f'\n{"":30s}{hx}\n'
        self.txt.write(linha)
        self.csv.writerow([self.n, f'{ms:.1f}', sentido, len(dados), hx, tx, sm])
        if self.eco:
            print(linha, end='', flush=True)

    def fim(self):
        with self.trava:
            for s in list(self.buf):
                self._fechar(s)
        resumo = f'\nFim: {self.n} mensagens; PC→CLP {self.total["PC→CLP"]} bytes; CLP→PC {self.total["CLP→PC"]} bytes.\n'
        self.txt.write(resumo)
        print(resumo)
        self.txt.close()
        self.csvf.close()


def repassar(origem, destino, sentido, reg, parar):
    while not parar.is_set():
        try:
            n = origem.in_waiting
            dados = origem.read(n or 1)
        except Exception as e:  # porta fechada ou cabo solto
            print(f'\n⚠ {sentido}: erro de leitura ({e}). Parando.')
            parar.set()
            return
        if dados:
            destino.write(dados)  # repassa primeiro, para não atrasar a conversa
            reg.chegou(sentido, dados)


def abrir(porta, a):
    return serial.Serial(porta, baudrate=a.baud, bytesize=a.bits, parity=a.paridade, stopbits=a.stop, timeout=0.01, write_timeout=1)


def rodar(pc, clp, base, pausa_ms, eco=True):
    reg = Registro(base, pausa_ms, eco)
    parar = threading.Event()
    th = [threading.Thread(target=repassar, args=(pc, clp, 'PC→CLP', reg, parar), daemon=True),
          threading.Thread(target=repassar, args=(clp, pc, 'CLP→PC', reg, parar), daemon=True)]
    for t in th:
        t.start()
    try:
        while not parar.is_set():
            time.sleep(0.005)
            reg.varrer()
    except KeyboardInterrupt:
        parar.set()
    for t in th:
        t.join(1)
    reg.fim()
    return reg


def teste():
    """Teste sem hardware: duas portas falsas trocam uma pergunta e uma resposta no formato STX...ETX+soma."""
    import queue
    import tempfile

    class Falsa:
        def __init__(self):
            self.ent = queue.Queue()
            self.saida = None
        @property
        def in_waiting(self):
            return self.ent.qsize()
        def read(self, n):
            try:
                return self.ent.get(timeout=0.01)
            except queue.Empty:
                return b''
        def write(self, d):
            self.saida.append(bytes(d))

    def quadro(corpo):
        c = corpo + b'\x03'
        return b'\x02' + c + f'{sum(c) & 0xFF:02X}'.encode()

    pc, clp = Falsa(), Falsa()
    recebido_clp, recebido_pc = [], []
    clp.saida, pc.saida = recebido_clp, recebido_pc  # o que o espião entrega a cada lado
    pedido, resposta = quadro(b'E00800004'), quadro(b'00FF')
    base = os.path.join(tempfile.mkdtemp(), 'teste')

    def roteiro():
        time.sleep(0.05); pc.ent.put(b'\x05')
        time.sleep(0.05); clp.ent.put(b'\x06')
        time.sleep(0.05); pc.ent.put(pedido[:5]); time.sleep(0.002); pc.ent.put(pedido[5:])
        time.sleep(0.05); clp.ent.put(resposta)
        time.sleep(0.1); raise_ctrl_c()

    def raise_ctrl_c():
        import _thread
        _thread.interrupt_main()

    threading.Thread(target=roteiro, daemon=True).start()
    reg = rodar(pc, clp, base, 15, eco=False)
    txt = open(base + '.txt', encoding='utf-8').read()
    ok = (b''.join(recebido_clp) == b'\x05' + pedido and b''.join(recebido_pc) == b'\x06' + resposta
          and reg.n == 4 and txt.count('(soma ok)') == 2 and '<STX>E00800004<ETX>' in txt)
    print(txt)
    print('TESTE', 'OK' if ok else 'FALHOU')
    return 0 if ok else 1


def main():
    p = argparse.ArgumentParser(description='Espião da porta serial entre o software de programação e o CLP.')
    p.add_argument('--pc', help='porta virtual do lado do PC (par com0com do lado deste script), ex.: COM11')
    p.add_argument('--clp', help='porta real do cabo do CLP, ex.: COM3')
    p.add_argument('--baud', type=int, default=9600, help='velocidade (padrão 9600; fixe a mesma no software de programação)')
    p.add_argument('--bits', type=int, default=7, choices=[7, 8], help='bits de dados (padrão 7)')
    p.add_argument('--paridade', default='E', choices=['N', 'E', 'O'], help='paridade (padrão E = par)')
    p.add_argument('--stop', type=int, default=1, choices=[1, 2], help='bits de parada (padrão 1)')
    p.add_argument('--pausa', type=float, default=15, help='ms de silêncio que fecham uma mensagem (padrão 15)')
    p.add_argument('--nome', default='captura', help='nome curto do experimento, vai no nome do arquivo')
    p.add_argument('--pasta', default='capturas', help='pasta dos arquivos de captura')
    p.add_argument('--teste', action='store_true', help='testa o script sem hardware')
    a = p.parse_args()
    if a.teste:
        return teste()
    if serial is None:
        print('Falta o pyserial: rode  pip install pyserial')
        return 1
    if not a.pc or not a.clp:
        p.error('informe --pc e --clp (ex.: --pc COM11 --clp COM3)')
    os.makedirs(a.pasta, exist_ok=True)
    nome = ''.join(c if c.isalnum() or c in '-_' else '_' for c in a.nome)
    base = os.path.join(a.pasta, dt.datetime.now().strftime('%Y-%m-%d_%H%M%S_') + nome)
    try:
        pc, clp = abrir(a.pc, a), abrir(a.clp, a)
    except Exception as e:
        print(f'Não consegui abrir as portas: {e}')
        return 1
    print(f'Espiando {a.pc} ⇄ {a.clp} a {a.baud} bps {a.bits}{a.paridade}{a.stop}. Arquivos: {base}.txt/.csv. Ctrl+C para parar.\n')
    rodar(pc, clp, base, a.pausa)
    pc.close(); clp.close()
    return 0


if __name__ == '__main__':
    sys.exit(main())
