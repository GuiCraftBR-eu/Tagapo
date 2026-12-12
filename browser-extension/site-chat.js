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
  const editorSelector = {
    youtube: 'yt-live-chat-message-input-renderer #input[contenteditable="true"]',
    twitch: '[data-a-target="chat-input"][contenteditable="true"], textarea[data-a-target="chat-input"]',
    kick: '[data-testid="chat-input"][contenteditable="true"]'
  }[platform];
  const sendSelector = {
    youtube: 'yt-live-chat-message-input-renderer #send-button button',
    twitch: 'button[data-a-target="chat-send-button"]',
    kick: 'button#send-message-button'
  }[platform];
  const replySelector = 'button[data-a-target="chat-reply-button"], button[data-testid="reply-button"], button[title="Reply"], button[aria-label^="Reply"], button[aria-label^="Click to reply"], button[title="Responder"], button[aria-label^="Responder"]';
  const text = (element, limit = 500) => (element?.textContent || '').trim().slice(0, limit);
  const visible = element => element?.getClientRects().length > 0 && getComputedStyle(element).visibility === 'visible';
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
  let busy = false, nextElementId = 0;
  const messages = new Map(), ids = new Map(), elementIds = new WeakMap(), emotes = new Map();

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
      if (node.nodeType !== Node.ELEMENT_NODE || node.hidden || node.matches('svg, script, style, button, .tooltip')) return;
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

  function message(element) {
    const author = element.querySelector({
      youtube: '#author-name',
      twitch: '[data-a-target="chat-message-username"], .chat-author__display-name, .video-chat__message-author',
      kick: 'button[data-prevent-expand], button[data-testid="message-sender"]'
    }[platform]);
    if (!author) return null;
    const name = text(author, 100);
    if (!name) return null;
    const login = (author.dataset.aUser || author.dataset.user || author.title || name).trim().slice(0, 100);
    const container = element.querySelector({
      youtube: '#message, #header-subtext, #content #sticker',
      twitch: '[data-a-target="chat-line-message-body"], [data-test-selector="chat-line-message-body"], .video-chat__message-body, .chat-line__message-body',
      kick: '[data-testid="message-content"], span[class*="font-normal"][class*="leading-"]'
    }[platform]);
    const parts = container ? [container] : platform === 'twitch' ?
      [...element.querySelectorAll('.text-fragment, .link-fragment, .chat-line__message--emote, [data-a-target="chat-message-text"]')]
        .filter(node => !node.parentElement?.closest('.text-fragment, .link-fragment, .chat-line__message--emote, [data-a-target="chat-message-text"]')) : [];
    const body = fragments(parts);
    const badges = [...element.querySelectorAll({
      youtube: 'yt-live-chat-author-badge-renderer img, #chat-badges img',
      twitch: 'img.chat-badge, [data-a-target="chat-badge"] img, [data-test-selector="chat-badge"] img',
      kick: '[data-testid^="identity-badge-"] img'
    }[platform])].slice(0, 12).map(image => ({
      name:(image.alt || image.title || 'Badge').slice(0, 100), url:imageUrl(image)
    })).filter(badge => badge.url);
    const time = text(element.querySelector('#timestamp, .chat-line__timestamp, .video-chat__message-timestamp, [data-testid="message-timestamp"], span.whitespace-nowrap.pr-1'), 24);
    const alert = text(element.querySelector('#purchase-amount, #header-primary-text, [data-test-selector="user-notice-line"], .user-notice-line__message'), 220);
    const deleted = element.hasAttribute('is-deleted') || element.classList.contains('chat-line__message--deleted');
    if (!body.text && !alert && !deleted) return null;
    const marker = alert.toLowerCase();
    const alertKind = /prime/.test(marker) ? 'prime' : /gift|presente/.test(marker) ? 'gift' :
      /bits|cheer/.test(marker) ? 'bits' : /subscri|inscrev|inscri|membro|membership/.test(marker) ? 'subscription' : 'money';
    return {...body, name, login, badges, time, alert, alertKind, special:alert ? 'alert' : '', deleted,
      color:getComputedStyle(author).color, profileUrl:profileUrl(author, login),
      avatar:imageUrl(element.querySelector('#author-photo img, img[data-testid="user-avatar"]'))};
  }

  function resetLog() {
    messages.clear();
    ids.clear();
    revision++;
    dirty = true;
  }

  function collect(info) {
    const next = platform === 'youtube' ? document.querySelector(logSelector) :
      [...document.querySelectorAll(logSelector)].find(visible);
    if (source !== info.url || root !== next || (info.replay && seek !== info.seek)) {
      const changedChannel = source !== info.url;
      source = info.url;
      root = next;
      seek = info.seek;
      observer?.disconnect();
      resetLog();
      if (changedChannel) emotes.clear();
      if (root) {
        observer = new MutationObserver(() => { dirty = true; });
        observer.observe(root, {childList:true, subtree:true, characterData:true, attributes:true,
          attributeFilter:['src','is-deleted','data-index','data-message-id']});
      }
    }
    if (!root || !dirty) return;
    dirty = false;
    const replayIds = info.replay ? new Set() : null;
    for (const element of [...root.querySelectorAll(rowSelector)].slice(-250)) {
      if (element.parentElement?.closest(rowSelector)) continue;
      const id = element.dataset.messageId || element.id || element.dataset.index ||
        (elementIds.get(element) ?? ('row-' + ++nextElementId));
      elementIds.set(element, id);
      replayIds?.add(id);
      const old = messages.get(ids.get(id));
      const images = [...element.getElementsByTagName('img')].map(item => item.currentSrc || item.src).join('\n');
      const deleted = element.hasAttribute('is-deleted') || element.classList.contains('chat-line__message--deleted');
      if (old && old.element === element && old.content === element.textContent && old.deleted === deleted && old.images === images) continue;
      const record = message(element);
      if (!record) continue;
      const number = old?.value.seq || ++seq;
      const value = {...record, time:record.time || old?.value.time || (info.replay ? '' : stamp()), source:info.key, seq:number};
      if (old && JSON.stringify(old.value) !== JSON.stringify(value)) revision++;
      ids.set(id, number);
      messages.set(number, {id, element, value, content:element.textContent, deleted, images});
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
      platform === 'kick' ? '[data-testid="pinned-message-content"]' : '.pinned-message .text-fragment');
    if (!body) return [];
    const value = fragments([body]);
    if (!value.text) return [];
    const wrapper = body.closest('yt-live-chat-banner-renderer, [data-testid="pinned-message-modal"], .pinned-message');
    return [{kind:'pin', source:key, text:value.text, body:value, name:text(wrapper?.querySelector('#author-name, [data-testid="sent-by"] button'),100)}];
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

  function composeValue(editor) {
    return (editor.value ?? editor.innerText ?? '').replace(/[\u200b\ufeff]/g, '').trim();
  }

  async function sendMessage(info, body) {
    if (info.replay) return reply(403, 'VOD replay is read-only.');
    const content = typeof body?.text === 'string' ? body.text.trim() : '';
    if (!content || Array.from(content).length > (platform === 'youtube' ? 200 : 500) || /[\r\n\u0000]/.test(content))
      return reply(400, 'Invalid message or reply.');
    const editor = unique(editorSelector), send = unique(sendSelector);
    if (!editor || !send) return reply(403, loggedOut);
    if (busy) return reply(429, 'Please wait and try again.');
    if (composeValue(editor) || editor.querySelector('img, [data-lexical-decorator]'))
      return reply(409, 'The website chat box has a draft.');
    let row = body.seq ? messages.get(body.seq) : null;
    if (body.reply) {
      const matches = [...messages.values()].filter(entry => entry.element.isConnected &&
        entry.value.login.toLowerCase() === String(body.reply.login || '').toLowerCase() &&
        entry.value.text.trim() === body.reply.text?.trim());
      row = matches.length === 1 ? matches[0] : null;
    }
    const target = row?.element.isConnected && row.element.querySelector(replySelector);
    if ((body.seq || body.reply) && !target) return reply(409, 'The original message is no longer available for replies.');
    busy = true;
    try {
      if (!matchesChannel(info.url, false)) return reply(409, 'Invalid channel.');
      if (target) target.click();
      const active = unique(editorSelector);
      if (!active || composeValue(active)) return reply(409, 'The website chat box has a draft.');
      active.focus({preventScroll:true});
      if (platform === 'kick' && active.dataset.lexicalEditor)
        active.dispatchEvent(new InputEvent('beforeinput', {bubbles:true, cancelable:true, inputType:'insertText', data:content}));
      await delay(30);
      if (!composeValue(active)) document.execCommand('insertText', false, content);
      await delay(75);
      const button = unique(sendSelector);
      if (!matchesChannel(info.url, false) || composeValue(active) !== content || !button ||
          button.disabled || button.getAttribute('aria-disabled') === 'true')
        return reply(409, 'Check the website chat before trying again.');
      button.click();
      for (let attempt = 0; attempt < 12; attempt++) {
        await delay(125);
        if (!active.isConnected || !composeValue(active)) return ok({ok:true});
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
      const reset = revision !== Number(info.revision) || cursor > seq;
      return ok({ready:!!root, reset, revision, after:seq, readOnly:replay || !unique(editorSelector),
        messages:[...messages.values()].filter(row => reset || row.value.seq > cursor).map(row => row.value),
        panels:replay ? [] : pinned(key)});
    }
    if (action === 'send') return sendMessage(info, body);
    if (action === 'emotes') return ok({emotes:catalog('')});
    if (action === 'completion') return ok({suggestions:catalog(String(info.prefix || '').slice(0, 100))});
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
    const hello = () => extension.runtime.sendMessage({type:'site-chat-frame', url:location.href, referrer:document.referrer})
      .catch(() => {});
    hello();
    setInterval(hello, 2000);
  }
})();
