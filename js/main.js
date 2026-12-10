/* js/main.js — Ponto de entrada: monta o React depois de carregar a fonte. */
const root = ReactDOM.createRoot(document.getElementById("root"));
// Só desenha o portal depois que a fonte Archivo (carregada no <head>) estiver pronta — evita ver a
// tela com a fonte padrão e depois "pular" para a final. Teto de 2s: se a fonte não chegar (rede
// bloqueada), abre do mesmo jeito, com a fonte padrão, sem travar nada.
function aguardarFonteArchivo() {
  return new Promise((resolve) => {
    let feito = false;
    const fim = () => {
      if (feito) return;
      feito = true;
      resolve();
    };
    setTimeout(fim, 2000);
    try {
      const link = document.getElementById("fonte-archivo");
      const folhaPronta = new Promise((res) => {
        if (!link || link.sheet) return res();
        link.addEventListener("load", () => res());
        link.addEventListener("error", () => res());
      });
      folhaPronta
        .then(() =>
          document.fonts && document.fonts.load
            ? Promise.all([document.fonts.load("900 16px Archivo"), document.fonts.load("700 16px Archivo"), document.fonts.load("400 14px Inter"), document.fonts.load("600 14px Inter")])
            : null,
        )
        .then(fim, fim);
    } catch (e) {
      fim();
    }
  });
}
aguardarFonteArchivo().then(() => {
  root.render(/*#__PURE__*/ React.createElement(GrupoprimaPortal, null));
});
