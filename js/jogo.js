/**
 * © 2026 Editor Ladder — Marlon Soares Sigales e Ádamo de Sousa Araújo. Todos os direitos reservados; copiar, reproduzir ou alterar exige autorização dos autores (ver LICENSE).
 *
 * Jogo de missões (mesmo padrão do Apoio à Escrita de Patentes e da Central de Aplicativos): cada missão
 * cumprida dá XP e uma medalha; o XP sobe o nível. O progresso fica só neste navegador (localStorage).
 * Funções puras (recebem o estado e devolvem o estado novo) para poderem ser testadas sem navegador.
 */

'use strict';

const Jogo = (() => {
    const CHAVE = 'editor-ladder-jogo';
    const VERSAO = 1;

    const NIVEIS = [
        { xp: 0, nome: 'Aprendiz', icone: '🌱' },
        { xp: 40, nome: 'Eletricista', icone: '🔌' },
        { xp: 100, nome: 'Programador(a) de CLP', icone: '🧩' },
        { xp: 180, nome: 'Automatista', icone: '⚙️' },
        { xp: 280, nome: 'Integrador(a)', icone: '🏭' },
        { xp: 400, nome: 'Mestre do ladder', icone: '🏆' }
    ];

    /** Missões, na ordem em que são sugeridas. feita(f) recebe as marcas do estado. dica = o que fazer. */
    const MISSOES = [
        { id: 'contato', icone: '🔘', nome: 'Primeiro contato', bonus: 10, texto: 'Pôr um contato no ladder.', dica: 'Na etapa 2, escolha "Contato NA", digite X000 e clique numa célula.', feita: (f) => f.contato },
        { id: 'bobina', icone: '🧲', nome: 'Primeira bobina', bonus: 10, texto: 'Pôr uma saída (bobina) no ladder.', dica: 'Escolha "Bobina", digite Y000 e clique na linha: a saída vai para a última coluna.', feita: (f) => f.bobina },
        { id: 'simular', icone: '▶️', nome: 'Na prática', bonus: 15, texto: 'Simular o programa e ver uma saída Y acender.', dica: 'Clique em "▶ Simular" e ligue as entradas X.', feita: (f) => f.saidaLigada },
        { id: 'selo', icone: '🔁', nome: 'Selo feito à mão', bonus: 25, texto: 'Montar um selo: um contato Y em paralelo que mantém a própria saída Y ligada.', dica: 'Bobina Y000 com o contato Y000 em paralelo ao botão liga (ligação vertical).', feita: (f) => f.selo },
        { id: 'lista', icone: '📜', nome: 'Por trás do desenho', bonus: 10, texto: 'Ver a lista de instruções gerada do ladder.', dica: 'Abra a etapa 3.', feita: (f) => f.lista },
        { id: 'tempo', icone: '⏱️', nome: 'Senhor(a) do tempo', bonus: 20, texto: 'Na simulação, fazer um temporizador chegar ao fim.', dica: 'Use um temporizador (ex.: T0 K30) e simule até ele fechar o contato.', feita: (f) => f.tempo },
        { id: 'contagem', icone: '🔢', nome: 'Contando peças', bonus: 20, texto: 'Na simulação, fazer um contador chegar ao valor K.', dica: 'Carregue o exemplo "Contador de peças" e acione X000 cinco vezes.', feita: (f) => f.contagem },
        { id: 'exemplos', icone: '📚', nome: 'Curioso(a)', bonus: 15, texto: 'Abrir 3 exemplos diferentes.', dica: 'Etapa 1: carregue os exemplos.', feita: (f) => Object.keys(f.exemplos || {}).length >= 3 },
        { id: 'salvar', icone: '💾', nome: 'Trabalho guardado', bonus: 10, texto: 'Salvar o projeto em arquivo.', dica: 'Use "💾 Salvar projeto" no menu lateral.', feita: (f) => f.salvou },
        { id: 'portao', icone: '🚪', nome: 'Portão sem acidente', bonus: 25, texto: 'Na planta virtual do portão, abrir e fechar o portão inteiro sem nenhum alarme.', dica: 'Aba "Plantas virtuais": carregue o exemplo, simule e use os botões abrir e fechar.', feita: (f) => f.portao },
        { id: 'caixa', icone: '💧', nome: 'Caixa sempre com água', bonus: 25, texto: "Na planta da caixa d'água, a bomba ligar no nível baixo e desligar no alto, sem nenhum alarme.", dica: 'Aba "Plantas virtuais": escolha a caixa, carregue o exemplo, simule e deixe a torneira aberta.', feita: (f) => f.caixa },
        { id: 'esteira', icone: '🏭', nome: 'Separador sem erro', bonus: 25, texto: 'Na esteira separadora, mandar 5 peças metálicas e 5 não metálicas para as caixas certas, sem nenhum alarme.', dica: 'Aba "Plantas virtuais": escolha a esteira, carregue o exemplo, simule e aperte X000 (liga).', feita: (f) => f.esteira },
        { id: 'misturador', icone: '🧪', nome: 'Receita no ponto', bonus: 25, texto: 'No misturador de líquidos, fazer 3 lotes de produto bem misturado e na proporção certa, seguidos e sem alarme.', dica: 'Aba "Plantas virtuais": escolha o misturador, carregue o exemplo, simule e aperte X000 a cada lote.', feita: (f) => f.misturador },
        { id: 'cruzamento', icone: '🚦', nome: 'Trânsito em ordem', bonus: 25, texto: 'No semáforo de cruzamento, completar um ciclo das duas ruas (verde, amarelo, vermelho) com carros passando e sem nenhum alarme.', dica: 'Aba "Plantas virtuais": escolha o cruzamento, carregue o exemplo e simule uns 15 s.', feita: (f) => f.cruzamento },
        { id: 'elevador', icone: '🛗', nome: 'Entrega em todos os andares', bonus: 25, texto: 'No elevador de carga, parar no térreo, no 1º e no 2º andar sem nenhum alarme.', dica: 'Aba "Plantas virtuais": escolha o elevador, carregue o exemplo, simule e chame cada andar (X000, X001, X002).', feita: (f) => f.elevador },
        { id: 'graos', icone: '🌾', nome: 'Safra no ponto', bonus: 30, texto: 'Na unidade de recebimento de grãos, receber um caminhão inteiro e entregar o grão seco a 13 % sem nenhum alarme.', dica: 'Aba "Plantas virtuais": escolha o recebimento de grãos, carregue o exemplo, simule e aperte X000 (OK).', feita: (f) => f.graos },
        { id: 'grande', icone: '🏗️', nome: 'Programa de verdade', bonus: 30, texto: 'Ter um programa com 5 ou mais degraus, sem erros, feito por você.', dica: 'Monte, por exemplo, um semáforo ou uma partida estrela-triângulo.', feita: (f) => f.grande }
    ];

    function novoEstado() { return { v: VERSAO, xp: 0, marcas: { exemplos: {} }, medalhas: {} }; }

    function hoje(d = new Date()) {
        const p = (n) => String(n).padStart(2, '0');
        return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
    }

    /** Completa ou conserta um estado lido do navegador (nunca lança erro). */
    function normalizar(e) {
        const n = novoEstado();
        if (!e || typeof e !== 'object') return n;
        n.xp = Number.isFinite(e.xp) && e.xp >= 0 ? Math.floor(e.xp) : 0;
        if (e.marcas && typeof e.marcas === 'object') {
            Object.entries(e.marcas).forEach(([k, v]) => { if (k !== 'exemplos' && v === true) n.marcas[k] = true; });
            if (e.marcas.exemplos && typeof e.marcas.exemplos === 'object') Object.keys(e.marcas.exemplos).forEach((k) => { n.marcas.exemplos[k] = true; });
        }
        if (e.medalhas && typeof e.medalhas === 'object') Object.entries(e.medalhas).forEach(([k, v]) => { if (MISSOES.some((m) => m.id === k)) n.medalhas[k] = String(v); });
        return n;
    }

    /**
     * Registra um acontecimento: marca = 'contato' | 'bobina' | 'saidaLigada' | 'selo' | 'lista' | 'tempo' | 'contagem' | 'salvou' | 'grande' | 'exemplo'.
     * Devolve { estado, novas } (novas = missões cumpridas agora). Não altera o estado recebido.
     */
    function registrar(estado, marca, valor, dia = hoje()) {
        const e = normalizar(JSON.parse(JSON.stringify(estado)));
        if (marca === 'exemplo') e.marcas.exemplos[String(valor)] = true;
        else if (marca) e.marcas[marca] = true;
        const novas = [];
        MISSOES.forEach((m) => {
            if (!e.medalhas[m.id] && m.feita(e.marcas)) { e.medalhas[m.id] = dia; e.xp += m.bonus; novas.push(m); }
        });
        return { estado: e, novas };
    }

    function nivel(xp) {
        let i = 0;
        NIVEIS.forEach((n, k) => { if (xp >= n.xp) i = k; });
        const atual = NIVEIS[i], prox = NIVEIS[i + 1] || null;
        const pct = prox ? Math.round(100 * (xp - atual.xp) / (prox.xp - atual.xp)) : 100;
        return Object.assign({ indice: i, prox, pct }, atual);
    }

    const proxima = (e) => MISSOES.find((m) => !e.medalhas[m.id]) || null;

    function carregar() {
        try { return normalizar(JSON.parse(localStorage.getItem(CHAVE) || 'null')); } catch (_) { return novoEstado(); }
    }
    function salvar(e) { try { localStorage.setItem(CHAVE, JSON.stringify(e)); } catch (_) { /* navegador sem espaço ou bloqueado */ } }

    return { NIVEIS, MISSOES, novoEstado, normalizar, registrar, nivel, proxima, carregar, salvar, hoje };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = Jogo;
