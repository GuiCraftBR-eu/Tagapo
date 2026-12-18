const api = globalThis.browser || globalThis.chrome;
document.getElementById("version").textContent = "v" + api.runtime.getManifest().version;
const statusLabel = document.getElementById("status");
const pt = (navigator.language || "").toLowerCase().startsWith("pt");
const replace = document.getElementById("replace-chat"), form = document.getElementById("pair-browser");
const input = document.getElementById("browser-code"), forget = document.getElementById("forget-code");
const pairStatus = document.getElementById("pair-status");
const fromSite = location.hash === "#pair";
let hasCode = false;
document.getElementById("pairing-settings").open = fromSite;
const translations = {"Waiting for the app":"Aguardando o aplicativo", "Connecting…":"Conectando…",
  "Connected":"Conectado", "Waiting for a stream":"Aguardando uma transmissão",
  "Browser chat active":"Chat do navegador ativo"};
if (pt) {
  document.documentElement.lang = "pt-BR";
  document.getElementById("intro").textContent = "Selecione Tagapo na página de uma live ou de um VOD para trocar de chat.";
  document.getElementById("privacy").textContent = "O chat de um único site usa as mensagens e a conta conectada nesse site. Pareie o aplicativo para procurar e vincular outros canais ao vivo.";
  document.getElementById("pairing-label").textContent = "Parear aplicativo para chats mistos";
  document.getElementById("replace-label").textContent = "Substituir automaticamente chat ao vivo e replay de VOD";
  document.getElementById("pair-help").textContent = "No aplicativo, abra Configuração da extensão e escolha Parear chat do navegador. Cole o código aqui e mantenha o aplicativo aberto.";
  document.getElementById("code-label").textContent = "Código de pareamento";
  document.getElementById("save-code").textContent = "Salvar código";
  forget.textContent = "Esquecer código";
}
async function loadSettings() {
  const settings = await api.storage.local.get(["replaceLiveChat", "browserChatCode"]);
  replace.checked = settings.replaceLiveChat === true;
  hasCode = !!settings.browserChatCode;
  forget.hidden = !hasCode;
}
replace.addEventListener("change", async () => {
  await api.storage.local.set({replaceLiveChat:replace.checked});
  await loadSettings(); await refresh();
});
form.addEventListener("submit", async event => {
  event.preventDefault();
  const code = input.value.trim().toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(code)) return;
  await api.storage.local.set({browserChatCode:code});
  input.value = "";
  await loadSettings(); await refresh();
});
forget.addEventListener("click", async () => {
  await api.storage.local.remove("browserChatCode");
  await loadSettings(); await refresh();
});
async function refresh() {
  const result = await api.runtime.sendMessage({type:"vod-status"});
  const state = result?.status || "Waiting for a stream";
  statusLabel.dataset.active = String(state === "Connected" || state === "Browser chat active");
  statusLabel.textContent = (pt ? (translations[state] || state) : state) + (result?.count ? ` · ${result.count}` : "");
  pairStatus.textContent = !hasCode ? "" : result?.pairingFailed
    ? (pt ? "Código recusado. Gere outro código no aplicativo." : "Code rejected. Generate a new code in the desktop app.")
    : result?.replacementReady ? (pt ? "Aplicativo conectado." : "Desktop app connected.")
    : (pt ? "Código salvo. Abra o aplicativo para usar chats mistos." : "Code saved. Open the desktop app to use mixed chats.");
}
loadSettings().then(refresh).catch(() => {}); setInterval(() => refresh().catch(() => {}), 1000);
