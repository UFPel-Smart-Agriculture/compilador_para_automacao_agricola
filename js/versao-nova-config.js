/* © 2026 Marlon Soares Sigales e Ádamo de Sousa Araújo (ver LICENSE). O que a versão atualizada recolhe neste aplicativo. */
(() => {
  "use strict";
  VersaoNova.iniciar({
    id: "ladder", padrao: true, chave: ".link-central", chaveAntes: true, raiz: "#app .secao:not([hidden])", tela: () => (location.hash.slice(1) || "projeto"),
    fixo: ["#xp-topo", "#sidebar-nivel"],
    menu: { nav: "#sidebar-nav", links: ".sidebar-link", grupo: ".sidebar-grupo", opcionais: [/#missoes/, /#ajuda/] },
    telas: {
      projeto: { frase: "<b>Escolha um exemplo ou comece em branco.</b>", blocos: [/^Rótulos dos dispositivos/] },
      ladder: { frase: "<b>Escolha um elemento, clique na linha e depois em Simular.</b>" },
      arquivo: { frase: "<b>Salve o programa ou grave no CLP.</b>" }
    }
  });
})();
