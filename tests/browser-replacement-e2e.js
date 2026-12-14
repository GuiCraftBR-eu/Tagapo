// Exercise the real extension against local simulations of all three website chats.
const {chromium} = require('playwright');
const Faye = require('faye-websocket');
const assert = require('node:assert/strict');
const {once} = require('node:events');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const {setTimeout:delay} = require('node:timers/promises');

const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'ytchat-replacement-'));
const extension = path.join(temp, 'extension');
fs.cpSync(path.resolve('browser-extension'), extension, {recursive:true});
const background = path.join(extension, 'background.js');
fs.writeFileSync(background, fs.readFileSync(background, 'utf8').replace('[37367, 37368]', '[38496, 38497]'));

const twitch = 'https://www.twitch.tv/creator';
const youtube = 'https://www.youtube.com/watch?v=abcdefgh123';
const twitchWithoutChat = 'https://www.twitch.tv/videos/99999';
const youtubeWithoutChat = 'https://www.youtube.com/watch?v=NoChat12345';
const kick = 'https://kick.com/creator';
const youtubeLogin = 'https://accounts.google.com/ServiceLogin?service=youtube&continue=' + encodeURIComponent(youtube);
const ownerAvatar = 'https://yt3.ggpht.com/ytchat-owner-fixture.png';
const accountAvatar = 'https://yt3.ggpht.com/ytchat-account-fixture.png';
let youtubeSignedIn = false, crowdedChat = false;
const replayUrls = [
  'https://www.twitch.tv/videos/12345',
  'https://www.youtube.com/watch?v=VODabcdefgh',
  'https://kick.com/creator/videos/01a1b308-7f68-76ba-83ad-c88cc3a54dcf',
];
const label = 'iframe[title="YT-Chatterino chat"]';
const emote = 'https://static-cdn.jtvnw.net/emoticons/v2/25/default/dark/3.0';
const icons = JSON.parse(fs.readFileSync(path.join(extension, 'alert-icons.json')));
const title = 'A long stream title that remains available on hover and must fit on a single compact line in a narrow chat pane';
const code = 'a'.repeat(64), frames = new Map(), calls = [];
const server = http.createServer();
const bridgeClients = new Set();
const bridgeReady = JSON.stringify({type:'ready', browserChat:true});
let desktopAvailable = false;
const linked = {key:'abcdefgh123', creator:'youtube:UC1234567890123456789012', name:'Creator Live', platform:'youtube', url:youtube, avatar:ownerAvatar};
const offline = {key:'kick:creatoroffline', creator:'kick:creatoroffline', name:'Creator Offline', platform:'kick',
  avatar:ownerAvatar, title:'Next stream tomorrow', stream:{live:false}};
server.on('upgrade', (req, socket, head) => {
  if (!Faye.isWebSocket(req)) { socket.destroy(); return; }
  const ws = new Faye(req, socket, head);
  ws.on('close', () => bridgeClients.delete(ws));
  ws.on('message', event => {
    const data = JSON.parse(event.data);
    if (data.type === 'hello') {
      bridgeClients.add(ws);
      if (desktopAvailable) ws.send(bridgeReady);
      return;
    }
    if (data.type !== 'browser-chat') return;
    calls.push(data);
    const {tab, session, request, op} = data;
    const reply = (status, body) => ws.send(JSON.stringify({type:'browser-chat-result', tab, session, request, status, body}));
    if (op === 'close') { frames.delete(tab); return; }
    if (op === 'open') {
      if (data.code !== code || !data.websiteAnchor) { reply(401, {error:'Pair again on your PC.'}); return; }
      frames.set(tab, {session, linked:false});
      reply(200, {ok:true});
      return;
    }
    const frame = frames.get(tab);
    if (!frame || frame.session !== session) { reply(403, {}); return; }
    const api = new URL(data.path, 'http://localhost');
    switch (api.pathname) {
    case '/api/config': reply(200, {language:'en', alertIcons:icons}); break;
    case '/api/state': {
      const revision = frame.linked ? 2 : 1;
      const reset = Number(api.searchParams.get('revision')) !== revision;
      reply(200, {
        sources:frame.linked ? [linked] : [],
        matches:frame.linked ? [] : [{...linked, key:linked.creator}],
        linked:['twitch:creator', offline.creator, ...(frame.linked ? [linked.creator] : [])],
        channelHeaders:[offline, ...Array.from({length:crowdedChat ? 11 : 0}, (_, i) => ({
          ...offline, creator:'kick:more' + i, key:'kick:more' + i, name:'More ' + i
        }))], subscriberEmotes:true,
        panels:Array.from({length:crowdedChat ? 8 : 0}, (_, i) => ({
          kind:'pin', source:linked.key, text:'Pinned update ' + i
        })),
        anchor:'twitch:creator', live:true, ready:true, searching:false,
        messages:reset && frame.linked ? [{seq:1, source:linked.key, name:'Linked viewer', text:'Linked message'}] : [],
        reset, after:frame.linked ? 1 : 0, revision
      });
      break;
    }
    case '/api/link': frame.linked = true; reply(200, {ok:true}); break;
    case '/api/user-history':
      assert.equal(api.searchParams.get('source'), linked.key);
      assert.equal(api.searchParams.get('seq'), '1');
      reply(200, {name:'Linked viewer', messages:[
        {seq:1, source:linked.key, name:'Linked viewer', text:'Linked message'},
        {seq:2, source:linked.key, name:'Linked viewer', text:'Outside retained history'}
      ]});
      break;
    case '/api/discover': reply(200, {ok:true, searching:false}); break;
    case '/api/emotes': reply(200, api.searchParams.get('group') === 'subs' ?
      {account:'viewer', emotes:Array.from({length:205}, (_, i) => ({name:'Subscriber' + String(i).padStart(3,'0'), url:emote}))} :
      {emotes:[{name:'DesktopGlobal',url:emote}]}); break;
    default: reply(404, {});
    }
  });
});

const style = '<style>.site-chat{display:block;width:340px;height:620px;border:1px solid}' +
  '#outside{position:absolute;left:410px;top:40px}.web-editor{border:1px solid;min-height:20px}</style>';
const face = '<img src="' + emote + '" alt="Kappa">';
const twitchRow = '<div class="chat-line__message" data-message-id="original"><span data-a-target="chat-message-username" data-a-user="viewer">Viewer</span>' +
  '<img class="chat-badge" src="' + emote + '" alt="Moderator"><span data-a-target="chat-line-message-body">Live message ' +
  face + '</span><button type="button" data-a-target="chat-reply-button">Reply</button></div>';
const actions = '<script>const editor = document.querySelector(".web-editor");' +
  'const submit = document.querySelector(".web-send");' +
  'if (submit?.hasAttribute("data-delayed")) editor.addEventListener("input", () => {submit.hidden = !editor.textContent.trim();});' +
  'document.querySelector("[data-a-target=chat-reply-button]")?.addEventListener("click", () => document.body.dataset.replied = "yes");' +
  'submit?.addEventListener("click", () => {const text = editor.innerText.trim(); if (!text) return;' +
  'document.body.dataset.sent = text; document.body.dataset.sentCount = Number(document.body.dataset.sentCount || 0) + 1; editor.textContent = "";});</script>';
const publicProfile = '<div data-a-target="chat-user-card"></div><script>' +
  'document.querySelector("[data-a-target=chat-message-username]")?.addEventListener("click", () => {' +
  'document.querySelector("[data-a-target=chat-user-card]").innerHTML = ' +
  "'<h3>Viewer</h3><img src=\"" + emote + "\"><p data-a-target=\"viewer-card-account-creation-date\">2020-11-04</p><p data-a-target=\"viewer-card-bio\">Public fixture biography</p>';});</script>";
const twitchPanels = '<div><span class="chatter-name">Moderator</span><div class="pinned-chat__message">Pinned ' + face + '</div></div>' +
  '<button aria-controls="hype-train-expanded-view" aria-label="Golden Kappa Train">Golden Kappa Train <span role="timer">0:44</span></button>' +
  '<div data-test-selector="poll-banner">What next?</div><div data-test-selector="community-prediction-banner">Will they win?</div>';

function website(url) {
  const u = new URL(url);
  const replay = replayUrls.includes(url) || u.pathname === '/live_chat_replay';
  const media = replay ? '<video controls style="width:480px;height:270px"></video>' : '';
  const header = style + '<meta property="og:title" content="' + title + '"><button id="outside">Outside chat</button>';
  if (url === twitchWithoutChat) return header + '<div class="site-chat video-chat">Chat replay unavailable</div><video controls style="width:480px;height:270px"></video>';
  if (u.hostname === 'www.twitch.tv') {
    const notice = '<div class="chat-line__message"><span data-a-target="chat-message-username">Member</span>' +
      '<span class="user-notice-line__message">Subscribed with Prime</span><span class="text-fragment">Prime live</span></div>';
    return header + '<div data-a-target="right-column-chat-bar" style="width:0;height:620px"></div>' +
      '<div class="site-chat chat-room" data-test-selector="chat-room-component-layout">' +
      (replay ? '' : twitchPanels) + '<div id="log" data-test-selector="chat-scrollable-area__message-container">' +
      twitchRow.replace('Live message', replay ? 'Replay message' : 'Live message') + (replay ? '' : notice) + '</div>' +
      (replay ? '' : '<div class="web-editor" data-a-target="chat-input" contenteditable="true"></div>' +
        '<button class="web-send" data-a-target="chat-send-button">Send</button>') + '</div>' + media + actions + (replay ? '' : publicProfile);
  }
  if (u.hostname === 'kick.com') return header +
    '<aside id="channel-chatroom" class="site-chat"><div id="chatroom-messages">' +
    '<div data-index="1"><button data-prevent-expand="true" title="KickViewer">KickViewer</button>' +
    '<span data-testid="message-content">' + (replay ? 'Replay message' : 'Kick message') + '</span></div></div>' +
    (replay ? '' : '<div class="web-editor" data-testid="chat-input" contenteditable="true"></div>' +
      '<button class="web-send" id="send-message-button">Send</button>') + '</aside>' + media + actions;
  if (u.pathname === '/live_chat' && u.searchParams.get('v') === 'NoChat12345')
    return header + '<p>Chat disabled for this stream</p>';
  if (u.pathname.startsWith('/live_chat')) return header +
    '<yt-live-chat-item-list-renderer style="display:block"><div id="items">' +
    '<yt-live-chat-text-message-renderer id="message-1"><span id="author-name">@YTViewer</span><span id="message">' +
    (replay ? 'Replay message' : 'YouTube message') + '</span></yt-live-chat-text-message-renderer></div></yt-live-chat-item-list-renderer>' +
    (replay || !youtubeSignedIn ? '' : '<yt-live-chat-message-input-renderer>' +
      '<div id="input" contenteditable="true" hidden></div><div class="web-editor" id="input" role="textbox" contenteditable="plaintext-only"></div>' +
      '<div id="send-button"><button class="web-send" data-delayed hidden>Send</button></div></yt-live-chat-message-input-renderer>') + actions;
  const frameUrl = '/live_chat' + (replay ? '_replay' : '') + '?v=' + u.searchParams.get('v');
  const frame = url === youtubeWithoutChat ?
    '<iframe title="Site chat"></iframe><script>document.querySelector("iframe").contentWindow.location.replace(' +
      JSON.stringify(frameUrl) + ');</script>' : '<iframe title="Site chat" src="' + frameUrl + '"></iframe>';
  return header + '<ytd-masthead>' + (youtubeSignedIn ?
    '<button id="avatar-btn"><img src="' + accountAvatar + '" alt=""></button>' :
    '<a href="' + youtubeLogin + '">Sign in</a>') + '</ytd-masthead>' +
    '<ytd-video-owner-renderer><a id="avatar"><img src="' + ownerAvatar + '" alt=""></a><div id="channel-name"><a href="/@CreatorLive">Creator Live</a></div></ytd-video-owner-renderer>' +
    '<div id="view-count" aria-label="43,509 watching">12345678901234567890123456789</div>' +
    '<ytd-live-chat-frame id="chat" class="site-chat">' + frame + '</ytd-live-chat-frame>' + media;
}

async function replace(page, url, message) {
  await page.goto(url);
  await page.getByRole('button', {name:'YT-Chatterino', exact:true}).click();
  const frame = page.frameLocator(label);
  await frame.getByText(message, {exact:false}).first().waitFor({timeout:12000});
  return frame;
}
async function chatMenu(frame, name) {
  await frame.getByRole('button', {name:'Chat actions'}).click();
  await frame.getByRole('button', {name, exact:true}).click();
}
async function typeAndSend(frame, text) {
  await frame.locator('#message').fill(text);
  await frame.getByRole('button', {name:'Send', exact:true}).click();
  await frame.locator('#message').evaluate(el => new Promise(resolve => {
    if (!el.disabled) resolve();
    else new MutationObserver((_, observer) => { if (!el.disabled) { observer.disconnect(); resolve(); } })
      .observe(el, {attributes:true, attributeFilter:['disabled']});
  }));
}

(async () => {
  let context;
  try {
    await once(server.listen(38496, '127.0.0.1'), 'listening');
    context = await chromium.launchPersistentContext(path.join(temp, 'profile'), {
      headless:true, channel:'chromium', args:['--disable-extensions-except=' + extension, '--load-extension=' + extension]
    });
    for (const pattern of ['https://www.twitch.tv/**', 'https://kick.com/**', 'https://www.youtube.com/**'])
      await context.route(pattern, route => route.fulfill({contentType:'text/html', body:website(route.request().url())}));
    await context.route(youtubeLogin, route => {
      youtubeSignedIn = true;
      return route.fulfill({contentType:'text/html', body:'<a href="' + youtube + '">Return to the stream</a>'});
    });
    await context.route(emote, route => route.fulfill({contentType:'image/png', body:Buffer.from(icons.prime.split(',')[1], 'base64')}));
    await context.route('https://yt3.ggpht.com/**', route => route.fulfill({contentType:'image/png', body:Buffer.from(icons.prime.split(',')[1], 'base64')}));
    const worker = context.serviceWorkers()[0] || await context.waitForEvent('serviceworker');
    const page = await context.newPage();
    const websiteSwitch = page.getByRole('button', {name:'YT-Chatterino', exact:true});
    await page.goto(twitchWithoutChat);
    await page.getByText('Chat replay unavailable').waitFor();
    await delay(1500);
    assert.equal(await websiteSwitch.count(), 0);
    assert.equal(await page.locator(label).count(), 0);
    await page.goto(youtubeWithoutChat);
    const disabledChat = page.frameLocator('iframe[title="Site chat"]');
    await disabledChat.getByText('Chat disabled for this stream').waitFor();
    await delay(2200);
    assert.equal(await websiteSwitch.count(), 0);
    await disabledChat.locator('body').evaluate(body => {
      body.insertAdjacentHTML('beforeend', '<yt-live-chat-item-list-renderer><div id="items"></div></yt-live-chat-item-list-renderer>');
    });
    await websiteSwitch.waitFor();
    await disabledChat.locator('yt-live-chat-item-list-renderer').evaluate(log => log.remove());
    await websiteSwitch.waitFor({state:'detached'});
    let chat = await replace(page, twitch, 'Live message');
    assert.notEqual(await chat.locator('#messages .name').first().evaluate(el => getComputedStyle(el).color),
      'rgb(0, 0, 0)', 'A black website username must remain readable in dark chat.');
    assert.equal(context.pages().length, 2, 'The site button must work without opening pairing setup.');
    assert.equal(await worker.evaluate(() => desktop.ready), false);
    const titleText = chat.locator('.stream-title > span:last-child');
    assert(await titleText.evaluate(el => el.scrollHeight > el.clientHeight));
    const resize = chat.locator('#header-resize'), point = await resize.boundingBox();
    await page.mouse.move(point.x + 50, point.y + 2);
    await page.mouse.down(); await page.mouse.move(point.x + 50, point.y + 35, {steps:5}); await page.mouse.up();
    assert.equal(await resize.getAttribute('aria-valuenow'), '3');
    assert((await titleText.evaluate(el => el.clientHeight)) > 16);
    chat = await replace(page, twitch, 'Live message');
    assert.equal(await chat.locator('#header-resize').getAttribute('aria-valuenow'), '3');
    await chat.locator('#header-resize').dblclick();
    assert.equal(await chat.locator('.event-icon').getAttribute('src'), icons.prime);
    const originalPageCount = context.pages().length;
    await chatMenu(chat, 'Mixed chats');
    await chat.locator('#mixed-setup').waitFor({state:'visible'});
    assert.equal(context.pages().length, originalPageCount, 'Pairing must open in the browser chat panel.');
    await chat.locator('#mixed-code').fill(code);
    await chat.getByRole('button', {name:'Connect', exact:true}).click();
    await chat.getByText('Open the desktop app and select Connect.').waitFor();
    await chat.locator('#mixed-setup-close').click();

    await chat.locator('#messages img.emote').first().hover();
    await chat.getByText('Twitch · Emote', {exact:true}).waitFor();
    await chat.locator('#messages img.badge').first().hover();
    await chat.getByText('Twitch · Badge', {exact:true}).waitFor();
    await page.locator('#outside').hover();
    await chat.locator('.asset-tooltip').waitFor({state:'hidden'});
    await chat.getByRole('button', {name:'Choose emote'}).click();
    await chat.getByRole('button', {name:'Kappa', exact:true}).waitFor();
    await chat.getByRole('tab', {name:'Emojis', exact:true}).click();
    await chat.getByRole('button', {name:'😀', exact:true}).click();
    await chat.locator('#close-picker').click();
    assert.equal(await chat.locator('#message').inputValue(), '😀 ');
    await chat.locator('#message').clear();

    await chatMenu(chat, 'Appearance');
    await chat.getByLabel('Message font size (pt)', {exact:true}).fill('15');
    await chat.getByLabel('Show timestamps', {exact:true}).uncheck();
    await chat.getByLabel('Show stream title', {exact:true}).uncheck();
    await chat.getByRole('button', {name:'Apply', exact:true}).click();
    await chat.locator('html.no-timestamps').waitFor({state:'attached'});
    assert.equal(await chat.locator('html').evaluate(el => el.style.getPropertyValue('--message-size')), '20px');
    assert(!((await chat.locator('.stream-title > span:last-child').textContent()).includes(title)));
    chat = await replace(page, twitch, 'Live message');
    assert.equal(await chat.locator('html').evaluate(el => el.style.getPropertyValue('--message-size')), '20px');
    await chatMenu(chat, 'Appearance');
    await chat.getByRole('button', {name:'Reset', exact:true}).click();
    await chat.locator('html.no-timestamps').waitFor({state:'detached'});
    await chat.getByText(title, {exact:false}).waitFor({state:'attached'});
    await chat.locator('.row').filter({hasText:'Live message'}).hover();
    await chat.getByText('Paused', {exact:true}).waitFor();
    await page.locator('#log').evaluate((el, row) =>
      el.insertAdjacentHTML('beforeend', row.replace('original', 'later').replace('Live message', 'While paused')), twitchRow);
    await delay(1000);
    assert.equal(await chat.getByText('While paused', {exact:false}).count(), 0);
    await page.locator('#outside').hover();
    await chat.getByText('While paused', {exact:false}).waitFor();
    await chat.locator('#message').press('Control+f');
    const find = chat.locator('#find-text');
    await find.fill('kAPpa');
    assert.equal(await chat.locator('#find-count').textContent(), '1/2');
    await find.press('Enter');
    assert.match(await chat.locator('.find-current').textContent(), /While paused/);
    await find.press('Enter');
    assert.match(await chat.locator('.find-current').textContent(), /Live message/);
    await find.press('Shift+Enter');
    await page.locator('#log').evaluate((log, row) => log.insertAdjacentHTML('beforeend',
      row.replace('original','extra').replace('Live message','Added during search').replace('<img src=', '<button><img class="chat-line__message--emote" src=').replace('</span><button type="button"', '</button></span><button type="button"')), twitchRow);
    await chat.locator('#find-count').getByText('2/3').waitFor();
    assert.match(await chat.locator('.find-current').textContent(), /While paused/);
    await find.fill('from:@Viewer on:TWITCH while paused');
    assert.equal(await chat.locator('#find-count').textContent(), '1/1');
    await chat.getByRole('button', {name:'Search filters'}).click();
    await chat.locator('[data-filter="on:youtube"]').click();
    assert.equal(await chat.locator('#find-count').textContent(), '0/0');
    await chat.locator('[data-filter="on:youtube"]').click();
    assert.equal(await chat.locator('#find-count').textContent(), '1/1');
    await chat.locator('[data-filter="from:"]').click();
    assert.equal(await find.inputValue(), 'while paused');
    await chat.locator('[data-filter="from:"]').click();
    await find.pressSequentially('viewer');
    assert.equal(await find.inputValue(), 'from:viewer while paused');
    assert.equal(await chat.locator('#find-count').textContent(), '1/1');
    await find.fill('from:view');
    assert.equal(await chat.locator('#find-count').textContent(), '0/0');
    await find.fill('no matching text');
    assert.equal(await chat.locator('#find-count').textContent(), '0/0');
    await find.press('Escape');
    assert.equal(await chat.locator('#chat-find').isVisible(), false);
    assert.equal(await chat.locator('#find-options').isVisible(), false);
    assert.equal(await chat.locator('.find-hit').count(), 0);
    await chat.locator('.row').filter({hasText:'Live message'}).click({button:'right'});
    await chat.locator('#reply-text').waitFor();
    assert.match(await chat.locator('#reply-text').textContent(), /^Replying to Viewer/);
    await chat.locator('#message').fill('Kap');
    const suggestion = chat.getByRole('option', {name:'Kappa', exact:true});
    await suggestion.locator('img').waitFor();
    await chat.locator('#message').press('ArrowDown');
    await chat.locator('#message').press('Enter');
    assert.equal(await chat.locator('#message').inputValue(), 'Kappa ');
    assert.equal(await page.locator('body').getAttribute('data-sent'), null);
    await chat.locator('#message').fill('Kap');
    await chat.locator('#message').press('Tab');
    await chat.locator('#message').evaluate(el => new Promise((resolve, reject) => {
      const limit = Date.now() + 3000;
      const check = () => el.value === 'Kappa ' ? resolve() : Date.now() > limit ? reject(Error('Tab completion timed out')) : setTimeout(check, 30);
      check();
    }));
    await typeAndSend(chat, 'Twitch fixture reply');
    assert.equal(await page.locator('body').getAttribute('data-sent'), 'Twitch fixture reply');
    assert.equal(await page.locator('body').getAttribute('data-replied'), 'yes');
    await chat.locator('.row').filter({hasText:'Live message'}).locator('.body').click();
    await chat.getByRole('link', {name:'Open profile'}).waitFor();
    assert.equal(await chat.getByRole('link', {name:'Open profile'}).getAttribute('href'), 'https://www.twitch.tv/viewer');
    await chat.getByText('Public fixture biography').waitFor();
    await chat.getByText('04/11/2020').waitFor();
    await chat.getByRole('button', {name:'Highlight', exact:true}).click();
    await chat.getByRole('button', {name:'Remove highlight', exact:true}).waitFor();
    await chat.getByRole('button', {name:'Mention', exact:true}).click();
    assert.equal(await chat.locator('#message').inputValue(), '@viewer ');
    assert(await chat.locator('#messages .row.profile-highlight').count());
    await page.locator('.web-editor').evaluate(el => { el.textContent = 'Website draft'; });
    await typeAndSend(chat, 'Do not overwrite the draft');
    await chat.getByText('The website chat box has a draft.').waitFor();
    assert.equal(await page.locator('.web-editor').innerText(), 'Website draft');
    assert.equal(await page.locator('body').getAttribute('data-sent-count'), '1');
    await page.locator('.web-editor').evaluate(el => { el.textContent = ''; });

    // A virtualized site can reuse a visible row for another author before the next poll.
    await chat.locator('#messages .row').filter({hasText:'Added during search'}).click({button:'right'});
    await page.locator('#log [data-message-id="extra"]').evaluate(row => {
      row.dataset.messageId = 'replacement';
      row.querySelector('[data-a-user]').dataset.aUser = 'other';
    });
    await typeAndSend(chat, 'Stale reply must stay a draft');
    assert.equal(await page.locator('body').getAttribute('data-sent-count'), '1');
    assert.equal(await chat.locator('#message').inputValue(), 'Stale reply must stay a draft');
    await chat.locator('#cancel-reply').click();
    const composer = chat.locator('#message');
    await composer.focus();
    await composer.evaluate(el => el.setSelectionRange(2, 9));
    await composer.press('ArrowUp');
    assert.equal(await composer.inputValue(), 'Twitch fixture reply');
    await composer.press('ArrowDown');
    assert.equal(await composer.inputValue(), 'Stale reply must stay a draft');
    assert.deepEqual(await composer.evaluate(el => [el.selectionStart, el.selectionEnd]), [2, 9]);
    await composer.clear();
    await page.locator('.web-editor').evaluate(el => el.setAttribute('aria-disabled','true'));
    await chat.locator('#send-form').waitFor({state:'hidden'});
    await page.locator('.web-editor').evaluate(el => el.removeAttribute('aria-disabled'));
    await chat.locator('#send-form').waitFor();
    await chat.locator('#messages .row').filter({hasText:'Live message'}).click({button:'right'});
    await chat.locator('#cancel-reply').click();

    const session = await page.locator(label).getAttribute('src');
    await chatMenu(chat, 'Website chat');
    await page.locator(label).waitFor({state:'hidden'});
    await page.locator('.pinned-chat__message').evaluate(el => { el.prepend('Updated '); });
    await chat.getByText('Updated Pinned', {exact:false}).waitFor({state:'attached'});
    await page.getByRole('button', {name:'YT-Chatterino', exact:true}).click();
    await page.locator(label).waitFor({state:'visible', timeout:2000});
    assert.equal(await page.locator(label).getAttribute('src'), session);
    for (const text of ['Pinned message', 'What next?', 'Will they win?'])
      assert(await chat.getByText(text, {exact:true}).isVisible());
    assert(await chat.locator('.engagement.hype').isVisible());

    const youtubePage = await context.newPage();
    const youtubeChat = await replace(youtubePage, youtube, 'YouTube message');
    assert.equal(await youtubeChat.locator('.stream-title img.channel-icon').getAttribute('src'), ownerAvatar);
    assert.match(await youtubeChat.locator('.stream-title').textContent(), /43,509/);
    assert.doesNotMatch(await youtubeChat.locator('.stream-title').textContent(), /1234567890/);
    await youtubeChat.getByRole('button', {name:'Sign in to YouTube'}).click();
    await youtubePage.waitForURL(youtubeLogin);
    const returns = await worker.evaluate(() => chrome.storage.session.get(null));
    assert(Object.values(returns).some(state => state.url === youtube),
      'The sign-in return must survive background suspension.');
    await youtubePage.getByRole('link', {name:'Return to the stream'}).click();
    await youtubeChat.locator('#message').waitFor({timeout:12000});
    assert.equal(await youtubeChat.locator('#account-avatar').getAttribute('src'), accountAvatar);
    assert.equal(await worker.evaluate(() => desktop.ready), false);
    await youtubeChat.locator('.row').filter({hasText:'YouTube message'}).click({button:'right'});
    assert.equal(await youtubeChat.locator('#message').inputValue(), '@YTViewer ');
    await typeAndSend(youtubeChat, 'YouTube fixture message');
    const websiteYouTube = youtubePage.frameLocator('iframe[title="Site chat"]');
    assert.equal(await websiteYouTube.locator('body').getAttribute('data-sent'), 'YouTube fixture message',
      JSON.stringify({feedback:await youtubeChat.locator('#chat-feedback').textContent(),
        editor:await websiteYouTube.locator('.web-editor').innerText(), draft:await youtubeChat.locator('#message').inputValue()}));
    await websiteYouTube.locator('.web-editor').evaluate(editor => {
      editor.setAttribute('aria-disabled', 'true');
      editor.insertAdjacentHTML('afterend', '<yt-live-chat-restricted-participation-renderer>Members-only chat</yt-live-chat-restricted-participation-renderer>');
    });
    await youtubeChat.getByText('Members-only chat', {exact:true}).waitFor();
    assert.equal(await youtubeChat.getByRole('button', {name:'Sign in to YouTube'}).count(), 0);
    await youtubeChat.getByRole('button', {name:'Open YouTube chat'}).waitFor();
    const modeHandle = youtubeChat.getByRole('separator', {name:'Chat mode height'});
    await modeHandle.press('End');
    await youtubeChat.locator('#status').waitFor({state:'hidden'});
    assert.equal(await worker.evaluate(async () => (await chrome.storage.local.get('browserChatModeLines')).browserChatModeLines), 0);
    await modeHandle.press('ArrowDown');
    await youtubeChat.getByText('Members-only chat', {exact:true}).waitFor();
    assert.equal(await modeHandle.getAttribute('aria-valuenow'), '1');
    await modeHandle.dblclick();
    await youtubeChat.getByText('Members-only chat', {exact:true}).waitFor();
    await websiteYouTube.locator('.web-editor').evaluate(editor => {
      editor.removeAttribute('aria-disabled');
      editor.nextElementSibling.remove();
    });
    await youtubeChat.locator('#message').waitFor();

    const kickPage = await context.newPage();
    const kickChat = await replace(kickPage, kick, 'Kick message');
    await typeAndSend(kickChat, 'Kick fixture message');
    assert.equal(await kickPage.locator('body').getAttribute('data-sent'), 'Kick fixture message');
    for (const url of replayUrls) {
      const replay = await replace(kickPage, url, 'Replay message');
      assert.match(await replay.locator('.stream-title > span:last-child').innerText(), /^VOD - /);
      assert.equal(await replay.locator('#send-form').isVisible(), false);
      await chatMenu(replay, /^Search messages/);
      await replay.locator('#find-text').fill('replay message');
      assert.equal(await replay.locator('#find-count').textContent(), '1/1');
      await replay.locator('#find-close').click();
      if (url.includes('kick.com/')) {
        // The search bar closed under the pointer. Leave the log to release hover pause.
        await replay.locator('#chat-menu-button').hover();
        await replay.locator('#paused').waitFor({state:'hidden'});
        await kickPage.locator('#chatroom-messages').evaluate(el => {
          el.firstElementChild.dataset.index = '42';
          el.querySelector('[data-testid="message-content"]').textContent = 'Message after seek';
          document.querySelector('video').dispatchEvent(new Event('seeked'));
        });
        await replay.getByText('Message after seek').waitFor();
        assert.equal(await replay.getByText('Replay message').count(), 0);
      }
    }

    assert.equal(calls.length, 0, 'Standalone reading must work before the desktop connects.');
    await worker.evaluate(code => chrome.storage.local.set({browserChatCode:code}), code);
    await page.bringToFront();
    // Advertise desktop support once the standalone checks have finished.
    desktopAvailable = true;
    for (const ws of bridgeClients) ws.send(bridgeReady);
    for (let attempt = 0; attempt < 100 && !await worker.evaluate(() => desktop.ready); attempt++) await delay(100);
    assert(await worker.evaluate(() => desktop.ready && desktop.browserChat), 'The fixture desktop never advertised browser chat.');
    await page.waitForFunction(previous => {
      const panel = document.querySelector('iframe[title="YT-Chatterino chat"]');
      return panel && panel.src !== previous && panel.style.visibility === 'visible';
    }, session);
    await chat.getByText('Live message', {exact:false}).first().waitFor();
    const offlineTitle = chat.locator('.stream-title').filter({hasText:'Offline - Next stream tomorrow'});
    assert.equal(await offlineTitle.locator('img').getAttribute('src'), ownerAvatar);
    await offlineTitle.locator('img').hover();
    const channelTip = chat.getByRole('tooltip').filter({hasText:'Kick · Channel'});
    await channelTip.getByText(offline.name, {exact:true}).waitFor();
    assert.equal(await channelTip.locator('img').getAttribute('src'), ownerAvatar);
    await chat.getByRole('button', {name:'Choose emote'}).click();
    await chat.getByText('Subscriber emotes enabled for @viewer').waitFor();
    await chat.getByRole('button', {name:'Next', exact:true}).click();
    await chat.getByRole('button', {name:'Subscriber204', exact:true}).waitFor();
    await chat.locator('#emote-search').fill('subscriber001');
    await chat.getByRole('button', {name:'Subscriber001', exact:true}).waitFor();
    await chat.getByRole('tab', {name:'Global', exact:true}).click();
    await chat.locator('#emote-search').clear();
    await chat.getByRole('button', {name:'DesktopGlobal', exact:true}).waitFor();
    await chat.locator('#close-picker').click();
    await chatMenu(chat, /^Live channels/);
    await chat.getByRole('button', {name:'Search again'}).click();
    await chat.getByRole('button', {name:'Search again'}).click();
    await chat.getByRole('button', {name:'Link', exact:true}).click();
    await chat.locator('#related-close').click();
    // Closing the dialog can place the pointer over the log and pause incoming rows.
    await chat.locator('#chat-menu-button').hover();
    await chat.locator('#paused').waitFor({state:'hidden'});
    await chat.getByText('Linked message', {exact:false}).waitFor();
    const linkedIcon = chat.locator('#messages .row').filter({hasText:'Linked message'}).locator('[data-channel-icon]');
    // Scrolling dismisses previews. Finish the automatic scroll before exercising keyboard focus.
    await linkedIcon.scrollIntoViewIfNeeded();
    await linkedIcon.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    await linkedIcon.focus();
    await chat.getByRole('tooltip').filter({hasText:'YouTube · Channel'}).getByText(linked.name, {exact:true}).waitFor();
    const anchorKey = await chat.locator('#channel').inputValue();
    const anchorRow = chat.locator('#messages .row').filter({hasText:'Live message'}).first();
    const anchorId = await anchorRow.getAttribute('data-seq');
    const linkedRow = chat.locator('#messages .row').filter({hasText:'Linked message'});
    const linkedId = await linkedRow.getAttribute('data-seq');
    assert.notEqual(linkedId, '1');
    await linkedRow.locator('.name').click();
    await chat.locator('#detail-messages').getByText('Outside retained history', {exact:false}).waitFor();
    assert.deepEqual(await chat.locator('#detail-messages .row').evaluateAll(rows => rows.map(row => row.dataset.seq)), [linkedId, '0']);
    await chat.locator('#detail-close').click();
    await anchorRow.click({button:'right'});
    await chat.locator('#message').fill('Draft in Twitch');
    await chat.locator('#channel').selectOption(linked.key);
    assert.equal(await chat.locator('#message').inputValue(), '');
    assert.equal(await chat.locator('#reply').isVisible(), false);
    await chat.locator('#message').fill('Draft in YouTube');
    await chat.locator('#chat-menu-button').hover();
    await chat.locator('#paused').waitFor({state:'hidden'});
    await page.locator('#log [data-message-id="original"] [data-a-target="chat-line-message-body"]').evaluate(el =>
      el.insertAdjacentHTML('beforeend', '<a href="https://example.org/old">example…</a>'));
    await anchorRow.locator('a[href="https://example.org/old"]').waitFor();
    await page.locator('#log a').first().evaluate(el => { el.href = 'https://example.org/complete'; });
    await chat.locator('#chat-menu-button').hover();
    await anchorRow.locator('a[href="https://example.org/complete"]').waitFor();
    await chat.locator('#message').press('Control+f');
    await chat.locator('#find-text').fill('has:link on:twitch');
    assert.equal(await chat.locator('#find-count').textContent(), '1/1');
    await chat.locator('#find-text').fill('on:youtube linked message');
    assert.equal(await chat.locator('#find-count').textContent(), '1/1');
    await chat.locator('#find-text').press('Escape');
    assert.equal(await anchorRow.getAttribute('data-seq'), anchorId);
    assert.equal(await chat.locator('#messages .row').last().getAttribute('data-seq'), linkedId);
    await chat.locator('#channel').selectOption(anchorKey);
    assert.equal(await chat.locator('#message').inputValue(), 'Draft in Twitch');
    assert.equal(await chat.locator('#reply').isVisible(), true);
    await chat.locator('#channel').selectOption(linked.key);
    assert.equal(await chat.locator('#message').inputValue(), 'Draft in YouTube');
    // Change the destination synchronously while the trusted submit awaits the website.
    await chat.locator('#send-form').evaluate((form, key) => form.addEventListener('submit', () => {
      const channel = document.querySelector('#channel');
      channel.value = key;
      channel.dispatchEvent(new Event('change'));
    }, {once:true}), anchorKey);
    await chat.locator('#message').fill('Mixed destination uses its own website');
    await chat.locator('#send').click();
    assert.equal(await chat.locator('#message').inputValue(), 'Draft in Twitch');
    await websiteYouTube.locator('body[data-sent="Mixed destination uses its own website"]').waitFor({state:'attached'});
    await chat.locator('#channel').selectOption(linked.key);
    await chat.locator('#message:enabled').waitFor();
    assert.equal(await chat.locator('#message').inputValue(), '');
    await chat.locator('#message').fill('Unsent YT text');
    await chat.locator('#message').press('ArrowUp');
    assert.equal(await chat.locator('#message').inputValue(), 'Mixed destination uses its own website');
    await chat.locator('#channel').selectOption(anchorKey);
    await chat.locator('#message').press('ArrowUp');
    assert.equal(await chat.locator('#message').inputValue(), 'Draft in Twitch');
    await chat.locator('#channel').selectOption(linked.key);
    await chat.locator('#message').press('ArrowDown');
    assert.equal(await chat.locator('#message').inputValue(), 'Unsent YT text');
    await chat.locator('#channel').selectOption(anchorKey);
    assert.equal(await chat.locator('#message').inputValue(), 'Draft in Twitch');
    assert.equal(await chat.locator('#reply').isVisible(), true);
    assert.equal(calls.filter(call => call.path === '/api/discover').length, 2);
    assert(!calls.some(call => call.path === '/api/send'));
    // Small side panels must still show messages below a large channel roster and many pins.
    crowdedChat = true;
    await page.locator('.site-chat').evaluate(el => { el.style.height = '400px'; });
    await chat.locator('#chat-menu-button').hover();
    await chat.locator('.stream-title').nth(12).waitFor({state:'attached'});
    await chat.locator('#message').press('Control+f');
    await chat.locator('#find-filter').click();
    await chat.locator('#find-text').fill('on:twitch');
    assert(await chat.locator('#messages').evaluate(el => el.clientHeight >= 120));
    assert(await chat.locator('#stream-titles').evaluate(el => el.scrollHeight > el.clientHeight));
    assert(await chat.locator('#engagements').evaluate(el => el.scrollHeight > el.clientHeight));
    assert(await chat.locator('#send-form').evaluate(el => el.getBoundingClientRect().bottom <= innerHeight + 1));
    await chat.locator('#find-close').click({timeout:3000});
    crowdedChat = false;
    await page.locator('.site-chat').evaluate(el => { el.style.height = ''; });
    const mixed = await page.locator(label).getAttribute('src');
    await chatMenu(chat, 'This site only');
    await page.waitForFunction(previous => {
      const panel = document.querySelector('iframe[title="YT-Chatterino chat"]');
      return panel && panel.src !== previous && panel.style.visibility === 'visible';
    }, mixed);
    await chat.getByText('Live message', {exact:false}).first().waitFor();
    assert.equal(await chat.getByText('Linked message', {exact:false}).count(), 0);
    console.log('PASS: chat availability, titles, modes, previews, emotes, mixed replies, independent drafts, link edits, message search, live chat and replay');
  } finally {
    await context?.close();
    if (server.listening) await new Promise(resolve => server.close(resolve));
  }
})().catch(error => {console.error(error); process.exitCode = 1;});
