// Read the chat the website has already rendered and use its own composer.
(() => {
  const extension = globalThis.browser || globalThis.chrome;
  const hosts = {
    youtube: ['www.youtube.com', 'm.youtube.com'],
    twitch: ['www.twitch.tv', 'm.twitch.tv'],
    kick: ['kick.com', 'www.kick.com']
  };
  const platform = Object.keys(hosts).find(name => hosts[name].includes(location.hostname));
  const youtubeFrame = platform === 'youtube' && /^\/live_chat(?:_replay)?$/.test(location.pathname);
  if (!platform || (platform === 'youtube' && !youtubeFrame)) return;

  const logSelector = {
    youtube: 'yt-live-chat-item-list-renderer',
    twitch: '[data-test-selector="chat-scrollable-area__message-container"], .video-chat__message-list, [data-test-selector="video-chat-room"] [role="log"], .video-chat',
    kick: '#chatroom-messages, [data-testid="chatroom-messages"]'
  }[platform];
  const rowSelector = {
    youtube: 'yt-live-chat-text-message-renderer, yt-live-chat-paid-message-renderer, yt-live-chat-paid-sticker-renderer, yt-live-chat-membership-item-renderer',
    twitch: '.chat-line__message, [data-a-target="chat-line-message"], .video-chat__message, .vod-message, .user-notice-line',
    kick: '[data-index], [data-message-id]'
  }[platform];
  const youtubeComposer = 'yt-live-chat-message-input-renderer, yt-live-chat-message-input-view-model, yt-live-chat-input-panel-renderer';
  const editorSelector = {
    youtube: ':is(' + youtubeComposer + ') :is(#input, [role="textbox"], textarea, [contenteditable])',
    twitch: '[data-a-target="chat-input"][contenteditable="true"], textarea[data-a-target="chat-input"]',
    kick: '[data-testid="chat-input"][contenteditable="true"]'
  }[platform];
  const sendSelector = {
    youtube: ':is(' + youtubeComposer + ') :is(#send-button button, button#send-button, button[data-testid="send-button"])',
    twitch: 'button[data-a-target="chat-send-button"]',
    kick: 'button#send-message-button'
  }[platform];
  const authorSelector = {
    youtube: '#author-name',
    twitch: '[data-a-target="chat-message-username"], .chat-author__display-name, .video-chat__message-author',
    kick: 'button[data-prevent-expand], button[data-testid="message-sender"]'
  }[platform];
  const replySelector = 'button[data-a-target="chat-reply-button"], button[data-testid="reply-button"], button[title="Reply"], button[aria-label^="Reply"], button[aria-label^="Click to reply"], button[title="Responder"], button[aria-label^="Responder"]';
  const text = (element, limit = 500) => (element?.textContent || '').trim().slice(0, limit);
  const visible = element => element?.offsetWidth > 0 && element.offsetHeight > 0 &&
    !element.closest('[hidden], [inert], [aria-hidden="true"]') && getComputedStyle(element).visibility === 'visible';
  const chatLogVisible = element => visible(element) && (!element.matches('.video-chat') || element.querySelector(rowSelector));
  const findLog = (scope = document) => {
    if (platform === 'youtube') return scope.querySelector(logSelector);
    if (scope.matches?.(logSelector) && chatLogVisible(scope)) return scope;
    return [...scope.querySelectorAll(logSelector)].find(chatLogVisible);
  };
  if (!youtubeFrame) globalThis.ytChatterinoHasNativeChat = panel => !!findLog(panel);
  const unique = selector => {
    const matches = [...document.querySelectorAll(selector)].filter(visible);
    return matches.length === 1 ? matches[0] : null;
  };
  const reply = (status, error) => ({status, body:{error}});
  const ok = body => ({status:200, body});
  const delay = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds));
  const stamp = () => new Date().toLocaleTimeString([], {hour:'numeric', minute:'2-digit'});
  const loggedOut = 'Sign in on the website to chat.';
  let root, source, observer, dirty = true, seek = -1, seq = 0, revision = Date.now();
  const logId = revision;
  const changedRows = new WeakSet();
  const twitchParts = '.text-fragment, .link-fragment, .chat-line__message--emote, [data-a-target="chat-message-text"]';
  function twitchFragments(element) {
    return [...element.querySelectorAll(twitchParts)].filter(node => !node.parentElement?.closest(twitchParts));
  }
  let busy = false, nextElementId = 0, previousReadOnly;
  const messages = new Map(), ids = new Map(), elementIds = new WeakMap(), emotes = new Map();
  const publicProfiles = new Map();

  function idFromYoutube(raw) {
    try {
      const u = new URL(raw);
      if (u.protocol !== 'https:' || !hosts.youtube.includes(u.hostname)) return '';
      const id = u.pathname === '/watch' || /^\/live_chat(?:_replay)?$/.test(u.pathname) ? u.searchParams.get('v') :
        u.pathname.match(/^\/live\/([\w-]{11})\/?$/)?.[1];
      return /^[\w-]{11}$/.test(id || '') ? id : '';
    } catch (_) { return ''; }
  }

  function matchesChannel(url, replay) {
    const current = new URL(location.href);
    const target = new URL(url);
    if (target.protocol !== 'https:' || !hosts[platform].includes(target.hostname)) return false;
    if (platform === 'youtube') {
      const id = idFromYoutube(current.href) || idFromYoutube(document.referrer);
      if (!id || id !== idFromYoutube(url) || replay !== (current.pathname === '/live_chat_replay')) return false;
      try {
        if (window.parent !== window && idFromYoutube(window.parent.location.href) !== id) return false;
      } catch (_) { /* The background verifies the enclosing tab too. */ }
      return true;
    }
    const path = current.pathname.toLowerCase().replace(/\/$/, '');
    return (replay ? path : path.replace(/^\/popout\//, '/').replace(/\/chat$/, '')) === target.pathname;
  }

  function safeUrl(raw, redirect = false) {
    if (!raw || raw.startsWith('#')) return '';
    try {
      let url = new URL(raw, location.href);
      if (redirect && hosts.youtube.includes(url.hostname) && url.pathname === '/redirect')
        url = new URL(url.searchParams.get('q'));
      return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password && url.href.length <= 1800 ? url.href : '';
    } catch (_) { return ''; }
  }

  function imageUrl(element) {
    const url = safeUrl(element?.currentSrc || element?.getAttribute('src'));
    return url.startsWith('https:') ? url : '';
  }

  function fragments(nodes) {
    let value = '';
    const images = [], links = [];
    function read(node) {
      if (value.length >= 1000) return;
      if (node.nodeType === Node.TEXT_NODE) { value += node.textContent.slice(0, 1000 - value.length); return; }
      if (node.nodeType !== Node.ELEMENT_NODE || node.hidden || node.matches('svg, script, style, .tooltip')) return;
      if (node.matches('button')) {
        node.querySelectorAll('img.chat-line__message--emote, img[data-a-target="emote-name"], [data-emote-name] img').forEach(read);
        return;
      }
      if (node.matches('br')) { value += '\n'; return; }
      if (node.matches('img')) {
        const name = (node.alt || node.title || node.closest('[data-emote-name]')?.dataset.emoteName || '').trim().slice(0, 100);
        const url = imageUrl(node);
        if (!name || !url || value.length + name.length > 1000) return;
        images.push({name, url, start:value.length, end:value.length + name.length});
        value += name;
        if (emotes.size < 1200 || emotes.has(name)) emotes.set(name, url);
        return;
      }
      const start = value.length;
      node.childNodes.forEach(read);
      const url = node.matches('a[href]') && safeUrl(node.getAttribute('href'), true);
      if (url && value.length > start) links.push({start, end:value.length, url});
    }
    nodes.forEach(read);
    return {text:value, emotes:images, links};
  }

  function profileUrl(author, login) {
    if (platform === 'twitch' && /^[a-z0-9_]{1,25}$/i.test(login)) return 'https://www.twitch.tv/' + login.toLowerCase();
    if (platform === 'kick' && /^[a-z0-9_-]{1,80}$/i.test(login)) return 'https://kick.com/' + login;
    const href = author?.closest('a[href]')?.href;
    if (href && hosts.youtube.includes(new URL(href, location.href).hostname) && /\/(?:@|channel\/)/.test(href)) return safeUrl(href);
    if (/^@[^\s/]{2,100}$/.test(login)) return 'https://www.youtube.com/' + encodeURIComponent(login).replace('%40', '@');
    return '';
  }

  // The native site may use a light theme. Preserve bright name colors and
  // lift dark ones so they stay legible on the replacement's black background.
  function authorColor(author) {
    const color = getComputedStyle(author).color;
    const rgb = color.match(/^rgba?\((\d+),\s*(\d+),\s*(\d+)/);
    if (!rgb) return color;
    const channels = rgb.slice(1).map(Number);
    const [r,g,b] = channels.map(value => Math.pow((value / 255 + 0.055) / 1.055, 2.4));
    if (0.2126*r + 0.7152*g + 0.0722*b < 0.20)
      return 'rgb(' + channels.map(value => Math.round(140 + 115 * value / 255)).join(',') + ')';
    return 'rgb(' + channels.join(',') + ')';
  }

  function message(element) {
    const author = element.querySelector(authorSelector);
    if (!author) return null;
    const name = text(author, 100);
    if (!name) return null;
    const login = (author.dataset.aUser || author.dataset.user || author.title || name).trim().slice(0, 100);
    const container = element.querySelector({
      youtube: '#message, #header-subtext, #content #sticker',
      twitch: '[data-a-target="chat-line-message-body"], [data-test-selector="chat-line-message-body"], .video-chat__message-body, .chat-line__message-body',
      kick: '[data-testid="message-content"], span[class*="font-normal"][class*="leading-"]'
    }[platform]);
    const parts = container ? [container] : platform === 'twitch' ? twitchFragments(element) : [];
    const body = fragments(parts);
    const badges = [...element.querySelectorAll({
      youtube: 'yt-live-chat-author-badge-renderer img, #chat-badges img',
      twitch: 'img.chat-badge, [data-a-target="chat-badge"] img, [data-test-selector="chat-badge"] img',
      kick: '[data-testid^="identity-badge-"] img'
    }[platform])].slice(0, 12).map(image => ({
      name:(image.alt || image.title || 'Badge').slice(0, 100), url:imageUrl(image)
    })).filter(badge => badge.url);
    const clock = element.querySelector('#timestamp, .chat-line__timestamp, .video-chat__message-timestamp, [data-testid="message-timestamp"], span.whitespace-nowrap.pr-1, time');
    const time = text(clock, 24);
    const stamp = Date.parse(clock?.getAttribute('datetime') || '') || 0;
    const alert = text(element.querySelector('#purchase-amount, #header-primary-text, [data-test-selector="user-notice-line"], .user-notice-line__message'), 220);
    const deleted = element.hasAttribute('is-deleted') || element.classList.contains('chat-line__message--deleted');
    if (!body.text && !alert && !deleted) return null;
    const marker = alert.toLowerCase();
    const alertKind = /prime/.test(marker) ? 'prime' : /gift|presente/.test(marker) ? 'gift' :
      /bits|cheer/.test(marker) ? 'bits' : /subscri|inscrev|inscri|membro|membership/.test(marker) ? 'subscription' : 'money';
    const uid = (author.dataset.userId || element.dataset.userId || element.getAttribute('author-external-channel-id') || '').slice(0, 100);
    return {...body, name, login, uid, badges, time, stamp, alert, alertKind, special:alert ? 'alert' : '', deleted,
      color:authorColor(author), profileUrl:profileUrl(author, login),
      avatar:imageUrl(element.querySelector('#author-photo img, img[data-testid="user-avatar"]'))};
  }

  function resetLog() {
    messages.clear();
    ids.clear();
    revision++;
    dirty = true;
  }

  // Virtualized chats recycle DOM nodes. A retained message can still be read
  // after scrolling, but must never operate on the node's new occupant.
  const rowId = element => element.dataset.messageId || element.id || element.dataset.index;
  function currentRow(row) {
    if (!row?.element.isConnected || !root?.contains(row.element) || row.value.deleted ||
        (rowId(row.element) || elementIds.get(row.element)) !== row.id) return false;
    const live = message(row.element);
    return live && !live.deleted && live.login === row.value.login && live.text === row.value.text &&
      (!row.value.uid || live.uid === row.value.uid);
  }

  function collect(info) {
    const next = findLog();
    if (source !== info.url || root !== next || (info.replay && seek !== info.seek)) {
      const changedChannel = source !== info.url;
      source = info.url;
      root = next;
      seek = info.seek;
      observer?.disconnect();
      resetLog();
      if (changedChannel) { emotes.clear(); publicProfiles.clear(); }
      if (root) {
        observer = new MutationObserver(records => {
          for (const record of records) {
            const target = record.target.nodeType === Node.ELEMENT_NODE ? record.target : record.target.parentElement;
            const row = target?.closest(rowSelector);
            if (row) changedRows.add(row);
            if (row || record.type === 'childList') dirty = true;
          }
        });
        observer.observe(root, {childList:true, subtree:true, characterData:true, attributes:true,
          attributeFilter:['src','srcset','alt','href','title','class','hidden','is-deleted','data-index','data-message-id',
            'data-a-user','data-user','data-user-id','author-external-channel-id','id']});
      }
    }
    if (!root || !dirty) return;
    dirty = false;
    const replayIds = info.replay ? new Set() : null;
    for (const element of [...root.querySelectorAll(rowSelector)].slice(-250)) {
      if (element.parentElement?.closest(rowSelector)) continue;
      const id = rowId(element) || (elementIds.get(element) ?? ('row-' + ++nextElementId));
      elementIds.set(element, id);
      replayIds?.add(id);
      let old = messages.get(ids.get(id));
      // An active log can have hundreds of rows. Only parse nodes touched since the last poll.
      if (old?.element === element && !changedRows.has(element)) continue;
      changedRows.delete(element);
      const record = message(element);
      if (!record) {
        if (old) { messages.delete(old.value.seq); ids.delete(id); revision++; }
        continue;
      }
      if (old && (old.value.login !== record.login ||
          (old.value.uid && record.uid && old.value.uid !== record.uid))) {
        messages.delete(old.value.seq);
        old = null;
        revision++;
      }
      const number = old?.value.seq || ++seq;
      const value = {...record, time:record.time || old?.value.time || (info.replay ? '' : stamp()), source:info.key, seq:number};
      if (old && JSON.stringify(old.value) !== JSON.stringify(value)) revision++;
      ids.set(id, number);
      messages.set(number, {id, element, value});
    }
    if (replayIds) {
      for (const [number, row] of messages) {
        if (replayIds.has(row.id)) continue;
        messages.delete(number);
        ids.delete(row.id);
        revision++;
      }
    }
    while (messages.size > 250) {
      const [number, row] = messages.entries().next().value;
      ids.delete(row.id);
      messages.delete(number);
    }
  }

  function pinned(key) {
    const body = document.querySelector(platform === 'youtube' ?
      'yt-live-chat-banner-renderer #contents #message, yt-live-chat-banner-renderer #content #message' :
      platform === 'kick' ? '[data-testid="pinned-message-content"]' : '.pinned-message');
    if (!body) return [];
    const content = platform === 'twitch' ? body.querySelector('[data-a-target="chat-line-message-body"], .chat-line__message-body') : body;
    const value = fragments(content ? [content] : twitchFragments(body));
    if (!value.text) return [];
    const wrapper = body.closest('yt-live-chat-banner-renderer, [data-testid="pinned-message-modal"], .pinned-message');
    return [{kind:'pin', source:key, text:value.text, body:value, name:text(wrapper?.querySelector('#author-name, [data-testid="sent-by"] button, [data-a-target="chat-message-username"]'),100)}];
  }

  function catalog(prefix) {
    const lower = prefix.toLowerCase();
    if (prefix.startsWith('@')) {
      const handles = new Set([...messages.values()].map(({value}) => '@' + value.login.replace(/^@/, '')));
      return [...handles].filter(name => name.toLowerCase().startsWith(lower)).slice(0, 12).map(name => ({name}));
    }
    return [...emotes].filter(([name]) => name.toLowerCase().startsWith(lower))
      .slice(0, prefix ? 12 : 200).map(([name, url]) => ({name, url}));
  }

  function pickerCatalog(group) {
    if (!group) return catalog('');
    const found = group === 'channel' ? new Map(emotes) : new Map();
    const pickers = 'yt-live-chat-emoji-picker-renderer, [data-a-target="emote-picker"], [data-test-selector="emote-picker"], [data-testid="emote-picker"]';
    for (const section of document.querySelectorAll(':is(' + pickers + ') :is([data-emote-group], [role="group"][aria-label])')) {
      const label = (section.dataset.emoteGroup || section.getAttribute('aria-label') || '').toLowerCase();
      const sectionGroup = /\b(global|globais)\b/.test(label) ? 'global' :
        /\b(subs|subscriptions|subscribers|inscritos)\b/.test(label) ? 'subs' : 'channel';
      if (sectionGroup !== group) continue;
      for (const image of section.querySelectorAll('img')) {
        const name = (image.alt || image.title || '').trim().slice(0, 100), url = imageUrl(image);
        if (name && url) found.set(name, url);
      }
    }
    return Array.from(found, ([name, url]) => ({name, url}));
  }

  async function youtubePublicProfile(user) {
    if (!user.profileUrl) return {};
    const url = new URL(user.profileUrl);
    if (!hosts.youtube.includes(url.hostname) || !/^\/(?:@[^/]+|channel\/UC[\w-]{22})\/?$/.test(url.pathname)) return {};
    url.hostname = location.hostname;
    url.pathname = url.pathname.replace(/\/$/, '') + '/about';
    url.search = ''; url.hash = '';
    const response = await fetch(url.href, {credentials:'omit', signal:AbortSignal.timeout(5500)});
    if (!response.ok) return {};
    const page = new DOMParser().parseFromString(await response.text(), 'text/html');
    const script = [...page.scripts].find(item => /^\s*(?:var\s+)?ytInitialData\s*=/.test(item.textContent));
    const assignment = script?.textContent.match(/^\s*(?:var\s+)?ytInitialData\s*=\s*([\s\S]+?)\s*;?\s*$/);
    if (!assignment) return {};
    const stack = [JSON.parse(assignment[1])];
    while (stack.length) {
      const item = stack.pop();
      if (!item || typeof item !== 'object') continue;
      const about = item.aboutChannelViewModel;
      if (about) {
        const field = (value, cap) => String(value?.content || value || '').trim().slice(0, cap);
        const uid = /^UC[\w-]{22}$/.test(about.channelId || '') ? about.channelId : user.uid;
        return {uid, bio:field(about.description, 240), subscriberText:field(about.subscriberCountText, 80),
          joinedText:field(about.joinedDateText, 105)};
      }
      for (const value of Object.values(item)) if (value && typeof value === 'object') stack.push(value);
    }
    return {};
  }

  async function websitePublicProfile(row) {
    const {value:user, element} = row;
    if (platform === 'youtube') return youtubePublicProfile(user);
    if (platform !== 'twitch' || !currentRow(row)) return {};
    const select = '[data-a-target="chat-user-card"]';
    const author = element.querySelector(authorSelector);
    if (!author || author.closest('a[href]')) return {};
    const previous = document.querySelector(select), wasOpen = !!previous?.childElementCount;
    const activeCard = () => {
      const card = document.querySelector(select);
      const name = card?.querySelector('[data-a-target="viewer-card-display-name"], [data-a-target="viewer-card-username"], h3, a[href="/' + CSS.escape(user.login.toLowerCase()) + '"]');
      return name && text(name, 100).replace(/^@/, '').toLowerCase() === user.login.replace(/^@/, '').toLowerCase() ? card : null;
    };
    if (!activeCard() && !wasOpen) author.click();
    for (let attempt = 0; attempt < 12; attempt++) {
      const card = activeCard();
      if (card) {
        const result = {
          avatar:imageUrl(card.querySelector('[data-a-target="viewer-card-profile-image"] img, img.tw-image-avatar, img')),
          since:text(card.querySelector('[data-a-target="viewer-card-follow-date"]'), 100),
          created:text(card.querySelector('[data-a-target="viewer-card-account-creation-date"]'), 100),
          bio:text(card.querySelector('[data-a-target="viewer-card-bio"]'), 240)
        };
        if (!wasOpen) card.querySelector('button[data-a-target="viewer-card-close-button"]')?.click();
        return result;
      }
      await delay(90);
    }
    return {};
  }

  async function publicProfile(row) {
    const base = {...row.value, platform};
    const key = base.uid || base.login.toLowerCase();
    let entry = publicProfiles.get(key);
    if (!entry || Date.now() - entry.at > 60000) {
      entry = {at:Date.now(), result:websitePublicProfile(row).catch(() => ({}))};
      if (publicProfiles.size >= 100) publicProfiles.delete(publicProfiles.keys().next().value);
      publicProfiles.set(key, entry);
    }
    const fields = await entry.result;
    for (const [id, value] of Object.entries(fields)) if (value) base[id] = value;
    return base;
  }

  function composeValue(editor) {
    return (editor.value ?? editor.innerText ?? '').replace(/[\u200b\ufeff]/g, '').trim();
  }

  function chatEditor() {
    if (platform !== 'youtube') {
      const editor = unique(editorSelector);
      return editor && !editor.closest('[disabled], [readonly], [aria-disabled="true"]') ? editor : null;
    }
    const editable = [...document.querySelectorAll(editorSelector)].filter(element =>
      visible(element) && !element.closest('[disabled], [aria-disabled="true"]') &&
      (element.matches('textarea:not([readonly])') ||
        (element.hasAttribute('contenteditable') && element.isContentEditable)));
    const primary = editable.filter(element => element.id === 'input');
    return primary.length === 1 ? primary[0] : editable.length === 1 ? editable[0] : null;
  }

  function youtubeRestriction() {
    const selector = 'yt-live-chat-restricted-participation-renderer, yt-live-chat-restricted-participation-view-model';
    const panel = [...document.querySelectorAll(selector)].find(visible);
    return text(panel?.querySelector('#message, #message-text') || panel, 180);
  }

  async function sendMessage(info, body) {
    if (info.replay) return reply(403, 'VOD replay is read-only.');
    const content = typeof body?.text === 'string' ? body.text.trim() : '';
    if (!content || Array.from(content).length > (platform === 'youtube' ? 200 : 500) || /[\r\n\u0000]/.test(content))
      return reply(400, 'Invalid message or reply.');
    const editor = chatEditor();
    if (!editor) return reply(403, platform === 'youtube' ?
      youtubeRestriction() || 'YouTube chat input is unavailable.' : loggedOut);
    if (busy) return reply(429, 'Please wait and try again.');
    if (composeValue(editor) || editor.querySelector('img, [data-lexical-decorator]'))
      return reply(409, 'The website chat box has a draft.');
    let row = body.seq ? messages.get(body.seq) : null;
    if (body.reply) {
      const matches = [...messages.values()].filter(entry =>
        entry.value.login.toLowerCase() === String(body.reply.login || '').toLowerCase() &&
        entry.value.text.trim() === body.reply.text?.trim() && currentRow(entry));
      row = matches.length === 1 ? matches[0] : null;
    }
    const target = currentRow(row) && row.element.querySelector(replySelector);
    if ((body.seq || body.reply) && (!target || target.disabled || target.getAttribute('aria-disabled') === 'true'))
      return reply(409, 'The original message is no longer available for replies.');
    busy = true;
    try {
      if (!matchesChannel(info.url, false)) return reply(409, 'Invalid channel.');
      if (target) target.click();
      const active = chatEditor();
      if (!active || composeValue(active)) return reply(409, 'The website chat box has a draft.');
      active.focus({preventScroll:true});
      if (platform === 'kick' && active.dataset.lexicalEditor)
        active.dispatchEvent(new InputEvent('beforeinput', {bubbles:true, cancelable:true, inputType:'insertText', data:content}));
      await delay(30);
      if (document.activeElement !== active || chatEditor() !== active || !matchesChannel(info.url, false))
        return reply(409, 'Check the website chat before trying again.');
      if (!composeValue(active)) document.execCommand('insertText', false, content);
      await delay(75);
      const button = unique(sendSelector);
      if (!matchesChannel(info.url, false) || chatEditor() !== active || composeValue(active) !== content || !button ||
          button.disabled || button.getAttribute('aria-disabled') === 'true') {
        if (platform === 'youtube' && active.isConnected && matchesChannel(info.url, false) &&
            document.activeElement === active && composeValue(active) === content)
          document.execCommand('undo');
        return reply(409, 'Check the website chat before trying again.');
      }
      button.click();
      for (let attempt = 0; attempt < 12; attempt++) {
        await delay(125);
        if (!active.isConnected || !matchesChannel(info.url, false)) break;
        if (!composeValue(active)) return ok({ok:true});
      }
      return reply(409, 'Check the website chat before trying again.');
    } finally {
      busy = false;
    }
  }

  async function handle(info) {
    const {action, url, key, replay, body} = info;
    if (typeof url !== 'string' || !matchesChannel(url, replay)) return reply(409, 'Invalid channel.');
    collect(info);
    if (action === 'state') {
      const cursor = Number(info.after) || 0;
      const readOnly = replay || !chatEditor();
      // Existing rows also need their reply actions rebuilt on sign-in/out.
      if (previousReadOnly !== undefined && previousReadOnly !== readOnly) revision++;
      previousReadOnly = readOnly;
      const reset = revision !== Number(info.revision) || cursor > seq;
      return ok({ready:!!root, reset, revision, logId, after:seq, readOnly,
        restriction:!replay && readOnly && platform === 'youtube' ? youtubeRestriction() : '',
        messages:[...messages.values()].filter(row => reset || row.value.seq > cursor).map(row => row.value),
        panels:replay ? [] : pinned(key)});
    }
    if (action === 'send') return sendMessage(info, body);
    if (action === 'emotes') return ok({emotes:pickerCatalog(info.group)});
    if (action === 'completion') return ok({suggestions:catalog(String(info.prefix || '').slice(0, 100))});
    if (action === 'profile') {
      const row = messages.get(Number(info.seq));
      if (!row) return reply(404, 'Message is no longer available.');
      return ok({user:await publicProfile(row)});
    }
    if (action === 'user-history') {
      const user = messages.get(Number(info.seq))?.value;
      if (!user) return reply(404, 'Message is no longer available.');
      const history = [...messages.values()].filter(row => row.value.login === user.login).slice(-50).map(row => row.value);
      return ok({user, name:user.name, messages:history});
    }
    return reply(404, 'Action unavailable.');
  }

  extension.runtime.onMessage.addListener((message, sender, respond) => {
    if (sender.id !== extension.runtime.id || sender.tab || message?.type !== 'site-chat-request') return;
    handle(message).then(respond, () => respond(reply(503, 'Action unavailable.')));
    return true;
  });
  if (youtubeFrame && window.parent !== window) {
    const hello = () => extension.runtime.sendMessage({type:'site-chat-frame', url:location.href,
      referrer:document.referrer, ready:!!findLog()})
      .catch(() => {});
    hello();
    setInterval(hello, 2000);
  }
})();
