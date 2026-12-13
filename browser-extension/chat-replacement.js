(() => {
  const extension = globalThis.browser || globalThis.chrome;
  const portuguese = (navigator.language || "").toLowerCase().startsWith("pt");
  let mounted, controls;
  let busy = false, pendingActivation = false, currentKey = "", verifiedReplay = "";

  function chatMode() {
    if (isVodPage()) {
      const youtube = location.hostname.endsWith("youtube.com");
      if (!youtube || youtubeHasReplayChat() || verifiedReplay === new URLSearchParams(location.search).get("v"))
        return "replay";
    }
    return isLiveCandidate() ? "live" : "";
  }

  function viewKey(mode) {
    const video = new URLSearchParams(location.search).get("v") || "";
    return mode ? mode + ":" + location.pathname + "?" + video : "";
  }

  function chatPanel() {
    const youtube = location.hostname.endsWith("youtube.com");
    let selector;
    if (youtube) {
      selector = "ytd-live-chat-frame#chat, ytm-live-chat-frame, ytd-live-chat-frame";
    } else if (location.hostname.endsWith("twitch.tv")) {
      selector = '[data-a-target="right-column-chat-bar"], [data-test-selector="video-chat-room"], ' +
        '[data-test-selector="chat-room-component-layout"], .video-chat, .chat-room';
    } else {
      selector = '#chatroom, #channel-chatroom, [data-testid="chatroom"]';
    }
    return [...document.querySelectorAll(selector)].find(panel => {
      if (panel.clientHeight < 60 || panel.clientWidth < 120 ||
          panel.closest('[hidden], [aria-hidden="true"], [collapsed]') ||
          getComputedStyle(panel).visibility !== "visible") return false;
      if (!youtube) return globalThis.ytChatterinoHasNativeChat?.(panel) === true;
      // YouTube can navigate the native frame without updating its src attribute.
      return [...panel.querySelectorAll('iframe:not([title="YT-Chatterino chat"])')]
        .some(frame => frame.clientWidth >= 100 && frame.clientHeight >= 60 && getComputedStyle(frame).visibility === "visible");
    });
  }

  function restore() {
    mounted?.frame.remove();
    mounted = null;
    if (!controls) return;
    const {button, panel, position, priority} = controls;
    button.remove();
    if (position !== null && panel.style.position === "relative") {
      if (position) panel.style.setProperty("position", position, priority);
      else panel.style.removeProperty("position");
    }
    controls = null;
  }

  function show(visible) {
    if (mounted) mounted.frame.style.visibility = visible ? "visible" : "hidden";
    if (controls) controls.button.style.display = visible ? "none" : "";
  }

  function attachButton(panel) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = "YT-Chatterino";
    button.title = portuguese ? "Abrir chat do YT-Chatterino" : "Open YT-Chatterino chat";
    button.style.cssText = "position:absolute;top:5px;inset-inline-end:44px;z-index:2147483646;" +
      "font:600 12px 'Segoe UI',sans-serif;color:#efeff1;background:#181818;border:1px solid #444;" +
      "border-radius:3px;padding:4px 7px;cursor:pointer;pointer-events:auto;white-space:nowrap";
    const position = getComputedStyle(panel).position === "static" ? panel.style.position : null;
    const priority = panel.style.getPropertyPriority("position");
    if (position !== null) panel.style.setProperty("position", "relative", "important");
    panel.append(button);
    controls = {button, panel, position, priority};
    button.addEventListener("click", event => {
      if (!event.isTrusted) return;
      pendingActivation = true;
      report(true);
      update();
    });
  }

  function mount(panel, session) {
    mounted?.frame.remove();
    const frame = document.createElement("iframe");
    frame.title = "YT-Chatterino chat";
    frame.src = extension.runtime.getURL("chat.html") + "#" + session;
    frame.referrerPolicy = "no-referrer";
    frame.allow = "clipboard-write";
    frame.style.cssText = "position:absolute;inset:0;width:100%;height:100%;z-index:2147483647;border:0;visibility:hidden;background:#000;pointer-events:auto";
    panel.append(frame);
    mounted = {frame, session};
  }

  function resumeChat(event) {
    if (!event.isTrusted || !mounted || event.target === mounted.frame || mounted.frame.style.visibility !== "visible") return;
    extension.runtime.sendMessage({type:"browser-chat-pointer-out", session:mounted.session}).catch(() => {});
  }

  async function update() {
    const mode = chatMode(), key = viewKey(mode);
    if (key !== currentKey) {
      const samePage = key.slice(key.indexOf(":")) === currentKey.slice(currentKey.indexOf(":"));
      restore();
      currentKey = key;
      if (!samePage) pendingActivation = false;
    }
    if (busy || !mode || document.hidden) return;
    const panel = chatPanel();
    if (!panel) { restore(); return; }
    const activate = pendingActivation;
    pendingActivation = false;
    busy = true;
    try {
      const state = await extension.runtime.sendMessage({
        type:activate ? "browser-chat-enable" : "browser-chat-probe", url:location.href, replay:mode === "replay",
        stream:siteStreamMetadata(),
        title:(document.querySelector('ytd-watch-metadata h1, [data-a-target="stream-title"], [data-testid="stream-title"]')?.textContent ||
          document.querySelector('meta[property="og:title"]')?.content || document.title).trim().slice(0, 300)
      });
      if (key !== viewKey(chatMode()) || !panel.isConnected) return;
      if (!state?.available || panel !== chatPanel()) { restore(); return; }
      if (controls?.panel !== panel || !controls.button.isConnected) { restore(); attachButton(panel); }
      if (!state?.session) { mounted?.frame.remove(); mounted = null; show(false); return; }
      if (mounted?.session !== state.session || !mounted.frame.isConnected) mount(panel, state.session);
      show(state.visible === true);
    } catch (_) { restore(); }
    finally {
      busy = false;
      if (pendingActivation) update();
    }
  }
  extension.runtime.onMessage.addListener(message => {
    if (message?.type === "browser-chat-visibility" && message.session === mounted?.session)
      show(message.visible === true);
    if (message?.type === "browser-chat-mode-changed") update();
    if (message?.type === "youtube-sign-in-return" && message.video === new URLSearchParams(location.search).get("v")) update();
    if (message?.type === "site-replay-available" && location.hostname.endsWith("youtube.com")) {
      const id = new URL(message.url).searchParams.get("v");
      if (id && id === new URLSearchParams(location.search).get("v")) {
        verifiedReplay = id;
        update();
      }
    }
  });
  setInterval(update, 650);
  // Crossing into the parent page does not always deliver pointerleave to an out-of-process iframe.
  document.addEventListener("pointerover", resumeChat, {passive:true});
  document.documentElement.addEventListener("pointerleave", resumeChat, {passive:true});
  document.addEventListener("visibilitychange", () => { if (!document.hidden) update(); });
  addEventListener("pagehide", restore);
  extension.storage.onChanged.addListener((changes, area) => {
    if (area !== "local" || !changes.replaceLiveChat) return;
    update();
  });
  update();
})();
