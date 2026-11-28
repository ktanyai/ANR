(() => {
  if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost")) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("./sw.js", { scope: "./" })
        .catch(error => console.warn("PWA service worker registration failed:", error));
    });
  }

  let installPrompt = null;
  const button = document.createElement("button");
  button.type = "button";
  button.className = "pwa-install";
  button.setAttribute("aria-label", "Установить приложение на главный экран");
  button.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12m-5-5 5 5 5-5M5 17v3h14v-3"/></svg><span>Установить</span>';
  document.addEventListener("DOMContentLoaded", () => document.body.appendChild(button));

  window.addEventListener("beforeinstallprompt", event => {
    event.preventDefault();
    installPrompt = event;
    button.classList.add("show");
  });

  button.addEventListener("click", async () => {
    if (!installPrompt) return;
    installPrompt.prompt();
    await installPrompt.userChoice;
    installPrompt = null;
    button.classList.remove("show");
  });

  window.addEventListener("appinstalled", () => {
    installPrompt = null;
    button.classList.remove("show");
  });
})();
