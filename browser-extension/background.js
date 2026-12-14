/* Playback state and visible chat panels are sent only to the app on this computer. */
const api = globalThis.browser || globalThis.chrome;
const states = new Map();
const liveStates = new Map();
const youtubeFrames = new Map();
const siteFrames = new Map();
const pendingVotes = new Set();
const pendingPolls = new Set();
const client = crypto.randomUUID();
const endpoints = [37367, 37368].map(port => ({port, socket:null, retry:null, ready:false}));
const desktop = endpoints[0];
const browserChats = new Map();
const browserChatChoices = new Map();
const signInReturns = new Map();
const signInReturnPrefix = "youtube-sign-in-return:";
const signInReturnsLoaded = api.storage.session?.get(null).then(items => {
  for (const [key, value] of Object.entries(items)) {
    if (!key.startsWith(signInReturnPrefix)) continue;
    if (value.expires > Date.now()) signInReturns.set(Number(key.slice(signInReturnPrefix.length)), value);
    else api.storage.session.remove(key).catch(() => {});
  }
}).catch(() => {}) ?? Promise.resolve();
let browserChatSettings = {}, pairingFailed = false;
const browserSettingsLoaded = api.storage.local.get(["replaceLiveChat", "browserChatCode"])
  .then(settings => { browserChatSettings = settings; }).catch(() => {});

function chatUrl(raw, replay) { return replay ? vodUrl(raw) : liveUrl(raw); }
function chatState(tab, replay) { return (replay ? states : liveStates).get(tab); }
function saveSignInReturn(tab, state) {
  const key = signInReturnPrefix + tab;
  if (state) {
    signInReturns.set(tab, state);
    return api.storage.session?.set({[key]:state}).catch(() => {});
  }
  if (signInReturns.delete(tab)) return api.storage.session?.remove(key).catch(() => {});
}
function showBrowserChat(tab, url) {
  const choice = browserChatChoices.get(tab);
  return choice?.url === url ? choice.show : browserChatSettings.replaceLiveChat === true;
}
function sendChatVisibility(tab, chat) {
  api.tabs.sendMessage(tab, {type:"browser-chat-visibility", session:chat.session,
    visible:chat.rendered && chat.ready && showBrowserChat(tab, chat.url)}, {frameId:0}).catch(() => {});
}

function closeBrowserChat(tab) {
  const chat = browserChats.get(tab);
  if (!chat) return;
  browserChats.delete(tab);
  if (chat.port) chat.port.disconnect();
  if (chat.mixed) sendTo(desktop, {type:"browser-chat", op:"close", tab, session:chat.session, request:0});
}

async function chooseMixedChat(tab, chat, submittedCode) {
  if (submittedCode !== undefined) {
    if (typeof submittedCode !== "string" || !/^[a-f0-9]{64}$/.test(submittedCode)) return;
    await api.storage.local.set({browserChatCode:submittedCode});
    browserChatSettings.browserChatCode = submittedCode;
    pairingFailed = false;
  }
  if (browserChats.get(tab) !== chat) return;
  const needsCode = !browserChatSettings.browserChatCode || pairingFailed;
  const online = desktop.ready && desktop.browserChat;
  if (needsCode || !online) {
    browserChatChoices.set(tab, {url:chat.url, show:true, mixed:true});
    chat.port.postMessage({type:"mixed-setup", needsCode, online, rejected:pairingFailed});
    return;
  }
  browserChatChoices.set(tab, {url:chat.url, show:true, mixed:true});
  chat.port.postMessage({type:"mixed-ready"});
  api.tabs.sendMessage(tab, {type:"browser-chat-mode-changed"}, {frameId:0}).catch(() => {});
}

api.storage.onChanged.addListener((changes, area) => {
  if (area !== "local") return;
  for (const key of ["replaceLiveChat", "browserChatCode"]) {
    if (!changes[key]) continue;
    browserChatSettings[key] = changes[key].newValue;
    pairingFailed = false;
    if (key === "replaceLiveChat") browserChatChoices.clear();
    else for (const [tab, choice] of browserChatChoices)
      if (choice.rejected) browserChatChoices.set(tab, {url:choice.url, show:choice.show});
    for (const [tab, chat] of browserChats) if (key === "replaceLiveChat" || chat.mixed) closeBrowserChat(tab);
  }
});

api.runtime.onConnect.addListener(port => {
  const tab = port.sender?.tab?.id, chat = browserChats.get(tab);
  if (!chat || chat.port || port.name !== "live-chat:" + chat.session ||
      !Number.isInteger(port.sender.frameId) || port.sender.frameId <= 0 ||
      port.sender.url?.split("#")[0] !== api.runtime.getURL("chat.html") ||
      (port.sender.tab.url && chatUrl(port.sender.tab.url, chat.replay) !== chat.url) ||
      chatState(tab, chat.replay)?.url !== chat.url || (chat.mixed && (!desktop.ready || !desktop.browserChat))) {
    port.disconnect(); return;
  }
  chat.port = port;
  if (chat.mixed) {
    sendTo(desktop, {type:"browser-chat", op:"open", tab, session:chat.session, request:0,
      url:chat.url, replay:false, websiteAnchor:true, code:browserChatSettings.browserChatCode});
  } else {
    chat.opened = true;
    port.postMessage({type:"open", status:200});
  }
  port.onDisconnect.addListener(() => { if (browserChats.get(tab) === chat) closeBrowserChat(tab); });
  port.onMessage.addListener(message => {
    if (!chat.opened || browserChats.get(tab) !== chat || chatState(tab, chat.replay)?.url !== chat.url) return;
    if (message?.type === "website-chat") {
      browserChatChoices.set(tab, {...browserChatChoices.get(tab), url:chat.url, show:false});
      sendChatVisibility(tab, chat);
      return;
    }
    if (message?.type === "mixed-chat" || message?.type === "site-chat") {
      if (chat.replay || !chat.rendered || !showBrowserChat(tab, chat.url)) return;
      if (message.type === "mixed-chat") {
        chooseMixedChat(tab, chat, message.code).catch(() => {
          if (browserChats.get(tab) === chat) chat.port.postMessage({type:"mixed-setup", online:false});
        });
      } else {
        browserChatChoices.set(tab, {url:chat.url, show:true, mixed:false});
        api.tabs.sendMessage(tab, {type:"browser-chat-mode-changed"}, {frameId:0}).catch(() => {});
      }
      return;
    }
    if (message?.type === "state-rendered") {
      if (!chat.rendered && chat.ready) {
        chat.rendered = true;
        sendChatVisibility(tab, chat);
      }
      return;
    }
    if (!Number.isSafeInteger(message?.request) || message.request <= 0 || message.request > 2147483647 ||
        !["GET","POST"].includes(message.method) || typeof message.path !== "string" || message.path.length > 1024 ||
        !message.path.startsWith("/api/")) return;
    if (chat.pending.has(message.request)) return;
    if (JSON.stringify(message).length > 8000)
      return sendBrowserReply(tab, chat, message.request, 413, {error:"Request too large."});
    if (chat.pending.size >= 8)
      return sendBrowserReply(tab, chat, message.request, 429, {error:"Chat is busy. Try again."});
    if (message.method === "POST" && !showBrowserChat(tab, chat.url))
      return sendBrowserReply(tab, chat, message.request, 403, {error:"Action unavailable."});
    routeBrowserChat(tab, chat, message);
  });
});

function sendBrowserReply(tab, chat, request, status, body, state = false) {
  if (browserChats.get(tab) !== chat || !chat.port) return;
  const path = chat.pending.get(request)?.url.pathname;
  chat.pending.delete(request);
  if (chat.mixed && status === 200 && ["/api/user-history", "/api/thread"].includes(path) && Array.isArray(body?.messages)) {
    // Detail views return platform IDs. Only retained rows have a matching mixed-chat action target.
    const ids = new Map(chat.log.rows.map(row => [row.message.source + ":" + row.original, row.message.seq]));
    body = {...body, messages:body.messages.map(m => ({...m, seq:ids.get(m.source + ":" + m.seq) || 0}))};
  }
  if (state && status === 200) {
    chat.sources = body.sources || [];
    const ready = (body?.ready ?? body?.live) === true;
    if (chat.ready && !ready) {
      chat.rendered = false;
      chat.ready = false;
      sendChatVisibility(tab, chat);
    } else chat.ready = ready;
    chat.updated = Date.now();
  }
  chat.port.postMessage({type:"reply", request, status, body});
}

async function browserChatResponse(data) {
  const chat = browserChats.get(data.tab);
  if (!chat?.port || chat.session !== data.session) return;
  if (data.request === 0) {
    chat.opened = data.status === 200;
    if (data.status === 401) {
      pairingFailed = true;
      browserChatChoices.set(data.tab, {url:chat.url, show:true, mixed:false, rejected:true});
    }
    chat.port.postMessage({type:"open", status:data.status, body:data.body});
    if (!chat.opened) closeBrowserChat(data.tab);
    return;
  }
  const pending = chat.pending.get(data.request);
  if (!pending) return;
  if (data.status === 401) pairingFailed = true;
  const state = pending.url.pathname === "/api/state";
  try {
    let body = state && data.status === 200 ? await mixedState(data.tab, chat, pending.url, data.body) : data.body;
    const group = pending.url.searchParams.get("group");
    const source = chat.sources?.find(item => item.key === pending.url.searchParams.get("source"));
    if (data.status === 200 && pending.url.pathname === "/api/emotes" && group && source?.site &&
        (group !== "subs" || !body.account)) {
      const website = await siteCall(data.tab, source, false, {action:"emotes", group});
      if (website?.status === 200) {
        const emotes = new Map([...(website.body.emotes || []), ...(body.emotes || [])].map(emote => [emote.name, emote]));
        body = {...body, emotes:[...emotes.values()]};
      }
    }
    sendBrowserReply(data.tab, chat, data.request, data.status, body, state);
  } catch (_) {
    sendBrowserReply(data.tab, chat, data.request, 503, {error:"Waiting for the website chat…"});
  }
  if (data.status === 401) closeBrowserChat(data.tab);
}

function safeAvatar(value) {
  if (typeof value !== "string" || value.length > 1400) return "";
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.port && !url.username && !url.password ? url.href : "";
  } catch (_) { return ""; }
}

function siteSource(url, replay, title = "", name = "", metadata = {}) {
  const page = new URL(url);
  const platform = page.hostname.endsWith("youtube.com") ? "youtube" : page.hostname.endsWith("twitch.tv") ? "twitch" : "kick";
  const id = platform === "youtube" ? page.searchParams.get("v") : page.pathname.split("/").filter(Boolean).at(-1);
  const key = replay ? platform + "-replay:" + id : platform === "youtube" ? id : platform + ":" + id;
  const label = platform === "youtube" ? "YouTube" : platform === "twitch" ? "Twitch" : "Kick";
  name ||= metadata.name || (platform !== "youtube" && !replay ? id : label);
  return {key, platform, url, site:true, name, title, avatar:metadata.avatar, accountAvatar:metadata.accountAvatar,
    headerText:(replay ? "VOD - " : "") + (title || name), stream:metadata};
}

async function siteCall(tab, source, replay, details) {
  const youtube = source.platform === "youtube";
  const frame = youtube ? siteFrames.get(tab) : {frameId:0};
  if (!frame || (youtube && (frame.url !== source.url || frame.replay !== replay)))
    return {status:503, body:{error:"Waiting for the website chat…"}};
  try {
    return await api.tabs.sendMessage(tab, {type:"site-chat-request", ...details, url:source.url,
      key:source.key, replay, seek:states.get(tab)?.seekRevision || 0}, {frameId:frame.frameId});
  } catch (_) {
    return {status:503, body:{error:"Waiting for the website chat…"}};
  }
}

function sitePanels(tab, source, panes = []) {
  const chat = liveStates.get(tab)?.chat;
  const panels = [...panes];
  for (const kind of ["pin", "poll", "prediction", "hype"]) {
    const part = chat?.[kind];
    if (!part?.text || panels.some(item => item.kind === kind)) continue;
    const body = kind === "pin" ? {text:part.text, emotes:(part.native_emotes || []).map(emote =>
      ({start:emote.start, end:emote.end, name:emote.code, url:emote.urls[0]}))} : undefined;
    panels.push({...part, body, source:source.key, kind, ended:part.state === "ended", golden:part.kind === "golden_kappa"});
  }
  return panels;
}

async function siteState(tab, chat, after, revision) {
  const source = siteSource(chat.url, chat.replay, chat.title, liveStates.get(tab)?.name, chat.metadata);
  const result = await siteCall(tab, source, chat.replay, {action:"state", after, revision});
  const state = result?.status === 200 ? result.body : {};
  const active = liveStates.get(tab);
  if (active?.url === chat.url && active.live) source.stream = {...source.stream, live:true};
  source.readOnly = chat.replay || state.readOnly !== false;
  const youtube = source.platform === "youtube";
  source.canSignIn = youtube && !chat.replay && source.readOnly && chat.metadata?.signedOut === true;
  source.openWebsiteChat = youtube && !chat.replay && source.readOnly && !source.canSignIn;
  if (state.readOnly && !chat.replay) {
    source.modes = !youtube || source.canSignIn ? "Sign in on the website to chat." :
      state.restriction || "YouTube chat input is unavailable.";
  }
  return {...state, sources:[source], live:!chat.replay, replay:chat.replay, ready:state.ready === true,
    panels:chat.replay ? [] : sitePanels(tab, source, state.panels),
    pairingRejected:browserChatChoices.get(tab)?.rejected === true};
}

async function mixedState(tab, chat, url, desktopState) {
  const mix = chat.log ||= {after:0, revision:1, deskAfter:0, deskRevision:0, siteAfter:0, siteRevision:0, rows:[]};
  const website = await siteState(tab, chat, mix.siteAfter, mix.siteRevision);
  const anchor = website.sources[0];
  anchor.creator = desktopState.anchor || anchor.key;
  anchor.subscriberEmotes = desktopState.subscriberEmotes === true;
  const others = (desktopState.sources || []).filter(source => source.key !== anchor.key && source.url !== anchor.url);
  const linked = new Set(others.map(source => source.key));
  const headers = desktopState.channelHeaders || [];
  for (const source of [anchor, ...others]) {
    const header = headers.find(row => row.creator === source.creator);
    if (!header) continue;
    const websiteFields = Object.fromEntries(Object.entries(source.stream || {}).filter(([, value]) => value != null && value !== ""));
    source.avatar ||= header.avatar;
    source.title ||= header.title;
    source.stream = {...header.stream, ...websiteFields};
  }
  const activeCreators = new Set([anchor.creator, ...others.map(source => source.creator)]);
  const offlineHeaders = headers.filter(row => row.stream?.live === false && !activeCreators.has(row.creator));
  const roster = JSON.stringify([anchor.key, anchor.readOnly, ...linked]);
  const refresh = website.reset || desktopState.reset || roster !== mix.roster;
  mix.roster = roster;
  mix.deskAfter = desktopState.after || 0;
  mix.deskRevision = desktopState.revision || 0;
  if (website.ready) {
    mix.siteAfter = website.after || 0;
    mix.siteRevision = website.revision || 0;
  }
  // Reconcile refreshed rows in place. An edit on one platform must not reorder
  // the entire conversation or invalidate replies to the other messages.
  const rows = [], incoming = new Map();
  const id = (site, source, seq) => Number(site) + ":" + source + ":" + seq;
  for (const [site, batch] of [[true, website.messages], [false, desktopState.messages]]) {
    for (const message of batch || []) {
      if (!site && !linked.has(message.source)) continue;
      incoming.set(id(site, message.source, message.seq), {site, original:message.seq, message});
    }
  }
  if (refresh) {
    mix.revision++;
    for (const entry of mix.rows) {
      const {site, original, message} = entry;
      if (!site && !linked.has(message.source)) continue;
      const key = id(site, message.source, original);
      const update = incoming.get(key);
      if (update) {
        if (site && website.logId !== mix.logId) continue;
        rows.push({...update, message:{...update.message, seq:message.seq}});
        incoming.delete(key);
      } else if (!(site ? website.reset : desktopState.reset)) rows.push(entry);
    }
  } else rows.push(...mix.rows);
  if (website.ready) mix.logId = website.logId;
  for (const entry of incoming.values()) {
    rows.push({...entry, message:{...entry.message, seq:++mix.after}});
  }
  mix.rows = rows.slice(-250);
  const reset = mix.revision !== Number(url.searchParams.get("revision"));
  return {...desktopState, mixed:true, ready:website.ready, live:true,
    sources:[anchor, ...others.map(source => ({...source, readOnly:false}))],
    offlineHeaders,
    panels:[...website.panels, ...(desktopState.panels || []).filter(panel => linked.has(panel.source))],
    after:mix.after, revision:mix.revision, reset,
    messages:mix.rows.filter(row => reset || row.message.seq > Number(url.searchParams.get("after"))).map(row => row.message)};
}

function nativeAction(tab, chat, message, url) {
  const action = url.pathname.slice("/api/".length);
  const key = message.body?.source || url.searchParams.get("source");
  const seq = Number(message.body?.seq || url.searchParams.get("seq"));
  const row = seq && chat.log?.rows.find(entry => entry.message.seq === seq);
  const target = chat.sources?.find(source => source.key === key);
  if (chat.mixed && seq && (!row || row.message.source !== key || row.site !== !!target?.site))
    return Promise.resolve({status:409, body:{error:"Message is no longer available."}});
  if (action === "youtube-sign-in" && message.method === "POST") {
    if (!target?.site || !target.canSignIn) return Promise.resolve({status:409, body:{error:"Action unavailable."}});
    return signInReturnsLoaded.then(async () => {
      await saveSignInReturn(tab, {url:target.url, expires:Date.now() + 15 * 60 * 1000, navigated:false,
        mixed:browserChatChoices.get(tab)?.mixed});
      const result = await api.tabs.sendMessage(tab, {type:"youtube-site-sign-in",
        video:new URL(target.url).searchParams.get("v")}, {frameId:0}).catch(() => null);
      if (result?.ok) return {status:200, body:result};
      saveSignInReturn(tab);
      return {status:409, body:{error:"Sign in on the website to chat."}};
    });
  }
  if (action === "send") {
    if (message.method !== "POST" || chat.replay || !target)
      return Promise.resolve({status:403, body:{error:"Invalid channel."}});
    const destinations = target.site ? [tab] : [...liveStates].filter(([, state]) => state.url === target.url).map(([id]) => id);
    if (destinations.length !== 1)
      return Promise.resolve({status:409, body:{error:"Open this channel on its website before sending."}});
    if (message.body.seq && chat.mixed && row.message.deleted)
      return Promise.resolve({status:409, body:{error:"The original message is no longer available for replies."}});
    const reply = row && !row.site ? {login:row.message.login || row.message.name, text:row.message.text} : null;
    return siteCall(destinations[0], target, false, {action,
      body:{text:message.body.text, seq:reply ? 0 : row?.original ?? message.body.seq, reply}});
  }
  if (action === "state" && !chat.mixed)
    return siteState(tab, chat, url.searchParams.get("after"), url.searchParams.get("revision")).then(body => ({status:200, body}));
  if (action === "config" && !chat.mixed)
    return Promise.resolve({status:200, body:{language:(globalThis.navigator?.language || "").toLowerCase().startsWith("pt") ? "pt-BR" : "en"}});
  if (target?.site && !chat.replay && message.method === "POST" && ["vote", "predict", "open-prediction"].includes(action))
    return siteEngagement(tab, target, action, message.body);
  const group = url.searchParams.get("group");
  if (target?.site && chat.mixed && action === "emotes" && message.method === "GET" && group) return null;
  if (target?.site && ["emotes", "completion", "user-history", "profile"].includes(action))
    return siteCall(tab, target, chat.replay, {action, group, prefix:url.searchParams.get("prefix"),
      seq:row?.original ?? url.searchParams.get("seq"), mention:url.searchParams.get("mention")});
  if (!chat.mixed || target?.site) return Promise.resolve({status:404, body:{error:"Action unavailable."}});
  return null;
}

async function routeBrowserChat(tab, chat, message) {
  const url = new URL(message.path, "https://local.invalid");
  chat.pending.set(message.request, {url, at:Date.now()});
  const state = url.pathname === "/api/state";
  try {
    const native = nativeAction(tab, chat, message, url);
    if (native) {
      const response = await native;
      sendBrowserReply(tab, chat, message.request, response?.status || 503, response?.body, state);
      return;
    }
    const query = new URLSearchParams(url.search);
    let body = message.body;
    if (state) {
      query.set("after", chat.log?.deskAfter || 0);
      query.set("revision", chat.log?.deskRevision || 0);
    }
    const seq = Number((body?.seq || query.get("seq")) || 0);
    if (seq) {
      const row = chat.log?.rows.find(entry => entry.message.seq === seq && !entry.site);
      if (!row) { sendBrowserReply(tab, chat, message.request, 404, {error:"Message is no longer available."}); return; }
      if (body?.seq) body = {...body, seq:row.original};
      else query.set("seq", row.original);
    }
    const path = url.pathname + (query.size ? "?" + query : "");
    sendTo(desktop, {type:"browser-chat", op:"request", tab, session:chat.session, url:chat.url, replay:false,
      request:message.request, method:message.method, path, body});
  } catch (_) {
    sendBrowserReply(tab, chat, message.request, 503, {error:"Action unavailable."});
  }
}
function status() {
  if ([...browserChats.values()].some(chat => chat.ready && chat.rendered && !chat.mixed))
    return "Browser chat active";
  if (endpoints.some(endpoint => endpoint.ready)) return "Connected";
  if (!states.size && !liveStates.size) return "Waiting for a stream";
  return endpoints.some(endpoint => endpoint.socket) ? "Connecting…" : "Waiting for the app";
}

async function siteEngagement(tab, source, action, body) {
  const kind = action === "vote" ? "poll" : "prediction";
  const current = liveStates.get(tab)?.chat?.[kind];
  const invalid = {status:409, body:{error:"Action unavailable."}};
  if (!current?.text || (action !== "vote" && source.platform !== "twitch")) return invalid;
  const channel = source.platform === "youtube" ? new URL(source.url).searchParams.get("v") : source.key.split(":")[1];
  if (action === "open-prediction") {
    await api.tabs.sendMessage(tab, {type:"open-panel", kind, channel}, {frameId:0});
    return {status:200, body:{ok:true}};
  }
  if (current.state !== "open" || current.text !== body?.question ||
      !current.choices.some(choice => choice.id === body.choice && choice.label === body.label)) return invalid;
  if (action === "predict" && (!Number.isInteger(body.points) || body.points < 1 || body.points > 250000)) return invalid;
  const frameId = source.platform === "youtube" ? siteFrames.get(tab)?.frameId : 0;
  const operation = action === "vote" ? "vote-poll" : "place-prediction";
  const pending = operation + ":" + tab;
  if (frameId === undefined || pendingPolls.has(pending)) return invalid;
  pendingPolls.add(pending);
  try {
    const result = await api.tabs.sendMessage(tab, {type:operation, platform:source.platform, channel,
      question:current.text, label:body.label, choice:body.choice, points:body.points}, {frameId});
    return {status:200, body:result || {status:"unavailable"}};
  } finally {
    pendingPolls.delete(pending);
  }
}
function vodUrl(raw) {
  let u; try { u = new URL(raw); } catch (_) { return ""; }
  if (u.protocol !== "https:" || u.username || u.password || (u.port && u.port !== "443")) return "";
  const host = u.hostname.toLowerCase();
  if (["www.youtube.com", "youtube.com", "m.youtube.com"].includes(host) && u.pathname === "/watch") {
    const id = u.searchParams.get("v") || "";
    return /^[A-Za-z0-9_-]{11}$/.test(id) ? "https://www.youtube.com/watch?v=" + id : "";
  }
  if (["www.twitch.tv", "twitch.tv", "m.twitch.tv"].includes(host)) {
    const match = u.pathname.match(/^\/videos\/([0-9]{1,20})\/?$/);
    return match ? "https://www.twitch.tv/videos/" + match[1] : "";
  }
  if (["kick.com", "www.kick.com"].includes(host)) {
    const match = u.pathname.match(/^\/([A-Za-z0-9_-]{1,80})\/videos\/([a-f0-9-]{36})\/?$/i);
    return match ? "https://kick.com/" + match[1].toLowerCase() + "/videos/" + match[2].toLowerCase() : "";
  }
  return "";
}
function liveUrl(raw) {
  let u; try { u = new URL(raw); } catch (_) { return ""; }
  if (u.protocol !== "https:" || u.username || u.password || (u.port && u.port !== "443")) return "";
  const host = u.hostname.toLowerCase();
  if (["www.youtube.com", "youtube.com", "m.youtube.com"].includes(host)) {
    const match = u.pathname.match(/^\/live\/([A-Za-z0-9_-]{11})\/?$/);
    const id = u.pathname === "/watch" ? (u.searchParams.get("v") || "") : (match?.[1] || "");
    return /^[A-Za-z0-9_-]{11}$/.test(id) ? "https://www.youtube.com/watch?v=" + id : "";
  }
  const twitch = ["www.twitch.tv", "twitch.tv", "m.twitch.tv"].includes(host);
  const kick = ["www.kick.com", "kick.com"].includes(host);
  if (!twitch && !kick) return "";
  const match = u.pathname.match(twitch ? /^\/(?:popout\/)?([A-Za-z0-9_]{1,25})(?:\/chat)?\/?$/ : /^\/([A-Za-z0-9_-]{1,80})\/?$/);
  if (!match || ["directory","downloads","jobs","login","p","settings","signup","subscriptions","turbo","videos","wallet","categories","browse","search"].includes(match[1].toLowerCase())) return "";
  return (twitch ? "https://www.twitch.tv/" : "https://kick.com/") + match[1].toLowerCase();
}
function youtubeChatUrl(raw) {
  let url; try { url = new URL(raw); } catch (_) { return ""; }
  if (url.protocol !== "https:" || url.username || url.password || (url.port && url.port !== "443") ||
      !["www.youtube.com", "youtube.com", "m.youtube.com"].includes(url.hostname.toLowerCase()) || url.pathname !== "/live_chat") return "";
  return url;
}
function youtubeChatId(raw) {
  const url = youtubeChatUrl(raw);
  if (!url) return "";
  const id = url.searchParams.get("v") || "";
  return /^[A-Za-z0-9_-]{11}$/.test(id) ? id : "";
}
function panel(value) {
  if (!value || typeof value !== "object" || typeof value.text !== "string") return {};
  const text=value.text.slice(0,800), native_emotes=[];
  for (const e of Array.isArray(value.native_emotes) ? value.native_emotes.slice(0,12) : []) {
    if (!e || !Number.isInteger(e.start) || !Number.isInteger(e.end) || e.start < 0 || e.end <= e.start ||
        e.end > text.length || typeof e.code !== "string" || text.slice(e.start,e.end) !== e.code || !Array.isArray(e.urls)) continue;
    let url; try { url=new URL(e.urls[0]); } catch (_) { continue; }
    if (url.protocol !== "https:" || url.username || url.password || (url.port && url.port !== "443") || url.href.length > 240) continue;
    native_emotes.push({start:e.start,end:e.end,code:e.code,urls:[url.href]});
  }
  return {text,name:typeof value.name === "string" ? value.name.slice(0,100) : "",native_emotes,
       options:typeof value.options === "string" ? value.options.slice(0,800) : "",
       state:["open","voted","ended","unavailable"].includes(value.state) ? value.state : "unavailable",
       choices:Array.isArray(value.choices) ? value.choices.slice(0,10).filter(c => c &&
         typeof c.id === "string" && /^[a-z0-9_-]{1,128}$/i.test(c.id) &&
         typeof c.label === "string" && c.label.length > 0 && c.label.length <= 100)
         .map(c => ({id:c.id,label:c.label})) : []};
}
function sendTo(endpoint, data) {
  if (endpoint.socket?.readyState === WebSocket.OPEN && endpoint.ready) endpoint.socket.send(JSON.stringify(data));
}
function send(data) { for (const endpoint of endpoints) sendTo(endpoint, data); }
function connectEndpoint(endpoint) {
  if (endpoint.socket || endpoint.retry || (!states.size && !liveStates.size)) return;
  let ws;
  try { ws = new WebSocket(`ws://127.0.0.1:${endpoint.port}/`); }
  catch (_) { endpoint.retry=setTimeout(()=>{endpoint.retry=null;connectEndpoint(endpoint);},3000); return; }
  endpoint.socket = ws;
  ws.onopen = () => ws.send(JSON.stringify({type:"hello", client}));
  ws.onmessage = event => {
    let data; try { data = JSON.parse(event.data); } catch (_) { return; }
    if (endpoint.socket !== ws) return;
    if (data.type === "browser-chat-result" && endpoint === desktop) {
      browserChatResponse(data); return;
    }
    if (data.type === "sync-request" && endpoint.ready) {
      for (const state of states.values()) sendTo(endpoint, {...state, seek:false});
      for (const state of liveStates.values()) sendTo(endpoint, state);
      for (const tab of new Set([...states.keys(), ...liveStates.keys()]))
        api.tabs.sendMessage(tab,{type:"sync-now"}).catch(()=>{});
      return;
    }
    if (data.type === "open-panel" && endpoint.ready) {
      const tab=data.tab, channel=typeof data.channel === "string" ? data.channel.toLowerCase() : "";
      if (!Number.isInteger(tab) || !/^[a-z0-9_]{1,25}$/.test(channel) ||
          !["poll","prediction"].includes(data.kind) || liveStates.get(tab)?.url !== "https://www.twitch.tv/"+channel) return;
      api.tabs.update(tab,{active:true}).then(info=>api.windows.update(info.windowId,{focused:true})).catch(()=>{});
      api.tabs.sendMessage(tab,{type:"open-panel",kind:data.kind,channel}).catch(()=>{});
      return;
    }
    if (data.type === "vote-poll" && endpoint.ready) {
      const tab=data.tab;
      const platform=data.platform || "twitch";
      const channel=typeof data.channel === "string" ? (platform === "youtube" ? data.channel : data.channel.toLowerCase()) : "";
      const request=typeof data.request === "string" ? data.request : "";
      const allowed=platform === "twitch" ? /^[a-z0-9_]{1,25}$/.test(channel) :
        platform === "kick" ? /^[a-z0-9_-]{1,80}$/.test(channel) :
        platform === "youtube" && /^[A-Za-z0-9_-]{11}$/.test(channel);
      if (!Number.isInteger(tab) || !allowed ||
          !/^[a-f0-9-]{36}$/i.test(request) || pendingVotes.has(request)) return;
      let ownsPoll=false;
      const finish = status => {
        pendingVotes.delete(request);
        if (ownsPoll) pendingPolls.delete(pollKey);
        sendTo(endpoint, {type:"poll-result",request,tab,status});
      };
      const pollKey=platform + ":" + tab + ":" + data.question;
      const state=liveStates.get(tab);
      const origin=platform === "kick" ? "https://kick.com/" : platform === "youtube" ?
        "https://www.youtube.com/watch?v=" : "https://www.twitch.tv/";
      if (!state || state.url !== origin+channel) { finish("tab_closed"); return; }
      const frame=youtubeFrames.get(tab);
      if (platform === "youtube" && (!frame || frame.video !== channel || Date.now()-frame.at > 5000)) {
        finish("tab_closed"); return;
      }
      const poll=state.chat?.poll;
      if (!poll || poll.text !== data.question) { finish("changed"); return; }
      if (poll.state === "ended") { finish("ended"); return; }
      if (poll.state === "voted") { finish("already_voted"); return; }
      if (poll.state !== "open" || !poll.choices?.some(c => c.id === data.choice && c.label === data.label)) {
        finish("unavailable"); return;
      }
      // Separate app windows can address the same tab; do not submit twice.
      if (pendingPolls.has(pollKey)) { sendTo(endpoint, {type:"poll-result",request,tab,status:"unavailable"}); return; }
      pendingVotes.add(request);
      pendingPolls.add(pollKey);
      ownsPoll=true;
      const message={type:"vote-poll",platform,channel,question:poll.text,choice:data.choice,label:data.label};
      const action=platform === "youtube" ? api.tabs.sendMessage(tab,message,{frameId:frame.frameId}) : api.tabs.sendMessage(tab,message);
      action
        .then(result => finish(["confirmed","already_voted","ended","changed","unavailable","uncertain"].includes(result?.status)
          ? result.status : "uncertain"), () => finish("uncertain"));
      return;
    }
    if (data.type === "place-prediction" && endpoint.ready) {
      const tab=data.tab, channel=typeof data.channel === "string" ? data.channel.toLowerCase() : "";
      const request=typeof data.request === "string" ? data.request : "";
      if (!Number.isInteger(tab) || !/^[a-z0-9_]{1,25}$/.test(channel) || !/^[a-f0-9-]{36}$/i.test(request) ||
          !Number.isInteger(data.points) || data.points < 1 || data.points > 250000 || pendingVotes.has(request)) return;
      const key="prediction:" + tab + ":" + data.question;
      const finish=status => {
        pendingVotes.delete(request); pendingPolls.delete(key);
        sendTo(endpoint, {type:"poll-result",request,tab,status});
      };
      const state=liveStates.get(tab), prediction=state?.chat?.prediction;
      if (!state || state.url !== "https://www.twitch.tv/" + channel) {
        sendTo(endpoint,{type:"poll-result",request,tab,status:"tab_closed"}); return;
      }
      if (!prediction || prediction.text !== data.question) {
        sendTo(endpoint,{type:"poll-result",request,tab,status:"changed"}); return;
      }
      if (prediction.state !== "open" || !prediction.choices?.some(c => c.id === data.choice && c.label === data.label) || pendingPolls.has(key)) {
        sendTo(endpoint,{type:"poll-result",request,tab,status:"unavailable"}); return;
      }
      pendingVotes.add(request); pendingPolls.add(key);
      api.tabs.sendMessage(tab,{type:"place-prediction",channel,question:prediction.text,choice:data.choice,label:data.label,points:data.points})
        .then(result => finish(["needs_confirmation","changed","unavailable","uncertain"].includes(result?.status) ? result.status : "uncertain"),
          () => finish("uncertain"));
      return;
    }
    if (data.type === "kick-role" && endpoint.ready) {
      const tab=data.tab, channel=typeof data.channel === "string" ? data.channel.toLowerCase() : "";
      const request=typeof data.request === "string" ? data.request : "";
      const username=typeof data.username === "string" ? data.username : "";
      const uid=typeof data.uid === "string" ? data.uid : "";
      if (!Number.isInteger(tab) || !/^[a-z0-9_-]{1,80}$/.test(channel) || !/^[a-f0-9-]{36}$/i.test(request) ||
          !/^[a-z0-9_]{1,25}$/i.test(username) || !/^[0-9]{1,20}$/.test(uid) ||
          !["mod","unmod","vip","unvip","og","unog"].includes(data.verb) || pendingVotes.has(request)) return;
      const key="kick-role:" + tab + ":" + username.toLowerCase();
      if (liveStates.get(tab)?.url !== "https://kick.com/" + channel) {
        sendTo(endpoint,{type:"poll-result",request,tab,status:"tab_closed"}); return;
      }
      if (pendingPolls.has(key)) { sendTo(endpoint,{type:"poll-result",request,tab,status:"unavailable"}); return; }
      pendingVotes.add(request); pendingPolls.add(key);
      const finish=status => {
        pendingVotes.delete(request); pendingPolls.delete(key);
        sendTo(endpoint,{type:"poll-result",request,tab,status});
      };
      api.tabs.sendMessage(tab,{type:"kick-role",platform:"kick",channel,username,uid,verb:data.verb})
        .then(result => finish(["confirmed","already_set","changed","unavailable","uncertain"].includes(result?.status) ? result.status : "uncertain"), () => finish("uncertain"));
      return;
    }
    if (data.type !== "ready") return;
    endpoint.ready = true;
    endpoint.browserChat = data.browserChat === true;
    if (endpoint === desktop) pairingFailed = false;
    for (const state of states.values()) sendTo(endpoint, {...state, seek:true});
    for (const state of liveStates.values()) sendTo(endpoint, state);
  };
  ws.onerror = () => { endpoint.ready = false; };
  ws.onclose = () => {
    if (endpoint.socket !== ws) return;
    endpoint.socket = null; endpoint.ready = false;
    if (endpoint === desktop)
      for (const [tab, chat] of browserChats) if (chat.mixed) closeBrowserChat(tab);
    if (states.size || liveStates.size) endpoint.retry = setTimeout(() => {
      endpoint.retry = null; connectEndpoint(endpoint);
    }, 3000);
  };
}
function connect() { for (const endpoint of endpoints) connectEndpoint(endpoint); }
function disconnectAll() {
  for (const endpoint of endpoints) {
    clearTimeout(endpoint.retry); endpoint.retry=null; endpoint.ready=false;
    if (endpoint.socket) { const ws=endpoint.socket; endpoint.socket=null; ws.onclose=null; ws.close(); }
  }
}
function closeTab(tab) {
  closeBrowserChat(tab);
  browserChatChoices.delete(tab);
  youtubeFrames.delete(tab);
  siteFrames.delete(tab);
  const hadVod = states.delete(tab), hadLive = liveStates.delete(tab);
  if (!hadVod && !hadLive) return;
  send({type:"closed", tab});
  if (!states.size && !liveStates.size) {
    disconnectAll();
  }
}
api.runtime.onMessage.addListener((message, sender, respond) => {
  if (message.type === "vod-status" && sender.url?.split("#")[0] === api.runtime.getURL("popup.html")) {
    respond({status:status(), count:new Set([...states.keys(), ...liveStates.keys()]).size,
      replacementReady:desktop.ready && desktop.browserChat, pairingFailed,
      replaced:[...browserChats].some(([tab, chat]) => chat.ready && chat.rendered && showBrowserChat(tab, chat.url))}); return;
  }
  if (!sender.tab || !Number.isInteger(sender.tab.id)) return;
  const tab = sender.tab.id;
  if (message.type === "site-chat-frame") {
    if (!Number.isInteger(sender.frameId) || sender.frameId <= 0) return;
    let frame;
    try { frame = new URL(sender.url); } catch (_) { return; }
    if (frame.href !== message.url || frame.protocol !== "https:" || frame.username || frame.password || frame.port ||
        !["www.youtube.com","m.youtube.com"].includes(frame.hostname) || !/^\/live_chat(?:_replay)?$/.test(frame.pathname)) return;
    const url = liveUrl(message.referrer), supplied = frame.searchParams.get("v");
    if (!url.startsWith("https://www.youtube.com/watch?v=") || (supplied && url !== "https://www.youtube.com/watch?v=" + supplied) ||
        (sender.tab.url && liveUrl(sender.tab.url) !== url)) return;
    const replay = frame.pathname.endsWith("_replay");
    if (chatState(tab, replay)?.url === url) {
      const previous = siteFrames.get(tab);
      const ready = message.ready === true;
      siteFrames.set(tab, {frameId:sender.frameId, url, replay, ready, seenAt:Date.now()});
      if (ready && replay && (previous?.url !== url || !previous?.replay || !previous?.ready))
        api.tabs.sendMessage(tab, {type:"site-replay-available", url}, {frameId:0}).catch(() => {});
    }
    return;
  }
  if (message.type === "youtube-chat-state") {
    if (!Number.isInteger(sender.frameId) || sender.frameId <= 0) return;
    const frameUrl=youtubeChatUrl(sender.url), reportedUrl=youtubeChatUrl(message.url);
    if (!frameUrl || !reportedUrl || frameUrl.href !== reportedUrl.href) return;
    let video=youtubeChatId(sender.url);
    if (!video) {
      if (frameUrl.searchParams.has("v") || !frameUrl.searchParams.get("continuation")) return;
      const watch=liveUrl(message.referrer);
      if (!watch.startsWith("https://www.youtube.com/watch?v=")) return;
      video=watch.slice("https://www.youtube.com/watch?v=".length);
      if (message.video !== video) return;
    }
    const state=liveStates.get(tab);
    if (!state || state.url !== "https://www.youtube.com/watch?v=" + video ||
        (sender.tab.url && liveUrl(sender.tab.url) !== state.url)) return;
    const chat={available:true,poll:panel(message.poll)};
    youtubeFrames.set(tab,{video,frameId:sender.frameId,chat,at:Date.now()});
    const updated={...state,chat}; liveStates.set(tab,updated); send(updated); return;
  }
  if (sender.frameId !== 0) return;
  if (message.type === "browser-chat-pointer-out") {
    const chat = browserChats.get(tab);
    if (chat?.session === message.session && chat.port) chat.port.postMessage({type:"pointer-out"});
    return;
  }
  if (message.type === "browser-chat-probe" || message.type === "browser-chat-enable") {
    browserSettingsLoaded.then(async () => {
      const replay = message.replay === true;
      const url = chatUrl(message.url, replay);
      const sameOrigin = url && new URL(sender.url).origin === new URL(message.url).origin;
      if (!sameOrigin || (sender.tab.url && chatUrl(sender.tab.url, replay) !== url)) { respond({}); return; }
      const youtube = url.startsWith("https://www.youtube.com/");
      const frame = siteFrames.get(tab);
      if (chatState(tab, replay)?.url !== url || (youtube && (!frame?.ready || frame.url !== url ||
          frame.replay !== replay || Date.now() - frame.seenAt > 6000))) {
        closeBrowserChat(tab); respond({}); return;
      }
      if (youtube) await signInReturnsLoaded;
      const returnTo = signInReturns.get(tab);
      if (returnTo && (returnTo.expires <= Date.now() || (!replay && returnTo.navigated && returnTo.url === url))) {
        saveSignInReturn(tab);
        if (returnTo.expires > Date.now())
          browserChatChoices.set(tab, {url, show:true, mixed:returnTo.mixed});
      }
      if (message.type === "browser-chat-enable")
        browserChatChoices.set(tab, {...browserChatChoices.get(tab), url, show:true});
      const mixed = !replay && browserChatChoices.get(tab)?.mixed !== false && desktop.ready &&
        desktop.browserChat && !pairingFailed && !!browserChatSettings.browserChatCode;
      let chat = browserChats.get(tab);
      const now = Date.now();
      if (chat && (chat.url !== url || chat.replay !== replay || chat.mixed !== mixed || [...chat.pending.values()].some(request => now - request.at > 55000) ||
          (chat.port && !chat.opened && now - chat.started > 10000))) {
        closeBrowserChat(tab); chat = null;
      }
      if (!chat && !showBrowserChat(tab, url)) { respond({available:true}); return; }
      if (!chat) {
        chat = {session:crypto.randomUUID(), url, replay, mixed, ready:false, rendered:false, started:now, pending:new Map()};
        browserChats.set(tab, chat);
      }
      chat.title = typeof message.title === "string" ? message.title.slice(0, 300) : "";
      const supplied = message.stream || {};
      const short = (value, size) => typeof value === "string" ? value.trim().slice(0, size) : "";
      chat.metadata = {name:short(supplied.name, 100), avatar:safeAvatar(supplied.avatar),
        category:short(supplied.category, 100), viewers:short(supplied.viewers, 35),
        started:short(supplied.started, 35), duration:short(supplied.duration, 24),
        live:typeof supplied.live === "boolean" ? supplied.live : undefined,
        signedOut:supplied.signedIn !== true && supplied.signedOut === true, accountAvatar:safeAvatar(supplied.accountAvatar)};
      respond({available:true, session:chat.session, replay:chat.replay,
        visible:chat.ready && chat.rendered && showBrowserChat(tab, url) && now - chat.updated < 5000});
    }).catch(() => respond({}));
    return true;
  }
  if (message.type === "vod-close") { closeTab(tab); return; }
  if (message.type === "vod-end" || message.type === "live-end") {
    if (message.type === "live-end") youtubeFrames.delete(tab);
    if (siteFrames.get(tab)?.replay === (message.type === "vod-end")) siteFrames.delete(tab);
    const chat = browserChats.get(tab);
    if (chat && chat.replay === (message.type === "vod-end")) closeBrowserChat(tab);
    const map = message.type === "vod-end" ? states : liveStates;
    if (map.delete(tab)) send({type:message.type === "vod-end" ? "vod-closed" : "live-closed", tab});
    if (!states.size && !liveStates.size) disconnectAll();
    return;
  }
  if (message.type === "live-state") {
    let pageOrigin, currentOrigin;
    try { pageOrigin=new URL(sender.url).origin; currentOrigin=new URL(message.url).origin; } catch (_) { return; }
    // Content scripts survive same-origin SPA navigation; sender.url can still
    // refer to the page on which the script was originally injected.
    const url=pageOrigin === currentOrigin ? liveUrl(message.url) : "";
    if (!url) return;
    if (browserChatChoices.has(tab) && browserChatChoices.get(tab).url !== url) browserChatChoices.delete(tab);
    if (browserChats.has(tab) && browserChats.get(tab).url !== url) closeBrowserChat(tab);
    const name=typeof message.name === "string" ? message.name.trim().slice(0,100) : "";
    const state={type:"live-state",tab,url,live:message.live === true && !!name,name};
    if ((url.startsWith("https://www.twitch.tv/") || url.startsWith("https://kick.com/")) && message.chat && typeof message.chat === "object") {
      const hype=panel(message.chat.hype);
      if (hype.text && message.chat.hype?.kind === "golden_kappa") hype.kind="golden_kappa";
      state.chat={available:message.chat.available === true,pin:panel(message.chat.pin),
        poll:panel(message.chat.poll),prediction:panel(message.chat.prediction),hype};
      youtubeFrames.delete(tab);
    } else if (url.startsWith("https://www.youtube.com/watch?v=")) {
      if (typeof message.channel_id === "string" && /^UC[A-Za-z0-9_-]{22}$/.test(message.channel_id))
        state.channel_id = message.channel_id;
      const frame=youtubeFrames.get(tab);
      if (frame && url === "https://www.youtube.com/watch?v=" + frame.video && Date.now()-frame.at <= 5000) state.chat=frame.chat;
      else youtubeFrames.delete(tab);
    } else {
      youtubeFrames.delete(tab);
    }
    liveStates.set(tab,state); connect(); send(state);
    if (url.startsWith("https://www.youtube.com/")) signInReturnsLoaded.then(() => {
      const returnTo = signInReturns.get(tab);
      if (returnTo?.navigated && returnTo.url === url && returnTo.expires > Date.now())
        api.tabs.sendMessage(tab, {type:"youtube-sign-in-return", video:new URL(url).searchParams.get("v")}, {frameId:0}).catch(() => {});
    });
    return;
  }
  if (message.type !== "vod-state") return;
  let pageOrigin, currentOrigin;
  try { pageOrigin = new URL(sender.url).origin; currentOrigin = new URL(message.url).origin; } catch (_) { closeTab(tab); return; }
  const url = pageOrigin === currentOrigin ? vodUrl(message.url) : "", seconds = Number(message.seconds);
  if (!url || !Number.isFinite(seconds) || seconds < 0 || seconds > 604800 || typeof message.paused !== "boolean") {
    closeTab(tab); return;
  }
  const previous = states.get(tab);
  if (browserChatChoices.has(tab) && browserChatChoices.get(tab).url !== url) browserChatChoices.delete(tab);
  if (browserChats.has(tab) && browserChats.get(tab).url !== url) closeBrowserChat(tab);
  const seek = message.seek === true || previous?.url !== url;
  const state = {type:"state", tab, url, seconds, paused:message.paused, seek,
    seekRevision:(previous?.seekRevision || 0) + Number(seek)};
  states.set(tab, state); connect(); send(state);
  if (state.seek) states.set(tab, {...state, seek:false});
});
api.tabs.onRemoved.addListener(tab => { closeTab(tab); signInReturnsLoaded.then(() => saveSignInReturn(tab)); });

api.tabs.onUpdated.addListener((tab, info) => {
  if (info.status !== "loading") return;
  signInReturnsLoaded.then(() => {
    const returnTo = signInReturns.get(tab);
    if (returnTo && !returnTo.navigated) saveSignInReturn(tab, {...returnTo, navigated:true});
  });
  closeTab(tab);
});
