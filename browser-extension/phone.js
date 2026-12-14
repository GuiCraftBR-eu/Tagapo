'use strict';
const $ = id => document.getElementById(id);
let cursor = 0, revision = 0, sources = [], replySeq = 0, polling = false, timer = null, catalog = [];
let detail = null, detailTimer = null, detailRequest = 0;
let stripeBySeq = new Map(), nextStripe = false, categoryTimer = null, categoryRequest = 0;
let language = 'en';
const browserMode = ['chrome-extension:', 'moz-extension:'].includes(location.protocol);
const extension = browserMode ? globalThis.browser || globalThis.chrome : null;
let alertIcons = {}, roleIcons = {}, browserReplay = false, hasRendered = false, mixedChat = false;
let browserPort, browserConnected, nextRequest = 0, feedbackTimer;
let hoverPaused = false, followOnLeave = false, heldReset = false, heldMessages = [];
const drafts = new Map(), sending = new Map(), histories = new Map();
let composerSource = '';
const searchText = new WeakMap();
let findQuery = '', findRows = [], findIndex = -1;
let search = parseSearch('');
let dismissAssetTooltip = () => {};
const pendingRequests = new Map();
if (browserMode) {
  document.documentElement.classList.add('embedded-chat');
  browserPort = extension.runtime.connect({name:'live-chat:' + location.hash.slice(1)});
  browserConnected = new Promise(resolve => {
    browserPort.onMessage.addListener(message => {
      if (message.type === 'open') { resolve(message.status === 200); return; }
      if (message.type === 'pointer-out') { dismissAssetTooltip(); resumeBrowserLog(); return; }
      if (message.type === 'mixed-setup') { showMixedSetup(message); return; }
      if (message.type === 'mixed-ready') { $('mixed-setup').close(); return; }
      const pending = pendingRequests.get(message.request);
      if (!pending) return;
      pendingRequests.delete(message.request); clearTimeout(pending.timer);
      pending.resolve(message);
    });
    browserPort.onDisconnect.addListener(() => {
      resolve(false);
      for (const pending of pendingRequests.values()) {
        clearTimeout(pending.timer); pending.resolve({status:503});
      }
      pendingRequests.clear();
      browserConnected = Promise.resolve(false);
    });
  });
}
const pt = {
  'Search messages':'Buscar mensagens', 'Previous match':'Resultado anterior', 'Next match':'Próximo resultado',
  'Search filters':'Filtros de pesquisa', 'From user…':'De um usuário…', 'Links':'Links', 'Alerts':'Alertas',
  'Up and Down recall sent messages for this channel.':'Use as setas para cima e para baixo para rever mensagens enviadas neste canal.',
  'Close search':'Fechar busca', 'Channel unavailable.':'Canal indisponível.',
  'Enter the six-digit code shown on your computer.':'Digite o código de seis dígitos mostrado no computador.',
  'Pairing code':'Código de pareamento', 'Connect':'Conectar',
  'Use a trusted local network. The computer must remain on with the app open.':'Use uma rede local confiável. O computador deve permanecer ligado com o app aberto.',
  'Disconnect':'Desconectar', 'Send':'Enviar', 'Connection failed.':'Falha na conexão.',
  'Please wait and try again.':'Aguarde e tente novamente.', 'Reply':'Responder',
  'Replying to ':'Respondendo a ', 'Moderate':'Moderar',
  'Delete message':'Excluir mensagem', 'Timeout · 10 minutes':'Timeout · 10 minutos',
  'Ban user':'Banir usuário', 'Unban user':'Desbanir usuário', 'Cancel':'Cancelar',
  'Confirm action for ':'Confirmar ação para ',
  'No open channels':'Nenhum canal aberto', 'Disconnected. Retrying…':'Desconectado. Tentando novamente…',
  'Disconnected.':'Desconectado.', 'Send a message…':'Envie uma mensagem…',
  'Invalid or expired code.':'Código inválido ou expirado.',
  'Pair again on your PC.':'Faça o pareamento novamente no computador.',
  'Invalid channel.':'Canal inválido.', 'Invalid message or reply.':'Mensagem ou resposta inválida.',
  'Moderation is unavailable.':'Moderação indisponível.', 'Please wait.':'Aguarde.',
  'Search emotes':'Buscar emotes', 'Channel':'Canal', 'Message':'Mensagem', 'Choose emote':'Escolher emote',
  'PHONE':'CELULAR', 'Reply thread':'Conversa', 'Message history':'Histórico de mensagens',
  'Only messages retained in this app are available.':'Somente mensagens mantidas neste aplicativo estão disponíveis.',
  'Message is no longer available.':'A mensagem não está mais disponível.', 'No reply thread.':'Não há conversa de resposta.',
  'Copy':'Copiar', 'Copied!':'Copiado!', 'Select the name to copy it.':'Selecione o nome para copiá-lo.',
  'Edit channel':'Editar canal', 'Stream title':'Título da live', 'Search category':'Buscar categoria',
  'Keep current category':'Manter categoria atual', 'Save':'Salvar', 'Choose a category':'Escolha uma categoria',
  'Channel editing is unavailable.':'Edição do canal indisponível.',
  'Enable the required permissions on the computer.':'Ative as permissões necessárias no computador.',
  'Invalid mention.':'Menção inválida.', 'No retained messages.':'Nenhuma mensagem armazenada.',
  'Live channels':'Canais ao vivo', 'Website chat':'Chat do site', 'Link':'Vincular', 'Unlink':'Desvincular',
  'Search again':'Buscar novamente', 'Looking for similar live channels…':'Buscando canais parecidos ao vivo…',
  'Confirm that a match belongs to this creator before linking it.':'Confirme que o canal é deste criador antes de vinculá-lo.',
  'Pinned message':'Mensagem fixada', 'Poll':'Enquete', 'Poll result':'Resultado da enquete',
  'Prediction':'Previsão', 'Hype Train':'Trem do Hype', 'Golden Kappa Train':'Trem do Kappa Dourado',
  'Hide poll':'Ocultar enquete', 'Hide predict':'Ocultar previsão', 'Channel Points':'Pontos do canal',
  'Vote':'Votar', 'Predict':'Prever', 'Confirm':'Confirmar', 'Load prediction choices':'Carregar opções da previsão',
  'Vote confirmed.':'Voto confirmado.', 'Already voted.':'Já votou.', 'Action unavailable.':'Ação indisponível.',
  'Check the website chat to confirm the result.':'Confira o chat do site para confirmar o resultado.',
  'Recent activity':'Atividade recente', 'No activity received yet.':'Nenhuma atividade recebida ainda.',
  'Recipient details unavailable':'Dados de destinatários indisponíveis',
  'No matching live channels found.':'Nenhum canal parecido ao vivo encontrado.',
  'Waiting for channel details.':'Aguardando informações do canal.',
  'Chat actions':'Ações do chat', 'Suggestions':'Sugestões', '↓ Latest':'↓ Últimas',
  'Paused':'Pausado', 'Mixed chats':'Chats mistos', 'This site only':'Somente este site',
  'User profile':'Perfil do usuário', 'Open profile':'Abrir perfil',
  'Waiting for the website chat…':'Aguardando o chat do site…',
  'Sign in on the website to chat.':'Entre na sua conta no site para conversar.',
  'Open this channel on its website before sending.':'Abra este canal no site antes de enviar.',
  'The website chat box has a draft.':'A caixa de mensagem do site tem um rascunho.',
  'The original message is no longer available for replies.':'A mensagem original não está mais disponível para respostas.',
  'Check the website chat before trying again.':'Confira o chat do site antes de tentar novamente.',
  'Appearance':'Aparência', 'Apply':'Aplicar', 'Reset':'Redefinir', 'Message layout':'Layout das mensagens',
  'Stream header':'Cabeçalho da transmissão', 'Text and images':'Texto e imagens', 'Date and time':'Data e hora', 'Mouse':'Mouse',
  'Show timestamps':'Mostrar horários',
  'Compact message spacing':'Espaçamento compacto', 'Alternate message backgrounds':'Alternar fundo das mensagens',
  'Show viewer count':'Mostrar espectadores', 'Show stream duration':'Mostrar duração da transmissão',
  'Show category':'Mostrar categoria', 'Show stream title':'Mostrar título da transmissão',
  'Message font size (pt)':'Tamanho da fonte da mensagem (pt)', 'Username font size (pt)':'Tamanho da fonte do usuário (pt)',
  'Timestamp font size (pt)':'Tamanho da fonte do horário (pt)', 'Badge height (px)':'Altura dos badges (px)',
  'Emote height (px)':'Altura dos emotes (px)', 'Date format':'Formato de data', 'Timestamp format':'Formato de horário',
  'Mouse wheel speed':'Velocidade da roda do mouse', 'Pause on mouse hover':'Pausar ao passar o mouse',
  'Recent messages':'Mensagens recentes', 'Highlight':'Destacar', 'Remove highlight':'Remover destaque', 'Mention':'Mencionar',
  'Public details unavailable':'Dados públicos indisponíveis', 'Loading public profile…':'Carregando perfil público…',
  'Created':'Criado em', 'Followers':'Seguidores', 'Subscribers':'Inscritos', 'Following since':'Seguindo desde',
  'Subscribed since':'Inscrito desde', 'Offline':'Offline', 'Sign in to YouTube':'Entrar no YouTube',
  'Open YouTube chat':'Abrir chat do YouTube', 'YouTube chat input is unavailable.':'O campo de mensagem do YouTube está indisponível.',
  'Stream title height':'Altura do título da transmissão', 'Badge':'Badge', 'Emote':'Emote',
  'Chat mode height':'Altura dos modos do chat',
  'Drag to resize chat modes. Double-click for the full text.':'Arraste para redimensionar os modos do chat. Clique duas vezes para ver o texto inteiro.',
  'Filter emotes in this tab…':'Filtrar emotes nesta aba…', 'Emotes in ':'Emotes em ',
  'Subs':'Inscritos', 'Global':'Globais', 'Emojis':'Emojis', 'Previous':'Anterior', 'Next':'Próxima',
  'Refresh subscriber emotes':'Recarregar emotes de inscritos', 'Loading subscriber emotes…':'Carregando emotes de inscritos…',
  'Subscriber emotes enabled for @':'Emotes de inscritos ativados para @',
  'Connect Twitch and enable subscriber emotes in the desktop app.':'Conecte a Twitch e ative os emotes de inscritos no aplicativo.',
  ' emotes · page ':' emotes · página ',
  'Open the desktop app and select Connect.':'Abra o aplicativo no computador e selecione Conectar.',
  'Open Browser extension setup in the desktop app and paste its pairing code here.':
    'Abra Configuração da extensão no aplicativo e cole aqui o código de pareamento.',
  'The desktop app rejected the code. Generate a new one in Browser extension setup.':
    'O aplicativo recusou o código. Gere outro em Configuração da extensão.'
};
function t(text) { return language === 'pt-BR' ? (pt[text] || text) : text; }
function translate() {
  document.documentElement.lang = language;
  document.querySelectorAll('[data-i18n]').forEach(el => { el.textContent = t(el.dataset.i18n); });
  $('message').placeholder = t('Send a message…');
  if (browserMode) {
    $('find-text').placeholder = t('Search messages');
    $('message').title = t('Up and Down recall sent messages for this channel.');
    for (const id of ['find-filter','find-text','find-previous','find-next','find-close']) {
      const element = $(id);
      element.dataset.label ||= element.getAttribute('aria-label');
      element.title = t(element.dataset.label);
      element.setAttribute('aria-label', element.title);
    }
  }
  $('emote-search').placeholder = t(browserMode ? 'Filter emotes in this tab…' : 'Search emotes');
  $('emote-search').setAttribute('aria-label', $('emote-search').placeholder);
  $('header-resize')?.setAttribute('aria-label', t('Stream title height'));
  $('chat-mode-resize')?.setAttribute('aria-label', t('Chat mode height'));
  $('channel').setAttribute('aria-label', t('Channel')); $('message').setAttribute('aria-label', t('Message'));
  $('show-emotes').setAttribute('aria-label', t('Choose emote'));
  $('chat-menu-button').setAttribute('aria-label', t('Chat actions'));
  $('completion-suggestions').setAttribute('aria-label', t('Suggestions'));
}
async function request(path, options = {}) {
  let status, data;
  if (browserMode) {
    if (!await browserConnected) status = 503;
    else {
      const id = ++nextRequest;
      const response = await new Promise(resolve => {
        const timer = setTimeout(() => {
          pendingRequests.delete(id); resolve({status:503});
        }, 50000);
        pendingRequests.set(id, {resolve,timer});
        try { browserPort.postMessage({request:id, path, method:options.method || 'GET',
          body:options.body ? JSON.parse(options.body) : undefined}); }
        catch (_) { pendingRequests.delete(id); clearTimeout(timer); resolve({status:503}); }
      });
      status = response.status; data = response.body;
    }
  } else {
    const response = await fetch(path, {credentials:'same-origin', cache:'no-store', ...options});
    status = response.status;
    try { data = await response.json(); } catch (_) {}
  }
  data ||= {};
  if (status < 200 || status >= 300) { const error = new Error(t(data.error || (status === 429 ? 'Please wait and try again.' : 'Connection failed.'))); error.status = status; throw error; }
  return data;
}
function notify(message) {
  if (!browserMode) { alert(message); return; }
  clearTimeout(feedbackTimer);
  const feedback = $('chat-feedback');
  feedback.textContent = message; feedback.hidden = false;
  feedbackTimer = setTimeout(() => { feedback.hidden = true; }, 6000);
}
function confirmAction(message) {
  if (!browserMode) return Promise.resolve(confirm(message));
  const dialog = $('confirm-dialog');
  if (dialog.open) return Promise.resolve(false);
  $('confirm-text').textContent = message;
  dialog.returnValue = '';
  dialog.showModal();
  return new Promise(resolve => dialog.addEventListener('close', () => resolve(dialog.returnValue === 'confirm'), {once:true}));
}
function pairView(message = '') {
  clearTimeout(timer); closeDetail();
  drafts.clear(); sending.clear(); histories.clear(); composerSource = ''; replySeq = 0;
  $('message').value = ''; $('reply').hidden = true;
  sources = []; cursor = revision = 0; $('messages').replaceChildren();
  for (const id of ['preview-dialog', 'edit-dialog', 'mod-dialog']) if ($(id).open) $(id).close();
  $('chat').hidden = true; $('pairing').hidden = false; $('pair-error').textContent = message;
}
async function pair(code) {
  $('pair-error').textContent = '';
  try {
    await request('/api/pair', {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({code})});
    cursor = 0; revision = 0; stripeBySeq.clear(); nextStripe = false; $('messages').replaceChildren(); $('pairing').hidden = true; $('chat').hidden = false; poll();
  } catch (error) { pairView(error.message); }
}
$('pair-form').addEventListener('submit', event => { event.preventDefault(); pair($('code').value); });
function node(tag, text, cls) { const el = document.createElement(tag); if (text !== undefined) el.textContent = text; if (cls) el.className = cls; return el; }
function content(parent, message, offset) {
  let position = offset;
  const pieces = [...(message.emotes || []).map(span => ({...span, kind:'emote'})),
                  ...(message.links || []).map(span => ({...span, kind:'link'})),
                  ...(message.mentions || []).map((span, index) => ({...span, kind:'mention', index}))]
                 .sort((a,b) => a.start - b.start || ({emote:0, link:1, mention:2}[a.kind] - {emote:0, link:1, mention:2}[b.kind]));
  for (const span of pieces) {
    if (span.start < position || span.end <= span.start || span.end > message.text.length) continue;
    parent.append(document.createTextNode(message.text.slice(position, span.start)));
    if (span.kind === 'emote') {
      const img = node('img', undefined, 'emote previewable'); img.src = span.url; img.alt = span.name;
      if (!browserMode) img.title = span.name;
      img.loading = 'lazy'; img.tabIndex = 0; img.dataset.preview = 'emote'; parent.append(img);
    } else if (span.kind === 'link') {
      let destination;
      try { destination = new URL(span.url); } catch (_) {}
      if (destination && ['http:', 'https:'].includes(destination.protocol)) {
        const link = node('a', message.text.slice(span.start, span.end)); link.href = destination.href;
        link.target = '_blank'; link.rel = 'noopener noreferrer'; parent.append(link);
      } else parent.append(document.createTextNode(message.text.slice(span.start, span.end)));
    } else if (message.seq) {
      const mention = node('button', message.text.slice(span.start, span.end), 'mention-link'); mention.type = 'button';
      mention.addEventListener('click', () => showDetail('user-history', message, span.index)); parent.append(mention);
    } else parent.append(document.createTextNode(message.text.slice(span.start, span.end)));
    position = span.end;
  }
  parent.append(document.createTextNode(message.text.slice(position)));
}
function selectChannel(key) {
  const channel = $('channel'), input = $('message');
  if (key && ![...channel.options].some(o => o.value === key)) {
    notify(t('Channel unavailable.'));
    return false;
  }
  channel.value = key;
  if (key !== composerSource) {
    if (composerSource && (input.value || replySeq)) {
      drafts.set(composerSource, {value:input.value, start:input.selectionStart, end:input.selectionEnd,
        seq:replySeq, label:$('reply-text').textContent});
      if (drafts.size > 16) drafts.delete(drafts.keys().next().value);
    }
    composerSource = key;
    const draft = drafts.get(key);
    drafts.delete(key);
    input.value = draft?.value || '';
    if (draft) input.setSelectionRange(draft.start, draft.end);
    replySeq = draft?.seq || 0;
    $('reply').hidden = !replySeq;
    $('reply-text').textContent = draft?.label || '';
    input.disabled = $('send').disabled = sending.has(key);
    closeEmotePicker();
    input.dispatchEvent(new Event('channel-restored'));
  }
  updateEditButton();
  if (browserMode) { updateAccountAvatar(); updateCharacterCount(); }
  return !input.disabled;
}
function updateEditButton() {
  const source = sources.find(s => s.key === $('channel').value);
  $('edit-channel').hidden = !source || !source.editable;
}
function openMessageMenu(event, actions) {
  if (!actions.length || (!window.getSelection()?.isCollapsed)) return;
  event.preventDefault();
  closeChatMenu();
  const menu = $('message-menu');
  menu.replaceChildren();
  for (const [name, run] of actions) {
    const button = node('button', t(name));
    button.type = 'button';
    button.addEventListener('click', () => { menu.hidden = true; run(); });
    menu.append(button);
  }
  menu.hidden = false;
  menu.style.left = Math.max(0, Math.min(event.clientX, innerWidth - menu.offsetWidth)) + 'px';
  menu.style.top = Math.max(0, Math.min(event.clientY, innerHeight - menu.offsetHeight)) + 'px';
}
function channelIcon(source) {
  const icon = source.avatar ? node('img', undefined, 'channel-icon') : node('span', source.name.charAt(0).toUpperCase(), 'channel-fallback');
  if (source.avatar) {
    icon.src = source.avatar; icon.alt = source.name; icon.loading = 'lazy';
    icon.addEventListener('error', () => {
      const fallback = channelIcon({...source, avatar:''}); icon.replaceWith(fallback);
    }, {once:true});
  }
  icon.setAttribute('aria-label', source.name);
  icon.dataset.channelIcon = source.key;
  icon.title = browserMode ? '' : source.name;
  if (browserMode) {
    icon.dataset.previewChannel = source.platform;
    icon.tabIndex = 0;
    if (!source.avatar) icon.setAttribute('role', 'img');
  }
  return icon;
}
function messageRow(m, inThread = false, stripe = false) {
  const source = sources.find(s => s.key === m.source);
  const isAlert = !m.system && ['alert','member','super'].includes(m.special);
  const row = node('div', undefined, 'row' + (stripe ? ' stripe' : '') + (isAlert ? ' alert' : '') + (source ? ' ' + source.platform : '') + (m.deleted ? ' deleted' : ''));
  row.dataset.seq = String(m.seq || 0);
  if (browserMode && !inThread) {
    const searchable = [m.name, m.login && '@' + m.login.replace(/^@/, ''), m.deletionLabel];
    if (!m.deleted) searchable.push(m.text, m.alert, m.reply?.name, m.reply?.text);
    const clean = value => (value || '').toLowerCase().replace(/^@/, '');
    searchText.set(row, {
      fields:searchable.filter(Boolean).map(value => value.toLowerCase()),
      login:clean(m.login), name:clean(m.name), platform:source?.platform, alert:isAlert,
      link:!m.deleted && (!!m.links?.length || /\bhttps?:\/\/\S+/i.test(m.text))
    });
  }
  if (/^#[0-9a-f]{6}$/i.test(m.highlight || ''))
    row.style.backgroundColor = browserMode ? m.highlight : `color-mix(in srgb, ${m.highlight} 24%, #080808)`;
  const shownTime = browserMode ? browserMessageTime(m) : m.time;
  const timestamp = shownTime ? node('span', shownTime + ' ', 'time') : null;
  if (timestamp && browserMode) {
    timestamp.dataset.rawTime = m.time || '';
    if (m.stamp) timestamp.dataset.stamp = m.stamp;
    if (browserReplay || m.replay) timestamp.dataset.replay = 'true';
  }
  if (m.system) { if (timestamp) row.append(timestamp); row.append(node('span', m.text, 'system')); return row; }
  const menu = m.seq ? [['Message history', () => showDetail('user-history', m)]] : [];
  let replyAction;
  if (!inThread && m.seq && (m.reply?.name || m.reply?.login || m.reply?.text)) {
    const preview = node('button', '↪ ' + t('Replying to ') + '@' + (m.reply.name || m.reply.login || '?') + ': ' + (m.reply.text || ''), 'reply-preview');
    preview.type = 'button'; preview.addEventListener('click', () => showDetail('thread', m)); row.append(preview);
    menu.push(['Reply thread', () => showDetail('thread', m)]);
  }
  if (isAlert) {
    const event = node('div', undefined, 'event'); const eventName = node('div', undefined, 'event-name');
    const crown = node('img', undefined, 'event-icon');
    const kind = ['prime', 'subscription', 'reward', 'money', 'gift', 'bits'].includes(m.alertKind) ? m.alertKind : 'other';
    if (browserMode) {
      const src = alertIcons[kind];
      if (typeof src === 'string' && src.startsWith('data:image/png;base64,')) crown.src = src;
      else crown.hidden = true;
    } else crown.src = '/alert-icon/' + kind + '.png';
    crown.alt = '';
    const alertName = node(m.seq ? 'button' : 'span', m.name, m.seq ? 'user-link' : '');
    if (m.seq) { alertName.type = 'button'; alertName.addEventListener('click', () => showDetail('user-history', m)); }
    eventName.append(crown, alertName); event.append(eventName);
    event.append(node('div', m.alert || m.text, 'event-desc')); row.append(event);
  }
  const offset = isAlert && m.alert ? Math.max(0, Math.min(m.alertBodyStart || 0, m.text.length)) : (isAlert ? m.text.length : 0);
  if (offset < m.text.length) {
    const body = node('div', undefined, 'body');
    if (timestamp) body.append(timestamp);
    if (sources.length > 1 && source) body.append(channelIcon(source));
    for (const badge of m.badges || []) {
      const role = source?.platform === 'kick' && ['staff','verified'].includes(badge.role) ? 'kick-' + badge.role : badge.role;
      const fallback = browserMode && Object.hasOwn(roleIcons, role) ? roleIcons[role] : '';
      const url = (source?.platform === 'youtube' && role === 'verified' ? fallback : '') || badge.url || fallback;
      if (!url) continue;
      const img = node('img', undefined, 'badge previewable');
      img.src = url; img.alt = badge.name || t('Badge'); img.loading = 'lazy';
      if (!browserMode) img.title = img.alt;
      img.tabIndex = 0; img.dataset.preview = 'badge'; body.append(img);
    }
    const name = node(m.seq ? 'button' : 'span', m.name + ': ', m.seq ? 'name user-link' : 'name');
    name.style.color = m.color || '#efeff1';
    if (browserMode) {
      row.dataset.profileKey = profileKey(source, m);
      row.classList.toggle('profile-highlight', highlightedProfiles.has(row.dataset.profileKey));
    }
    if (m.seq) { name.type = 'button'; name.addEventListener('click', () => showDetail('user-history', m)); }
    body.append(name); content(body, m, offset);
    if (m.deletionLabel) body.append(node('span', ' · ' + m.deletionLabel, 'deletion-reason'));
    if (m.seq && source && !source.readOnly && !m.deleted && (browserMode || source.platform !== 'youtube')) {
      replyAction = () => {
        closeDetail();
        if (!selectChannel(m.source)) return;
        const field = $('message');
        if (source.platform === 'youtube') {
          const mention = '@' + (m.login || m.name).replace(/^@/, '') + ' ';
          if (!field.value.startsWith(mention)) field.value = mention + field.value;
          field.dispatchEvent(new Event('input'));
          replySeq = 0;
          $('reply').hidden = true;
          updateCharacterCount();
        } else {
          replySeq = m.seq;
          $('reply-text').textContent = t('Replying to ') + m.name + ': ' + m.text.slice(offset, offset + 120);
          $('reply').hidden = false;
        }
        field.focus();
      };
      if (browserMode) menu.push(['Reply', replyAction]);
      else {
        const button = node('button', '↩', 'action'); button.type = 'button'; button.title = t('Reply');
        button.addEventListener('click', replyAction); body.append(button);
      }
    }
    row.append(body);
  } else if (m.deletionLabel) row.append(node('span', ' · ' + m.deletionLabel, 'deletion-reason'));
  if (m.seq && source && source.canDelete && !m.deleted) {
    const moderate = () => {
      $('mod-target').textContent = m.name; $('mod-dialog').dataset.source = m.source;
      $('mod-dialog').dataset.seq = String(m.seq);
      $('mod-dialog').querySelectorAll('[data-mod="timeout"],[data-mod="ban"]').forEach(button => { button.hidden = !source.canBan; });
      $('mod-dialog').querySelector('[data-mod="delete"]').hidden = !source.canDelete;
      $('mod-dialog').querySelector('[data-mod="unban"]').hidden = !source.canBan || source.platform === 'youtube';
      $('mod-dialog').showModal();
    };
    if (browserMode) menu.push(['Moderate', moderate]);
    else {
      const button = node('button', t('Moderate'), 'action'); button.type = 'button';
      button.addEventListener('click', moderate); row.append(button);
    }
  }
  if (browserMode && menu.length) {
    row.addEventListener('click', event => {
      if (!inThread && !event.target.closest('a, button, .previewable') && window.getSelection()?.isCollapsed)
        showDetail('user-history', m);
    });
    row.addEventListener('contextmenu', event => {
      if (replyAction && !event.ctrlKey && window.getSelection()?.isCollapsed) {
        event.preventDefault();
        $('message-menu').hidden = true;
        replyAction();
      } else openMessageMenu(event, menu);
    });
  }
  return row;
}
function updateSources(next) {
  const select = $('channel'), old = select.value;
  const chooser = list => JSON.stringify(list.map(s => [s.key,s.platform,s.name,s.readOnly]));
  const changed = chooser(next) !== chooser(sources);
  sources = next;
  if (!changed) return updateEditButton();
  select.replaceChildren();
  const writable = sources.filter(source => !source.readOnly);
  for (const source of writable) {
    const platform = ({twitch:'TW',youtube:'YT',kick:'K'})[source.platform] || '';
    const option = node('option', browserMode ? platform + ' · ' + source.name : source.name);
    option.value = source.key; select.append(option);
  }
  select.hidden = writable.length <= 1; $('send-form').hidden = writable.length === 0;
  selectChannel(writable.some(source => source.key === old) ? old : select.value);
}
// Only consume recognized prefixes. Everything after them is a single literal phrase.
function parseSearch(value) {
  const tokens = {};
  let rest = value.trim();
  while (rest) {
    const token = rest.match(/^(from:@?[^@\s][^\s]*|on:(?:twitch|youtube|kick)|has:link|is:alert)(?:\s+|$)/i);
    if (!token) break;
    const prefix = token[1].split(':', 1)[0].toLowerCase();
    tokens[prefix] = token[1];
    rest = rest.slice(token[0].length);
  }
  return {tokens, rest, phrase:rest.toLowerCase(), user:tokens.from?.slice(5).replace(/^@/, '').toLowerCase(),
    platform:tokens.on?.slice(3).toLowerCase()};
}
function matchesSearch(row) {
  const data = searchText.get(row);
  return data && (!search.user || data.login === search.user || data.name === search.user) &&
    (!search.platform || data.platform === search.platform) &&
    (!search.tokens.has || data.link) && (!search.tokens.is || data.alert) &&
    (!search.phrase || data.fields.some(field => field.includes(search.phrase)));
}
function showMatch(index, center) {
  findRows[findIndex]?.classList.remove('find-current');
  findIndex = findRows.length ? (index + findRows.length) % findRows.length : -1;
  const row = findRows[findIndex];
  row?.classList.add('find-current');
  $('find-count').textContent = findQuery ? (findIndex + 1) + '/' + findRows.length : '';
  $('find-previous').disabled = $('find-next').disabled = !row;
  if (center && row) {
    const box = $('messages');
    box.scrollTop += row.getBoundingClientRect().top - box.getBoundingClientRect().top -
      Math.max(0, (box.clientHeight - row.offsetHeight) / 2);
    followOnLeave = false;
  }
}
function refreshMatches(typing) {
  const selected = findRows[findIndex]?.dataset.seq;
  const previous = findIndex;
  findRows[findIndex]?.classList.remove('find-current');
  findRows = [];
  for (const row of $('messages').children) {
    const hit = !!findQuery && !!matchesSearch(row);
    row.classList.toggle('find-hit', hit);
    if (hit) findRows.push(row);
  }
  const retained = typing ? -1 : findRows.findIndex(row => row.dataset.seq === selected);
  const index = retained >= 0 ? retained : typing ? 0 : Math.min(Math.max(previous, 0), findRows.length - 1);
  showMatch(index, typing || !selected);
}
function setupMessageSearch() {
  const bar = $('chat-find'), field = $('find-text');
  const filters = $('find-filter'), options = $('find-options');
  function showOptions(visible) {
    options.hidden = !visible;
    filters.setAttribute('aria-expanded', String(visible));
  }
  filters.addEventListener('click', () => showOptions(options.hidden));
  for (const button of options.children) button.addEventListener('click', () => {
    const token = button.dataset.filter, key = token.split(':', 1)[0];
    const parts = {...search.tokens};
    const add = key === 'from' ? !parts.from : parts[key]?.toLowerCase() !== token;
    delete parts[key];
    const prefix = add ? token + ' ' : '';
    const next = prefix + [...Object.values(parts), search.rest].join(' ');
    if (next.length > field.maxLength) return;
    field.value = next;
    field.dispatchEvent(new Event('input'));
    field.focus();
    if (add && key === 'from') field.setSelectionRange(token.length, token.length);
  });
  function open() {
    closeChatMenu();
    bar.hidden = false;
    field.focus(); field.select();
  }
  function close() {
    const returnToLatest = nearLatest();
    bar.hidden = true;
    showOptions(false);
    field.value = '';
    field.dispatchEvent(new Event('input'));
    if (returnToLatest) $('messages').scrollTop = $('messages').scrollHeight;
    if (!$('send-form').hidden) $('message').focus();
    else $('chat-menu-button').focus();
  }
  $('find-messages').addEventListener('click', open);
  $('find-previous').addEventListener('click', () => showMatch(findIndex - 1, true));
  $('find-next').addEventListener('click', () => showMatch(findIndex + 1, true));
  $('find-close').addEventListener('click', close);
  field.addEventListener('input', () => {
    findQuery = field.value.trim();
    search = parseSearch(findQuery);
    for (const button of options.children) {
      const token = button.dataset.filter;
      const active = search.tokens[token.split(':', 1)[0]];
      button.setAttribute('aria-pressed', String(token === 'from:' ? !!active : active?.toLowerCase() === token));
    }
    refreshMatches(true);
  });
  document.addEventListener('keydown', event => {
    if (event.isComposing || document.querySelector('dialog[open]')) return;
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'f' && !event.altKey) {
      event.preventDefault(); open();
    } else if (!bar.hidden && (event.key === 'F3' || (event.key === 'Enter' && event.target === field))) {
      event.preventDefault(); showMatch(findIndex + (event.shiftKey ? -1 : 1), true);
    } else if (!bar.hidden && event.key === 'Escape' && (bar.contains(event.target) || options.contains(event.target))) {
      event.preventDefault(); close();
    }
  });
}
function renderMessages(messages, reset, follow) {
  const box = $('messages');
  const searching = !!findQuery && findIndex >= 0;
  let anchor, offset;
  if (reset && (!follow || searching) && box.childElementCount) {
    const top = box.getBoundingClientRect().top;
    const row = [...box.children].find(item => item.getBoundingClientRect().bottom > top);
    if (row) { anchor = row.dataset.seq; offset = row.getBoundingClientRect().top - top; }
  }
  if (reset) box.replaceChildren();
  if (messages.length) {
    const rows = document.createDocumentFragment();
    for (const message of messages) {
      if (!stripeBySeq.has(message.seq)) {
        stripeBySeq.set(message.seq, nextStripe);
        nextStripe = !nextStripe;
      }
      rows.append(messageRow(message, false, stripeBySeq.get(message.seq)));
    }
    box.append(rows);
  }
  while (box.childElementCount > 250) {
    stripeBySeq.delete(Number(box.firstElementChild.dataset.seq));
    box.firstElementChild.remove();
  }
  if (reset) {
    const active = new Set([...box.children].map(row => Number(row.dataset.seq)));
    for (const seq of stripeBySeq.keys()) if (!active.has(seq)) stripeBySeq.delete(seq);
  }
  const retained = anchor && [...box.children].find(row => row.dataset.seq === anchor);
  if (retained) box.scrollTop += retained.getBoundingClientRect().top - box.getBoundingClientRect().top - offset;
  else if ((follow || reset) && !searching) box.scrollTop = box.scrollHeight;
  if (findQuery && (reset || messages.length)) refreshMatches(false);
}

function resumeBrowserLog() {
  if (!hoverPaused) return;
  hoverPaused = false; $('paused').hidden = true;
  renderMessages(heldMessages, heldReset, followOnLeave);
  heldMessages = []; heldReset = false;
  $('latest').hidden = nearLatest();
}

async function poll() {
  if (polling || $('chat').hidden) return;
  polling = true;
  let failed = false;
  try {
    const data = await request('/api/state?after=' + cursor + '&revision=' + revision + '&wait=1');
    updateSources(data.sources || []);
    if (browserMode) updateBrowserChat(data);
    const messages = data.messages || [];
    if (hoverPaused) {
      if (data.reset) { heldReset = true; heldMessages = []; }
      if (messages.length) heldMessages = heldMessages.concat(messages).slice(-250);
    } else renderMessages(messages, data.reset, nearLatest());
    cursor = data.after || 0; revision = data.revision || 0;
    const modes = sources.map(s => s.modes && (mixedChat ? s.name + ': ' + t(s.modes) : t(s.modes))).filter(Boolean);
    const label = browserMode ? modes.join('\n') || (!data.ready && !data.live ? t('Waiting for the website chat…') : '') :
      sources.map(s => s.name + ': ' + (s.modes || '')).join(' · ') || t('No open channels');
    showChatStatus(label, browserMode && modes.length > 0);
    if (detail && (data.reset || (data.messages || []).some(m => m.source === detail.source))) {
      if (!detailTimer) detailTimer = setTimeout(() => { detailTimer = null; refreshDetail(); }, 150);
    }
    if (browserMode) {
      $('latest').hidden = nearLatest();
      const ready = !!(data.ready ?? data.live);
      if (ready && !hasRendered) browserPort.postMessage({type:'state-rendered'});
      hasRendered = ready;
    }
  } catch (error) {
    if (error.status === 401) { pairView(error.message); polling = false; return; }
    failed = true;
    showChatStatus(t('Disconnected. Retrying…'));
  }
  polling = false; timer = setTimeout(poll, failed ? 2000 : browserMode ? (document.hidden ? 2000 : 750) : cursor ? 0 : 500);
}
function nearLatest() {
  const box = $('messages');
  return box.scrollHeight - box.scrollTop - box.clientHeight < 80;
}
function closeDetail() {
  detail = null; ++detailRequest; clearTimeout(detailTimer); detailTimer = null;
  if ($('detail-dialog').open) $('detail-dialog').close();
}
function profileKey(source, user) {
  const platform = source?.platform || user.platform;
  const login = (user.login || user.name || '').replace(/^@/, '').toLowerCase().trim().slice(0, 100);
  return platform && login ? platform + ':' + login : '';
}

function updateProfileHighlights(values) {
  highlightedProfiles = new Set(Array.isArray(values) ? values.filter(value => typeof value === 'string').slice(-150) : []);
  for (const row of document.querySelectorAll('.row[data-profile-key]'))
    row.classList.toggle('profile-highlight', highlightedProfiles.has(row.dataset.profileKey));
  if (detail?.user) drawUserProfile(detail.user);
}

let profileSignature = '';
function drawUserProfile(user) {
  if (!browserMode) return;
  const profile = $('user-profile');
  profile.hidden = !user;
  const source = sources.find(item => item.key === detail?.source);
  const key = user ? profileKey(source, user) : '';
  const highlighted = highlightedProfiles.has(key);
  const signature = JSON.stringify([user, source?.key, source?.readOnly, appearance.date_format, detail?.profileLoading, highlighted]);
  if (profileSignature === signature) return;
  profileSignature = signature;
  profile.replaceChildren();
  if (!user) return;
  const heading = node('div', undefined, 'user-profile-heading');
  const picture = node('div', (user.name || user.login || '?').charAt(0).toUpperCase(), 'profile-picture');
  if (user.avatar?.startsWith('https://')) {
    const avatar = node('img'); avatar.src = user.avatar; avatar.alt = ''; avatar.referrerPolicy = 'no-referrer';
    picture.append(avatar);
    avatar.addEventListener('error', () => avatar.remove(), {once:true});
  }
  const info = node('div', undefined, 'profile-info'), name = node('strong', user.name || user.login || '');
  info.append(name);
  if (user.login) info.append(node('span', '@' + user.login.replace(/^@/, ''), 'muted'));
  const facts = node('dl', undefined, 'profile-facts');
  const fact = (label, value) => { if (value) facts.append(node('dt', t(label)), node('dd', value)); };
  const count = value => value !== null && value !== undefined && value !== '' && Number.isFinite(Number(value)) ?
    Number(value).toLocaleString(language) : '';
  fact('Created', browserDate(user.created) || user.joinedText);
  fact('Followers', count(user.followers));
  fact('Subscribers', count(user.subscribers) || user.subscriberText);
  fact(source?.platform === 'youtube' ? 'Subscribed since' : 'Following since', browserDate(user.since));
  fact('ID', user.uid);
  if (facts.childElementCount) info.append(facts);
  else info.append(node('span', t(detail?.profileLoading ? 'Loading public profile…' : 'Public details unavailable'), 'muted'));
  heading.append(picture, info);
  profile.append(heading);
  if (user.bio) profile.append(node('p', user.bio, 'profile-bio'));
  if (user.badges?.length) {
    const badges = node('div', undefined, 'profile-badges');
    for (const badge of user.badges) {
      const item = node('span');
      if (badge.url?.startsWith('https://')) {
        const img = node('img'); img.src = badge.url; img.alt = ''; img.referrerPolicy = 'no-referrer'; item.append(img);
      }
      item.append(document.createTextNode(badge.name || badge.role || ''));
      badges.append(item);
    }
    profile.append(badges);
  }
  const actions = node('div', undefined, 'user-actions profile-actions');
  if (user.profileUrl) {
    let url;
    try { url = new URL(user.profileUrl); } catch (_) {}
    if (url?.protocol === 'https:') {
      const link = node('a', t('Open profile')); link.href = url.href; link.target = '_blank'; link.rel = 'noopener noreferrer';
      actions.append(link);
    }
  }
  if (key) {
    const highlight = node('button', t(highlighted ? 'Remove highlight' : 'Highlight'));
    highlight.type = 'button';
    highlight.addEventListener('click', async () => {
      const next = new Set(highlightedProfiles);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      try { await extension.storage.local.set({browserHighlightedProfiles:[...next].slice(-150)}); }
      catch (_) { notify(t('Connection failed.')); }
    });
    actions.append(highlight);
  }
  if (source && !source.readOnly && (user.login || user.name)) {
    const mention = node('button', t('Mention')); mention.type = 'button';
    mention.addEventListener('click', () => {
      closeDetail(); if (!selectChannel(source.key)) return;
      const input = $('message');
      input.setRangeText('@' + (user.login || user.name).replace(/^@/, '') + ' ', input.selectionStart, input.selectionEnd, 'end');
      input.focus(); input.dispatchEvent(new Event('input'));
    });
    actions.append(mention);
  }
  if (actions.childElementCount) profile.append(actions);
}
function detailQuery(current) {
  return '?source=' + encodeURIComponent(current.source) + '&seq=' + current.seq +
    (current.mention === undefined ? '' : '&mention=' + current.mention);
}
async function loadProfile(current) {
  try {
    const data = await request('/api/profile' + detailQuery(current));
    if (detail === current && data.user) current.user = {...current.user, ...data.user};
  } catch (_) { /* The message still holds the visible user details. */ }
  if (detail === current) {
    current.profileLoading = false;
    current.profileLoaded = true;
    drawUserProfile(current.user);
  }
}
async function refreshDetail() {
  if (!detail) return;
  const current = detail, requestId = ++detailRequest;
  try {
    const data = await request('/api/' + current.kind + detailQuery(current));
    if (detail !== current || requestId !== detailRequest) return;
    const channel = data.channel || sources.find(source => source.key === current.source)?.name;
    const title = current.kind === 'thread' ? t('Reply thread') + ' · ' + data.name :
      browserMode ? data.name : t('Message history') + ' · ' + data.name;
    $('detail-title').textContent = title + (channel ? ' · ' + channel : '');
    if (current.kind === 'user-history') {
      if (!current.profileLoaded && data.user) current.user = {...current.user, ...data.user};
      drawUserProfile(current.user);
    }
    current.name = data.name;
    $('user-actions').hidden = current.kind !== 'user-history' || !data.canModerateUser;
    $('user-actions').querySelector('[data-user-mod="unban"]').hidden = !data.canUnban;
    const rows = data.messages || [], historySignature = rows.map(row => JSON.stringify([row.seq, row.deleted, row.text])).join('\n');
    if (browserMode && historySignature === current.historySignature) return;
    current.historySignature = historySignature;
    const box = $('detail-messages'); box.replaceChildren();
    rows.forEach((message, index) => box.append(messageRow(message, current.kind === 'thread', index % 2 === 1)));
    if (!box.childElementCount) box.append(node('p', t('No retained messages.'), 'detail-note'));
  } catch (error) {
    if (detail === current && requestId === detailRequest) $('detail-messages').textContent = error.message;
  }
}
function showDetail(kind, message, mention) {
  if (!message.seq) return;
  const user = kind === 'user-history' && mention === undefined ? message : null;
  detail = {kind, source:message.source, seq:message.seq, mention, user, profileLoading:browserMode && kind === 'user-history'};
  $('detail-title').textContent = t(kind === 'thread' ? 'Reply thread' : browserMode ? 'User profile' : 'Message history');
  drawUserProfile(user);
  $('detail-messages').replaceChildren();
  $('user-actions').hidden = true;
  if (!$('detail-dialog').open) $('detail-dialog').showModal();
  refreshDetail();
  if (detail.profileLoading) loadProfile(detail);
}
$('detail-close').addEventListener('click', closeDetail);
$('detail-dialog').addEventListener('close', () => { detail = null; ++detailRequest; clearTimeout(detailTimer); detailTimer = null; });
function showPreview(img) {
  const dialog = $('preview-dialog');
  $('preview-name').textContent = img.alt || img.title || '';
  $('preview-image').src = img.src; $('preview-image').alt = img.alt || '';
  $('preview-copy').hidden = img.dataset.preview !== 'emote';
  $('preview-status').textContent = '';
  if (!dialog.open) dialog.showModal();
}
function setupAssetHover() {
  const tip = node('div', undefined, 'asset-tooltip');
  const image = node('img'), initial = node('span', '', 'asset-tooltip-initial');
  const title = node('div'), detail = node('div');
  tip.setAttribute('role', 'tooltip');
  tip.hidden = true;
  tip.append(image, initial, title, detail);
  let active;
  const hide = dismissAssetTooltip = () => { active = null; tip.hidden = true; };
  function show(event) {
    const target = event.target.closest?.('img[data-preview], [data-preview-channel]');
    if (!target) { hide(); return; }
    if (target === active) return;
    active = target;
    const channel = target.hasAttribute('data-preview-channel');
    const src = target.currentSrc || target.getAttribute('src') || '';
    const url = new URL(src, location.href);
    const host = url.hostname;
    const platform = target.closest('.row')?.classList;
    const provider = channel ? platformName(target.dataset.previewChannel) :
      /(^|\.)7tv\.(app|io)$/.test(host) ? '7TV' : host.endsWith('.betterttv.net') ? 'BTTV' :
      host.endsWith('.frankerfacez.com') ? 'FFZ' : host.endsWith('.jtvnw.net') || platform?.contains('twitch') ? 'Twitch' :
      /(^|\.)(ggpht\.com|youtube\.com|googleusercontent\.com)$/.test(host) || platform?.contains('youtube') ? 'YouTube' :
      host.endsWith('.kick.com') || platform?.contains('kick') ? 'Kick' : '';
    tip.classList.toggle('channel-tooltip', channel);
    title.textContent = channel ? target.getAttribute('aria-label') : target.alt;
    detail.textContent = [provider, t(channel ? 'Channel' : target.dataset.preview === 'badge' ? 'Badge' : 'Emote')].filter(Boolean).join(' · ');
    image.hidden = !src;
    if (src) image.src = src;
    image.alt = '';
    initial.hidden = !!src;
    initial.textContent = src ? '' : target.textContent;
    (target.closest('dialog') || document.body).append(tip);
    tip.hidden = false;
    const rect = target.getBoundingClientRect(), height = tip.offsetHeight;
    tip.style.left = Math.max(2, Math.min(rect.left, innerWidth - tip.offsetWidth - 2)) + 'px';
    tip.style.top = Math.max(2, rect.bottom + height + 6 < innerHeight ? rect.bottom + 6 : rect.top - height - 6) + 'px';
  }
  document.addEventListener('pointerover', event => { if (event.pointerType === 'mouse') show(event); });
  document.addEventListener('pointerout', event => { if (event.target === active) hide(); });
  document.addEventListener('focusin', show);
  document.addEventListener('focusout', event => { if (event.target === active) hide(); });
  for (const event of ['scroll', 'pointerdown', 'close']) document.addEventListener(event, hide, true);
  document.documentElement.addEventListener('pointerleave', hide);
  window.addEventListener('blur', hide);
  window.addEventListener('resize', hide);
}
document.addEventListener('click', event => {
  const img = event.target.closest?.('img[data-preview]');
  if (img) showPreview(img);
});
document.addEventListener('keydown', event => {
  if ((event.key === 'Enter' || event.key === ' ') && event.target.matches?.('img[data-preview]')) {
    event.preventDefault(); showPreview(event.target);
  }
});
$('preview-close').addEventListener('click', () => $('preview-dialog').close());
$('preview-copy').addEventListener('click', async () => {
  const value = $('preview-name').textContent;
  let copied = false;
  if (navigator.clipboard && window.isSecureContext) {
    try { await navigator.clipboard.writeText(value); copied = true; } catch (_) {}
  }
  if (!copied) {
    const field = document.createElement('textarea'); field.value = value; field.readOnly = true;
    field.style.position = 'fixed'; field.style.left = '0'; field.style.top = '0'; field.style.opacity = '0'; $('preview-dialog').append(field);
    field.focus(); field.select(); field.setSelectionRange(0, value.length);
    try { copied = document.execCommand('copy'); } catch (_) {}
    field.remove();
  }
  $('preview-status').textContent = t(copied ? 'Copied!' : 'Select the name to copy it.');
});
document.querySelectorAll('[data-user-mod]').forEach(button => button.addEventListener('click', async () => {
  if (!detail || !detail.name) return;
  const current = detail, action = button.dataset.userMod, duration = Number(button.dataset.duration || 0);
  if (!await confirmAction(t('Confirm action for ') + current.name + ': ' + button.textContent + '?')) return;
  const buttons = [...$('user-actions').querySelectorAll('button')]; buttons.forEach(b => { b.disabled = true; });
  const body = {source:current.source, seq:current.seq, action, duration};
  if (current.mention !== undefined) body.mention = current.mention;
  try { await request('/api/moderate', {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(body)}); }
  catch (error) { notify(error.message); }
  finally { buttons.forEach(b => { b.disabled = false; }); }
}));
let editingSource = null;
$('edit-channel').addEventListener('click', () => {
  const source = sources.find(s => s.key === $('channel').value);
  if (!source || !source.editable) return;
  editingSource = source.key; ++categoryRequest; clearTimeout(categoryTimer);
  $('edit-heading').textContent = t('Edit channel') + ' · ' + source.name;
  $('edit-title').value = source.title || ''; $('edit-title').maxLength = source.platform === 'youtube' ? 100 : source.platform === 'twitch' ? 140 : 200;
  $('edit-category-fields').hidden = source.platform === 'youtube';
  $('category-search').value = ''; $('category-search').placeholder = source.category || t('Search category');
  $('category-results').replaceChildren(node('option', t('Keep current category'))); $('category-results').firstElementChild.value = '';
  $('edit-error').textContent = ''; $('edit-save').disabled = false;
  $('edit-dialog').showModal();
});
$('edit-close').addEventListener('click', () => $('edit-dialog').close());
$('edit-dialog').addEventListener('close', () => { editingSource = null; ++categoryRequest; clearTimeout(categoryTimer); });
$('category-search').addEventListener('input', () => {
  clearTimeout(categoryTimer); const term = $('category-search').value.trim(), source = editingSource, requestId = ++categoryRequest;
  $('category-results').replaceChildren(node('option', t('Keep current category'))); $('category-results').firstElementChild.value = '';
  if (term.length < 2 || !source) return;
  categoryTimer = setTimeout(async () => {
    try {
      const data = await request('/api/categories?source=' + encodeURIComponent(source) + '&q=' + encodeURIComponent(term));
      if (requestId !== categoryRequest || editingSource !== source) return;
      for (const item of data.categories || []) { const option = node('option', item.name); option.value = item.id; $('category-results').append(option); }
    } catch (error) { if (requestId === categoryRequest) $('edit-error').textContent = error.message; }
  }, 400);
});
$('edit-form').addEventListener('submit', async event => {
  event.preventDefault();
  const source = sources.find(s => s.key === editingSource);
  if (!source || !source.editable) { $('edit-error').textContent = t('Channel editing is unavailable.'); return; }
  const term = $('category-search').value.trim(), categoryId = $('category-results').value;
  if (source.platform !== 'youtube' && term && !categoryId && term.toLowerCase() !== (source.category || '').toLowerCase()) {
    $('edit-error').textContent = t('Choose a category'); return;
  }
  $('edit-save').disabled = true; $('edit-error').textContent = '';
  try {
    await request('/api/channel', {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({source:source.key,title:$('edit-title').value,categoryId})});
    $('edit-dialog').close();
  } catch (error) { $('edit-error').textContent = error.message; }
  finally { $('edit-save').disabled = false; }
});
$('cancel-reply').addEventListener('click', () => { replySeq = 0; $('reply').hidden = true; });
$('channel').addEventListener('change', () => selectChannel($('channel').value));
$('send-form').addEventListener('submit', async event => {
  event.preventDefault();
  const input = $('message'), value = input.value, text = value.trim(), source = composerSource, seq = replySeq;
  if (!text || !source || $('channel').value !== source || input.disabled || (browserMode && !event.isTrusted)) return;
  const token = {};
  sending.set(source, token);
  input.disabled = true; $('send').disabled = true;
  try {
    await request('/api/send', {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({source,text,seq})});
    if (sending.get(source) !== token) return;
    if (browserMode) {
      // Keep only confirmed sends, in memory, with the same limits as desktop.
      const items = histories.get(source)?.items || [];
      items.push(text);
      if (items.length > 200) items.shift();
      histories.delete(source);
      histories.set(source, {items, index:-1});
      if (histories.size > 16) histories.delete(histories.keys().next().value);
    }
    if (composerSource === source) {
      if (input.value === value && replySeq === seq) {
        input.value = ''; replySeq = 0; $('reply').hidden = true;
      }
    } else {
      const draft = drafts.get(source);
      if (draft?.value === value && draft.seq === seq) drafts.delete(source);
    }
  }
  catch (error) { notify(error.message); }
  finally {
    if (sending.get(source) === token) {
      sending.delete(source);
      if (composerSource === source) {
        input.disabled = false; $('send').disabled = false;
        if (document.activeElement === document.body || document.activeElement === $('send')) input.focus();
        if (browserMode) updateCharacterCount();
      }
    }
  }
});
function drawPhoneEmotes() {
  const query = $('emote-search').value.toLowerCase(); $('emotes').replaceChildren();
  for (const item of catalog.filter(x => x.name.toLowerCase().includes(query)).slice(0, 200)) {
    const button = node('button', undefined); button.type = 'button'; button.title = item.name;
    const image = node('img'); image.src = item.url; image.alt = item.name; image.loading = 'lazy'; button.append(image, document.createTextNode(item.name));
    button.addEventListener('click', () => { const field = $('message'); field.value += (field.value && !field.value.endsWith(' ') ? ' ' : '') + item.name + ' '; field.focus(); field.dispatchEvent(new Event('input')); });
    $('emotes').append(button);
  }
}
const emoteControls = [...document.querySelectorAll('[data-emote-group]')];
const emojiChoices = ['😀','😂','❤️','👍','👀','🔥','🎉','😭','💀','🙏','😎','🤔'].map(name => ({name}));
const emotesPerPage = 200;
let emoteGroup = 'channel', emotePage = 0, emoteResult = {}, emoteRequest = 0, emoteTimer;
function closeEmotePicker() {
  if (browserMode) $('picker').close();
  else $('picker').hidden = true;
}
function drawBrowserEmotes() {
  const query = $('emote-search').value.trim().toLocaleLowerCase();
  const choices = (emoteResult.emotes || []).filter(item => item.name.toLocaleLowerCase().includes(query));
  emotePage = Math.min(emotePage, Math.max(0, Math.ceil(choices.length / emotesPerPage) - 1));
  const grid = $('emotes');
  grid.replaceChildren();
  for (const item of choices.slice(emotePage * emotesPerPage, (emotePage + 1) * emotesPerPage)) {
    const button = node('button', undefined, 'emote-choice');
    button.type = 'button'; button.title = item.name;
    if (item.url) {
      const image = node('img'); image.src = item.url; image.alt = ''; image.loading = 'lazy'; button.append(image);
    }
    button.append(node('span', item.name));
    button.addEventListener('click', () => {
      const field = $('message');
      if (field.disabled || field.readOnly) return;
      field.setRangeText(item.name + ' ', field.selectionStart, field.selectionEnd, 'end');
      field.dispatchEvent(new Event('input'));
    });
    grid.append(button);
  }
  grid.scrollTop = 0;
  $('emote-page').textContent = choices.length + t(' emotes · page ') + (emotePage + 1);
  const previous = $('emote-previous'), next = $('emote-next');
  previous.hidden = next.hidden = choices.length <= emotesPerPage;
  previous.disabled = emotePage === 0; next.disabled = (emotePage + 1) * emotesPerPage >= choices.length;
  const notice = $('emote-notice'), refresh = $('refresh-subs');
  notice.textContent = emoteResult.error ? t(emoteResult.error) : emoteGroup !== 'subs' ? '' :
    emoteResult.loading ? t('Loading subscriber emotes…') : emoteResult.account ?
    t('Subscriber emotes enabled for @') + emoteResult.account : emoteResult.emotes?.length ? '' :
    t('Connect Twitch and enable subscriber emotes in the desktop app.');
  notice.hidden = !notice.textContent;
  refresh.hidden = emoteGroup !== 'subs' || !emoteResult.account;
  refresh.disabled = emoteResult.loading === true;
}
async function loadBrowserEmotes(refresh = false) {
  clearTimeout(emoteTimer);
  const serial = ++emoteRequest, channel = $('channel').value;
  if (emoteGroup === 'emoji') {
    emoteResult = {emotes:emojiChoices}; drawBrowserEmotes(); return;
  }
  try {
    const query = new URLSearchParams({source:channel, group:emoteGroup});
    if (refresh) query.set('refresh', '1');
    const data = await request('/api/emotes?' + query);
    if (!$('picker').open || serial !== emoteRequest) return;
    emoteResult = {...data, emotes:(data.emotes || []).sort((a,b) => a.name.localeCompare(b.name, undefined, {sensitivity:'base'}))};
    drawBrowserEmotes();
    if (data.loading) emoteTimer = setTimeout(loadBrowserEmotes, 700);
  } catch (error) {
    if ($('picker').open && serial === emoteRequest) { emoteResult = {error:error.message}; drawBrowserEmotes(); }
  }
}
function selectEmoteGroup(group) {
  emoteGroup = group; emotePage = 0; emoteResult = {};
  for (const tab of emoteControls) {
    const selected = tab.dataset.emoteGroup === group;
    tab.setAttribute('aria-selected', String(selected));
    tab.tabIndex = selected ? 0 : -1;
  }
  drawBrowserEmotes(); loadBrowserEmotes();
}
$('show-emotes').addEventListener('click', async () => {
  if (browserMode) {
    const source = sources.find(item => item.key === $('channel').value);
    if (!source || $('picker').open) return;
    $('emote-heading').textContent = t('Emotes in ') + source.name;
    emoteControls[0].disabled = source.platform !== 'twitch';
    $('emote-search').value = '';
    $('picker').showModal(); $('emote-search').focus();
    selectEmoteGroup(source.subscriberEmotes ? 'subs' : 'channel');
    return;
  }
  $('picker').hidden = !$('picker').hidden; if ($('picker').hidden) return;
  try { const data = await request('/api/emotes?source=' + encodeURIComponent($('channel').value)); catalog = data.emotes || []; drawPhoneEmotes(); }
  catch (error) { notify(error.message); }
});
$('emote-search').addEventListener('input', () => {
  if (browserMode) { emotePage = 0; drawBrowserEmotes(); }
  else drawPhoneEmotes();
});
$('close-picker').addEventListener('click', closeEmotePicker);
if (browserMode) {
  for (const tab of emoteControls) {
    tab.addEventListener('click', () => selectEmoteGroup(tab.dataset.emoteGroup));
    tab.addEventListener('keydown', event => {
      if (!['ArrowLeft','ArrowRight','Home','End'].includes(event.key)) return;
      event.preventDefault();
      const tabs = emoteControls.filter(item => !item.disabled), index = tabs.indexOf(tab);
      const choice = event.key === 'Home' ? tabs[0] : event.key === 'End' ? tabs.at(-1) :
        tabs[(index + (event.key === 'ArrowLeft' ? -1 : 1) + tabs.length) % tabs.length];
      selectEmoteGroup(choice.dataset.emoteGroup);
      choice.focus();
    });
  }
  $('emote-previous').addEventListener('click', () => { if (emotePage) --emotePage; drawBrowserEmotes(); });
  $('emote-next').addEventListener('click', () => { ++emotePage; drawBrowserEmotes(); });
  $('refresh-subs').addEventListener('click', () => loadBrowserEmotes(true));
  $('picker').addEventListener('close', () => {
    ++emoteRequest; clearTimeout(emoteTimer);
    if (!$('send-form').hidden && !$('message').disabled) $('message').focus();
  });
}
$('mod-cancel').addEventListener('click', () => $('mod-dialog').close());
document.querySelectorAll('[data-mod]').forEach(button => button.addEventListener('click', async () => {
  const dialog = $('mod-dialog'), action = button.dataset.mod, source = dialog.dataset.source, seq = Number(dialog.dataset.seq);
  const name = $('mod-target').textContent; dialog.close();
  if (!await confirmAction(t('Confirm action for ') + name + ': ' + button.textContent + '?')) return;
  try { await request('/api/moderate', {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({source,seq,action,duration:600})}); }
  catch (error) { notify(error.message); }
}));
$('disconnect').addEventListener('click', async () => { try { await request('/api/logout', {method:'POST', headers:{'Content-Type':'application/json'}, body:'{}'}); } catch (_) {} pairView(t('Disconnected.')); });

function platformName(platform) {
  return ({youtube:'YouTube', twitch:'Twitch', kick:'Kick'})[platform] || '';
}
const post = (path, body) => request(path, {method:'POST', body:JSON.stringify(body)});
const cards = new Map(), hiddenCards = new Set();
let relatedSignature = '';

function panelCard(panel, key) {
  const container = node('article', undefined, 'engagement ' + panel.kind);
  const header = node('div', undefined, 'engagement-heading');
  const heading = node('strong');
  header.append(heading); container.append(header);
  if (panel.kind === 'poll' || panel.kind === 'prediction') {
    const hide = node('button', t(panel.kind === 'poll' ? 'Hide poll' : 'Hide predict'), 'hide-engagement');
    hide.type = 'button';
    hide.addEventListener('click', () => {
      hiddenCards.add(key);
      container.remove();
      $('engagements').hidden = !$('engagements').childElementCount;
    });
    header.append(hide);
  }
  const text = node('div', undefined, 'body');
  const progress = node('div', undefined, 'engagement-progress');
  const actions = node('div', undefined, 'engagement-actions');
  container.append(text, progress, actions);
  return {container, heading, text, progress, actions};
}

function panelActions(card, panel, source) {
  const controls = {state:panel.state, choices:panel.choices, ended:panel.ended};
  const signature = JSON.stringify(controls);
  if (card.controls === signature) return;
  card.controls = signature;
  card.actions.replaceChildren();
  if (panel.ended || !['prediction', 'poll'].includes(panel.kind)) return;
  if (panel.state !== 'open' || !panel.choices?.length) {
    if (panel.kind === 'prediction' && source.platform === 'twitch') {
      const open = node('button', t('Load prediction choices'));
      open.addEventListener('click', async () => {
        try {
          const data = await post('/api/open-prediction', {source:panel.source});
          if (!data.ok) notify(t('Action unavailable.'));
        } catch (error) { notify(error.message); }
      });
      card.actions.append(open);
    }
    return;
  }
  const form = node('form'), select = node('select');
  select.setAttribute('aria-label', t(panel.kind === 'poll' ? 'Vote' : 'Predict'));
  for (const choice of panel.choices) {
    const option = node('option', choice.label); option.value = choice.id; select.append(option);
  }
  form.append(select);
  const prediction = panel.kind === 'prediction';
  const points = node('input');
  if (prediction) {
    Object.assign(points, {type:'number', min:'1', max:'250000', step:'1', required:true, placeholder:t('Channel Points')});
    points.setAttribute('aria-label', t('Channel Points')); form.append(points);
  }
  const submit = node('button', t(prediction ? 'Predict' : 'Vote'));
  form.append(submit);
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (!event.isTrusted || submit.disabled) return;
    const choice = panel.choices.find(item => item.id === select.value);
    if (!choice) return;
    const amount = Number(points.value);
    submit.disabled = true;
    try {
      if (prediction && !await confirmAction(`${t('Predict')}: ${choice.label} · ${amount} ${t('Channel Points')}?`)) return;
      const result = await post(prediction ? '/api/predict' : '/api/vote',
        {source:panel.source, question:panel.text.trim().replace(/\s+/g,' '), choice:choice.id, label:choice.label, points:amount});
      const status = result.status;
      if (status === 'confirmed' || status === 'already_voted') {
        card.actions.replaceChildren(node('span', t(status === 'confirmed' ? 'Vote confirmed.' : 'Already voted.')));
      } else if (['uncertain','needs_confirmation'].includes(status)) notify(t('Check the website chat to confirm the result.'));
      else notify(t('Action unavailable.'));
    } catch (error) { notify(error.message); }
    finally { submit.disabled = false; }
  });
  card.actions.append(form);
}

function drawEngagements(panels) {
  const root = $('engagements'), current = new Set();
  for (const panel of panels) {
    const source = sources.find(s => s.key === panel.source);
    if (!source) continue;
    const key = JSON.stringify([panel.source, panel.kind, panel.id || panel.text]);
    current.add(key);
    if (hiddenCards.has(key)) continue;
    const card = cards.get(key) || panelCard(panel, key);
    if (!cards.has(key)) { cards.set(key, card); root.append(card.container); }
    const title = {pin:'Pinned message', poll:panel.ended ? 'Poll result' : 'Poll',
      prediction:'Prediction', hype:panel.golden ? 'Golden Kappa Train' : 'Hype Train'}[panel.kind];
    const heading = t(title) + (sources.length > 1 ? ' · ' + source.name : '');
    if (card.heading.textContent !== heading) card.heading.textContent = heading;
    const signature = JSON.stringify([panel.name,panel.text,panel.body]);
    if (card.signature !== signature) {
      card.signature = signature;
      card.text.replaceChildren();
      if (panel.name) card.text.append(node('strong', panel.name + ': '));
      if (panel.body) content(card.text, panel.body, 0);
      else card.text.append(document.createTextNode(panel.text));
    }
    const progress = panel.options || '';
    if (card.progress.textContent !== progress) card.progress.textContent = progress;
    panelActions(card, panel, source);
  }
  for (const [key, card] of cards) if (!current.has(key)) { card.container.remove(); cards.delete(key); }
  for (const key of hiddenCards) if (!current.has(key)) hiddenCards.delete(key);
  root.hidden = !root.childElementCount;
}

function drawRelated(data) {
  const matches = data.matches || [], links = data.linked || [];
  const signature = JSON.stringify([data.anchor, matches, links, sources.map(s => [s.creator,s.name]), data.searching]);
  if (signature === relatedSignature) return;
  relatedSignature = signature;
  const rows = $('related-rows');
  rows.replaceChildren();
  const row = (name, url, action, key) => {
    const item = node('div', undefined, 'related-row');
    if (url) {
      const link = node('a', name); link.href = url; link.target = '_blank'; link.rel = 'noopener noreferrer';
      item.append(link);
    } else item.append(node('span', name));
    if (action) {
      const button = node('button', t(action));
      button.addEventListener('click', async () => {
        button.disabled = true;
        try { await post('/api/link', {key, add:action === 'Link'}); }
        catch (error) { notify(error.message); button.disabled = false; }
      });
      item.append(button);
    }
    rows.append(item);
  };
  for (const key of links) {
    const source = sources.find(s => s.creator === key);
    const colon = key.indexOf(':');
    row(platformName(key.slice(0, colon)) + ' · ' + (source?.name || key.slice(colon + 1)),
      source?.url, key === data.anchor ? '' : 'Unlink', key);
  }
  for (const match of matches) row(platformName(match.platform) + ' · ' + match.name, match.url, 'Link', match.key);
  $('related-note').textContent = t(data.searching ? 'Looking for similar live channels…' :
    matches.length ? 'Confirm that a match belongs to this creator before linking it.' : 'No matching live channels found.');
  $('related-search').disabled = !!data.searching;
  $('live-channels').textContent = t('Live channels') + (matches.length ? ' · ' + matches.length : '');
}

const appearanceGroups = [
  ['Message layout', [
    ['show_timestamps', 'Show timestamps', true],
    ['compact_spacing', 'Compact message spacing', false],
    ['alternate_rows', 'Alternate message backgrounds', true]
  ]],
  ['Stream header', [
    ['header_viewers', 'Show viewer count', true],
    ['header_duration', 'Show stream duration', true],
    ['header_category', 'Show category', true],
    ['header_title', 'Show stream title', true]
  ]],
  ['Text and images', [
    ['message_font_size', 'Message font size (pt)', 12, [7,48]],
    ['username_font_size', 'Username font size (pt)', 12, [7,48]],
    ['timestamp_font_size', 'Timestamp font size (pt)', 12, [7,48]],
    ['badge_size', 'Badge height (px)', 18, [10,64]],
    ['emote_size', 'Emote height (px)', 36, [16,128]]
  ]],
  ['Date and time', [
    ['date_format', 'Date format', 'DD/MM/YYYY', ['DD/MM/YYYY','MM/DD/YYYY','YYYY-MM-DD','DD.MM.YYYY']],
    ['time_format', 'Timestamp format', 'HH:mm', ['HH:mm','HH:mm:ss','hh:mm am/pm','hh:mm:ss am/pm']]
  ]],
  ['Mouse', [
    ['scroll_multiplier', 'Mouse wheel speed', 2, [0.5,5,0.25]],
    ['pause_on_hover', 'Pause on mouse hover', true]
  ]]
];
const appearanceFields = appearanceGroups.flatMap(([, fields]) => fields);
let appearance = Object.fromEntries(appearanceFields.map(([key,, defaultValue]) => [key, defaultValue]));
let desktopAppearance = {}, localAppearance = {}, appearanceSignature = '';
const titleRows = new Map();
let highlightedProfiles = new Set();
let headerLines = 1, chatModeLines = -1, offlineHeaders = [];

function setHeaderLines(value, persist = false) {
  const lines = Math.min(100, Math.max(1, Math.round(Number(value)) || 1));
  if (headerLines !== lines) {
    const follow = !hoverPaused && nearLatest();
    headerLines = lines;
    document.documentElement.style.setProperty('--header-lines', lines);
    $('header-resize').setAttribute('aria-valuenow', String(lines));
    if (follow) $('messages').scrollTop = $('messages').scrollHeight;
  }
  if (persist) extension.storage.local.set({browserHeaderLines:lines}).catch(() => {});
}

function showChatStatus(text, modes = false) {
  const status = $('status');
  if (status.textContent !== text) status.textContent = text;
  status.hidden = browserMode && (!text || (modes && chatModeLines === 0));
  if (!browserMode) return;
  status.classList.toggle('chat-mode-summary', modes);
  const handle = $('chat-mode-resize');
  handle.hidden = !modes;
  const hint = t('Drag to resize chat modes. Double-click for the full text.');
  if (modes) handle.title = hint + '\n' + text;
  if (modes && chatModeLines < 0) {
    const shown = Math.round((status.clientHeight - 6) / 15);
    handle.setAttribute('aria-valuenow', String(Math.max(0, shown)));
  }
}

function setChatModeLines(value, persist = false) {
  const lines = Number.isFinite(value) ? Math.min(100, Math.max(-1, Math.round(value))) : -1;
  if (chatModeLines !== lines) {
    const follow = !hoverPaused && nearLatest();
    chatModeLines = lines;
    const status = $('status'), handle = $('chat-mode-resize');
    if (lines < 0) status.style.removeProperty('--chat-mode-height');
    else {
      status.style.setProperty('--chat-mode-height', (lines * 15 + 6) + 'px');
      handle.setAttribute('aria-valuenow', String(lines));
    }
    showChatStatus(status.textContent, status.classList.contains('chat-mode-summary'));
    if (follow) $('messages').scrollTop = $('messages').scrollHeight;
  }
  if (persist) extension.storage.local.set({browserChatModeLines:lines}).catch(() => {});
}

function setupLineResize(handle, targets, labels, minimum, reset, current, change) {
  let drag;
  const measure = () => {
    const rows = labels();
    const lineHeight = parseFloat(getComputedStyle(rows[0] || handle).lineHeight) || 16;
    const visible = Math.max(minimum, ...rows.map(row => {
      if (row.hidden) return 0;
      const style = getComputedStyle(row);
      const padding = parseFloat(style.paddingTop) + parseFloat(style.paddingBottom);
      return Math.round((row.getBoundingClientRect().height - padding) / lineHeight);
    }));
    return {visible, lineHeight};
  };
  for (const target of targets) {
    target.addEventListener('pointerdown', event => {
      if (event.button !== 0 || !labels().length) return;
      const {visible, lineHeight} = measure();
      drag = {y:event.clientY, lines:visible, lineHeight, id:event.pointerId, moved:false};
      event.preventDefault(); target.setPointerCapture(event.pointerId);
    });
    target.addEventListener('pointermove', event => {
      if (drag?.id !== event.pointerId || Math.abs(event.clientY - drag.y) < 3) return;
      drag.moved = true;
      change(Math.max(minimum, drag.lines + Math.round((event.clientY - drag.y) / drag.lineHeight)));
    });
    for (const eventName of ['pointerup', 'pointercancel', 'lostpointercapture']) target.addEventListener(eventName, event => {
      if (drag?.id !== event.pointerId) return;
      if (drag.moved) change(current(), true);
      drag = null;
    });
  }
  handle.addEventListener('dblclick', () => change(reset, true));
  handle.addEventListener('keydown', event => {
    if (!['ArrowUp','ArrowDown','Home','End'].includes(event.key) || (event.key === 'End' && minimum !== 0)) return;
    event.preventDefault();
    const lines = current() < minimum ? measure().visible : current();
    change(event.key === 'Home' ? reset : event.key === 'End' ? 0 :
      Math.max(minimum, lines + (event.key === 'ArrowUp' ? -1 : 1)), true);
  });
}

function browserMessageTime(message) {
  if (browserReplay || message.replay) return message.time || '';
  let hour, minute, second;
  if (Number(message.stamp) > 0) {
    const time = new Date(Number(message.stamp));
    hour = time.getHours(); minute = time.getMinutes(); second = time.getSeconds();
  } else {
    const match = String(message.time || '').trim().match(/^([01]?\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?\s*([ap])\.?\s*m\.?$/i) ||
      String(message.time || '').trim().match(/^([01]?\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?$/);
    if (!match) return message.time || '';
    hour = Number(match[1]); minute = Number(match[2]);
    if (match[3] !== undefined) second = Number(match[3]);
    if (match[4]) hour = (hour % 12) + (match[4].toLowerCase() === 'p' ? 12 : 0);
  }
  const pad = value => String(value).padStart(2, '0');
  const twelve = appearance.time_format.includes('am/pm');
  const prefix = twelve ? hour % 12 || 12 : pad(hour);
  return prefix + ':' + pad(minute) + (appearance.time_format.includes(':ss') && second !== undefined ? ':' + pad(second) : '') +
    (twelve ? hour < 12 ? ' am' : ' pm' : '');
}

function browserDate(raw) {
  const iso = String(raw || '').match(/^(\d{4})-(\d{2})-(\d{2})(?:$|T)/);
  if (!iso) return raw || '';
  return appearance.date_format.replace('YYYY', iso[1]).replace('MM', iso[2]).replace('DD', iso[3]);
}

function resolveBrowserAppearance(values) {
  return Object.fromEntries(appearanceFields.map(([key,, fallback, options]) => {
    const value = values[key];
    if (typeof fallback === 'boolean') return [key, typeof value === 'boolean' ? value : fallback];
    if (typeof fallback === 'number') return [key, Number.isFinite(value) ? Math.max(options[0], Math.min(options[1], value)) : fallback];
    return [key, options.includes(value) ? value : fallback];
  }));
}

function applyBrowserAppearance() {
  const previousTime = appearance.time_format;
  const view = resolveBrowserAppearance({...desktopAppearance, ...localAppearance});
  const signature = JSON.stringify(view);
  if (signature !== appearanceSignature) {
    const follow = !hoverPaused && nearLatest();
    appearanceSignature = signature;
    appearance = view;
    const root = document.documentElement, style = root.style;
    style.setProperty('--message-size', view.message_font_size * 4/3 + 'px');
    style.setProperty('--name-size', view.username_font_size * 4/3 + 'px');
    style.setProperty('--time-size', view.timestamp_font_size * 4/3 + 'px');
    style.setProperty('--badge-size', view.badge_size + 'px');
    style.setProperty('--emote-size', view.emote_size + 'px');
    root.classList.toggle('no-timestamps', view.show_timestamps === false);
    root.classList.toggle('plain-rows', view.alternate_rows === false);
    root.classList.toggle('compact-rows', view.compact_spacing === true);
    if (!view.pause_on_hover) resumeBrowserLog();
    if (previousTime !== view.time_format) {
      for (const timestamp of document.querySelectorAll('.time[data-raw-time]')) {
        timestamp.textContent = browserMessageTime({time:timestamp.dataset.rawTime, stamp:timestamp.dataset.stamp,
          replay:timestamp.dataset.replay === 'true'}) + ' ';
      }
    }
    if (detail?.user) drawUserProfile(detail.user);
    if (follow) $('messages').scrollTop = $('messages').scrollHeight;
  }
}

function browserHeader(source) {
  if (browserReplay) return appearance.header_title ? source.headerText || source.title || 'VOD' : 'VOD';
  if (!source.stream && appearance.header_viewers &&
      appearance.header_category && appearance.header_duration && appearance.header_title)
    return source.headerText || source.title || source.name;
  const stream = source.stream || {}, elapsed = Math.floor((Date.now() - Date.parse(stream.started)) / 1000);
  let duration = stream.live === false ? '' : stream.duration || '';
  if (!duration && elapsed >= 0 && stream.live !== false) {
    duration = [Math.floor(elapsed / 3600), Math.floor(elapsed / 60) % 60, elapsed % 60]
      .map(value => String(value).padStart(2, '0')).join(':');
  }
  const count = stream.live === false ? t('Offline') : typeof stream.viewers === 'number' ?
    stream.viewers.toLocaleString(language) : stream.viewers || '—';
  return [appearance.header_viewers && count, appearance.header_duration && duration,
    appearance.header_category && stream.category, appearance.header_title && (source.title || source.name)].filter(Boolean).join(' - ');
}

function updateStreamTitles() {
  const displayed = [...sources, ...offlineHeaders];
  const summary = $('stream-titles'), active = new Set(displayed.map(source => source.key));
  for (const [key, entry] of titleRows) {
    if (active.has(key)) continue;
    entry.row.remove();
    titleRows.delete(key);
  }
  for (const [index, source] of displayed.entries()) {
    let entry = titleRows.get(source.key);
    const image = source.name + ' ' + (source.avatar || '');
    if (!entry) {
      const row = node('div', undefined, 'stream-title'), label = node('span');
      row.append(channelIcon(source), label);
      entry = {row, label, image};
      titleRows.set(source.key, entry);
    } else if (entry.image !== image) {
      entry.row.firstElementChild.replaceWith(channelIcon(source));
      entry.image = image;
    }
    const text = browserHeader(source);
    if (entry.label.textContent !== text) entry.label.textContent = text;
    const tooltip = text ? source.name + ' — ' + text : source.name;
    if (entry.row.title !== tooltip) entry.row.title = tooltip;
    if (summary.children[index] !== entry.row) summary.insertBefore(entry.row, summary.children[index] || null);
  }
}

let pairingWarningShown = false;
function updateBrowserChat(data) {
  browserReplay = data.replay === true;
  mixedChat = data.mixed === true;
  offlineHeaders = data.offlineHeaders || [];
  $('mixed-chat').hidden = browserReplay || mixedChat;
  $('site-chat').hidden = !mixedChat;
  $('live-channels').hidden = !mixedChat;
  $('youtube-sign-in').hidden = !sources.some(source => source.canSignIn);
  $('open-youtube-chat').hidden = !sources.some(source => source.openWebsiteChat);
  $('website-sign-in').hidden = $('youtube-sign-in').hidden && $('open-youtube-chat').hidden;
  updateAccountAvatar();
  desktopAppearance = data.appearance || {};
  applyBrowserAppearance();
  updateStreamTitles();
  if (data.pairingRejected && !pairingWarningShown) {
    pairingWarningShown = true;
    showMixedSetup({needsCode:true, online:true, rejected:true});
  }
  drawEngagements(data.panels || []);
  if (mixedChat) drawRelated(data);
}

function buildAppearanceForm() {
  const container = $('appearance-fields');
  container.replaceChildren();
  for (const [group, fields] of appearanceGroups) {
    const section = node('fieldset');
    const legend = node('legend', t(group));
    section.append(legend);
    for (const [key, title, fallback, options] of fields) {
      const label = node('label');
      const input = node(typeof fallback === 'string' ? 'select' : 'input');
      input.name = key;
      if (typeof fallback === 'boolean') {
        input.type = 'checkbox'; input.checked = appearance[key];
        label.append(input, node('span', t(title)));
      } else {
        if (typeof fallback === 'number') {
          input.type = 'number'; input.required = true;
          [input.min, input.max] = options; input.step = options[2] || 1;
        } else for (const format of options) input.append(node('option', format));
        input.value = appearance[key];
        label.append(node('span', t(title)), input);
      }
      section.append(label);
    }
    container.append(section);
  }
}

function showMixedSetup({needsCode, online, rejected}) {
  $('mixed-code-label').hidden = $('mixed-code').hidden = !needsCode;
  $('mixed-code').required = !!needsCode;
  $('mixed-code').value = '';
  $('mixed-setup-status').textContent = t(rejected ?
    'The desktop app rejected the code. Generate a new one in Browser extension setup.' :
    needsCode ? 'Open Browser extension setup in the desktop app and paste its pairing code here.' :
      'Open the desktop app and select Connect.');
  if (!$('mixed-setup').open) $('mixed-setup').showModal();
  if (needsCode && online) $('mixed-code').focus();
}

function closeChatMenu() {
  $('chat-menu').hidden = true;
  $('chat-menu-button').setAttribute('aria-expanded', 'false');
}

function updateAccountAvatar() {
  const source = sources.find(s => s.key === $('channel').value), avatar = $('account-avatar'), avatarUrl = source?.accountAvatar || '';
  if ((avatar.getAttribute('src') || '') !== avatarUrl) {
    if (avatarUrl) avatar.src = avatarUrl;
    else avatar.removeAttribute('src');
    avatar.hidden = !avatarUrl;
  }
}

function updateCharacterCount() {
  const source = sources.find(s => s.key === $('channel').value);
  const value = $('message').value;
  const cap = source?.platform === 'youtube' ? 200 : 500;
  const count = $('character-count');
  count.hidden = !source || !value;
  count.textContent = Array.from(value).length + '/' + cap;
}

function setupCompletion() {
  const field = $('message'), list = $('completion-suggestions'), channel = $('channel');
  let completion, debounce;
  field.setAttribute('role', 'combobox');
  field.setAttribute('aria-autocomplete', 'list');
  field.setAttribute('aria-controls', list.id);
  function hide() {
    clearTimeout(debounce);
    completion = null;
    list.hidden = true;
    field.setAttribute('aria-expanded', 'false');
    field.removeAttribute('aria-activedescendant');
  }
  function render() {
    const {matches, index} = completion;
    list.replaceChildren();
    const first = Math.max(0, index - 7);
    for (let i = first; i < Math.min(matches.length, first + 8); ++i) {
      const choice = matches[i];
      const item = node('div');
      item.id = 'completion-' + i;
      item.setAttribute('role', 'option');
      item.setAttribute('aria-selected', String(i === index));
      if (choice.url && choice.url.startsWith('https://')) {
        const icon = node('img'); icon.src = choice.url; icon.alt = ''; item.append(icon);
      }
      item.append(node('span', choice.name));
      item.addEventListener('pointerdown', event => event.preventDefault());
      item.addEventListener('click', () => apply(i));
      list.append(item);
    }
    list.hidden = !matches.length;
    field.setAttribute('aria-expanded', String(!list.hidden));
    if (!list.hidden) field.setAttribute('aria-activedescendant', 'completion-' + index);
  }
  function apply(index) {
    if (!completion?.matches[index]) return;
    endRecall();
    const {head, tail, matches} = completion;
    const prefix = head + matches[index].name;
    field.value = prefix + (/^\s/.test(tail) ? '' : ' ') + tail;
    field.setSelectionRange(prefix.length + 1, prefix.length + 1);
    Object.assign(completion, {index, applied:true, value:field.value, caret:field.selectionStart});
    updateCharacterCount();
    render();
  }
  function token() {
    const source = channel.value, value = field.value, caret = field.selectionStart;
    if (document.activeElement !== field || field.selectionEnd !== caret || !source) return null;
    const left = value.slice(0, caret), prefix = left.match(/\S+$/)?.[0];
    if (!prefix || prefix.length > 100 || (prefix.startsWith('/') && left.trim() !== prefix)) return null;
    const boundary = value.slice(caret).search(/\s/);
    return {source, value, caret, prefix, head:left.slice(0, -prefix.length),
      tail:boundary < 0 ? '' : value.slice(caret + boundary), index:0, applied:false, matches:[]};
  }
  function current(ctx) {
    return ctx && document.activeElement === field && ctx.source === channel.value &&
      ctx.value === field.value && ctx.caret === field.selectionStart && ctx.caret === field.selectionEnd;
  }
  async function load(ctx, direction = 0) {
    completion = ctx;
    ctx.loading = true;
    ctx.direction = direction;
    try {
      const data = await request('/api/completion?source=' + encodeURIComponent(ctx.source) + '&prefix=' + encodeURIComponent(ctx.prefix));
      if (completion !== ctx || !current(ctx)) return;
      ctx.matches = Array.isArray(data.suggestions) ? data.suggestions : (data.matches || []).map(name => ({name}));
      ctx.loading = false;
      if (ctx.direction && ctx.matches.length) apply(ctx.direction > 0 ? 0 : ctx.matches.length - 1);
      else render();
    } catch (_) { if (completion === ctx) hide(); }
  }
  function suggest() {
    hide();
    if (histories.get(channel.value)?.index >= 0) return;
    const ctx = token();
    if (ctx) debounce = setTimeout(() => { if (current(ctx)) load(ctx); }, 130);
  }
  function endRecall() {
    const history = histories.get(channel.value);
    if (history) { history.index = -1; delete history.draft; }
  }
  function recall(direction) {
    const history = histories.get(channel.value);
    if (!history || (direction > 0 && history.index < 0)) return false;
    hide();
    if (history.index < 0) {
      history.draft = {text:field.value, start:field.selectionStart, end:field.selectionEnd, direction:field.selectionDirection};
      history.index = history.items.length;
    }
    history.index = Math.max(0, history.index + direction);
    if (history.index === history.items.length) {
      const draft = history.draft;
      field.value = draft.text;
      field.setSelectionRange(draft.start, draft.end, draft.direction);
      endRecall();
    } else {
      field.value = history.items[history.index];
      field.setSelectionRange(field.value.length, field.value.length);
    }
    updateCharacterCount();
    return true;
  }
  hide();
  field.addEventListener('input', event => { endRecall(); updateCharacterCount(); if (!event.isComposing) suggest(); });
  field.addEventListener('channel-restored', suggest);
  field.addEventListener('compositionend', suggest);
  field.addEventListener('focus', suggest);
  field.addEventListener('blur', hide);
  field.addEventListener('click', () => { if (!current(completion)) suggest(); });
  field.addEventListener('keyup', event => {
    if (['ArrowLeft','ArrowRight','Home','End'].includes(event.key) && !current(completion)) suggest();
  });
  channel.addEventListener('change', () => { hide(); updateAccountAvatar(); updateCharacterCount(); });
  field.addEventListener('keydown', event => {
    if (event.isComposing) return;
    if (event.key === 'Escape' && !list.hidden) { event.preventDefault(); hide(); return; }
    if (event.key === 'Enter') {
      if (current(completion) && completion.navigated && !completion.applied && !list.hidden) {
        event.preventDefault(); apply(completion.index);
      }
      hide(); return;
    }
    const arrow = ['ArrowUp','ArrowDown'].includes(event.key) && !event.altKey && !event.shiftKey && !event.ctrlKey && !event.metaKey;
    if (arrow && current(completion) && completion.matches.length && !list.hidden) {
      event.preventDefault();
      const count = completion.matches.length;
      completion.index = (completion.index + (event.key === 'ArrowDown' ? 1 : count - 1)) % count;
      completion.navigated = true;
      render(); return;
    }
    if (arrow && recall(event.key === 'ArrowUp' ? -1 : 1)) { event.preventDefault(); return; }
    if (event.key !== 'Tab') return;
    const direction = event.shiftKey ? -1 : 1;
    if (current(completion)) {
      const count = completion.matches.length;
      if (completion.loading) { event.preventDefault(); completion.direction = direction; return; }
      if (!count) return;
      event.preventDefault();
      apply(completion.applied ? (completion.index + direction + count) % count :
        direction > 0 || completion.navigated ? completion.index : count - 1);
      return;
    }
    const ctx = token();
    if (ctx) { event.preventDefault(); hide(); load(ctx, direction); }
  });
}

if (browserMode) {
  $('phone-brand').hidden = true;
  $('account-avatar').addEventListener('error', () => { $('account-avatar').hidden = true; });
  $('disconnect').hidden = true;
  $('stream-titles').hidden = false;
  $('chat-actions').hidden = false;
  const headerHandle = $('header-resize'), titles = $('stream-titles'), modeHandle = $('chat-mode-resize');
  setupLineResize(headerHandle, [headerHandle, titles], () => [...titles.querySelectorAll('.stream-title > span:last-child')],
    1, 1, () => headerLines, setHeaderLines);
  setupLineResize(modeHandle, [modeHandle], () => [$('status')], 0, -1, () => chatModeLines, setChatModeLines);
  setupAssetHover();
  setupMessageSearch();
  $('chat-menu').prepend($('edit-channel'));
  $('chat-menu-button').addEventListener('click', () => {
    const open = $('chat-menu').hidden;
    $('chat-menu').hidden = !open;
    $('chat-menu-button').setAttribute('aria-expanded', String(open));
  });
  $('stream-titles').addEventListener('contextmenu', event => {
    event.preventDefault();
    $('chat-menu').hidden = false;
    $('chat-menu-button').setAttribute('aria-expanded', 'true');
  });
  document.addEventListener('pointerdown', event => {
    if (!$('chat-actions').contains(event.target)) closeChatMenu();
    if (!$('message-menu').contains(event.target)) $('message-menu').hidden = true;
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') { closeChatMenu(); $('message-menu').hidden = true; }
  });
  $('edit-channel').addEventListener('click', closeChatMenu);
  const messages = $('messages');
  messages.addEventListener('pointerenter', event => {
    if (event.pointerType !== 'mouse' || hoverPaused || !appearance.pause_on_hover) return;
    hoverPaused = true; followOnLeave = nearLatest(); $('paused').hidden = false;
  });
  messages.addEventListener('wheel', event => {
    if (hoverPaused) followOnLeave = false;
    if (!event.deltaY || event.ctrlKey || event.metaKey || messages.scrollHeight <= messages.clientHeight) return;
    event.preventDefault();
    const unit = event.deltaMode === 1 ? appearance.message_font_size * 4/3 : event.deltaMode === 2 ? messages.clientHeight : 1;
    messages.scrollTop += event.deltaY * unit * appearance.scroll_multiplier;
  }, {passive:false});
  messages.addEventListener('pointerleave', resumeBrowserLog);
  messages.addEventListener('pointercancel', resumeBrowserLog);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) resumeBrowserLog();
  });
  $('latest').addEventListener('click', () => { messages.scrollTop = messages.scrollHeight; if (hoverPaused) followOnLeave = true; });
  $('messages').addEventListener('scroll', () => { $('latest').hidden = nearLatest(); });
  $('related-title').dataset.i18n = 'Live channels'; $('related-search').dataset.i18n = 'Search again';
  $('live-channels').addEventListener('click', () => { closeChatMenu(); $('related-dialog').showModal(); });
  $('related-close').addEventListener('click', () => $('related-dialog').close());
  $('related-search').addEventListener('click', async () => {
    $('related-search').disabled = true;
    $('related-note').textContent = t('Looking for similar live channels…');
    try {
      const data = await post('/api/discover', {});
      if (!data.searching) {
        $('related-search').disabled = false;
        relatedSignature = '';
      }
    } catch (error) {
      $('related-note').textContent = error.message;
      $('related-search').disabled = false;
    }
  });
  for (const id of ['website-chat', 'open-youtube-chat']) $(id).addEventListener('click', () => {
    closeChatMenu(); resumeBrowserLog(); browserPort.postMessage({type:'website-chat'});
  });
  $('mixed-chat').addEventListener('click', () => { closeChatMenu(); browserPort.postMessage({type:'mixed-chat'}); });
  $('site-chat').addEventListener('click', () => { closeChatMenu(); browserPort.postMessage({type:'site-chat'}); });
  $('mixed-setup-close').addEventListener('click', () => $('mixed-setup').close());
  $('mixed-setup-form').addEventListener('submit', event => {
    event.preventDefault();
    if (!event.isTrusted) return;
    const code = $('mixed-code').hidden ? undefined : $('mixed-code').value.trim().toLowerCase();
    browserPort.postMessage({type:'mixed-chat', code});
    $('mixed-code').value = '';
  });
  $('youtube-sign-in').addEventListener('click', async event => {
    const source = sources.find(item => item.canSignIn);
    if (!event.isTrusted || !source) return;
    try { await post('/api/youtube-sign-in', {source:source.key}); }
    catch (error) { notify(error.message); }
  });
  $('open-appearance').addEventListener('click', () => {
    closeChatMenu(); buildAppearanceForm(); $('appearance-dialog').showModal();
  });
  $('appearance-close').addEventListener('click', () => $('appearance-dialog').close());
  $('appearance-form').addEventListener('submit', async event => {
    event.preventDefault();
    const inherited = resolveBrowserAppearance(desktopAppearance);
    const values = {};
    for (const [key,, fallback] of appearanceFields) {
      const field = event.currentTarget.elements.namedItem(key);
      const value = typeof fallback === 'boolean' ? field.checked : typeof fallback === 'number' ? field.valueAsNumber : field.value;
      if (value !== inherited[key]) values[key] = value;
    }
    try {
      await extension.storage.local.set({browserAppearance:values});
      $('appearance-dialog').close();
    } catch (_) { notify(t('Connection failed.')); }
  });
  $('appearance-reset').addEventListener('click', async () => {
    try {
      await extension.storage.local.remove('browserAppearance');
      $('appearance-dialog').close();
    } catch (_) { notify(t('Connection failed.')); }
  });
  extension.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local') return;
    if (changes.browserAppearance) {
      localAppearance = changes.browserAppearance.newValue || {};
      applyBrowserAppearance(); updateStreamTitles();
    }
    if (changes.browserHeaderLines) setHeaderLines(changes.browserHeaderLines.newValue);
    if (changes.browserChatModeLines) setChatModeLines(changes.browserChatModeLines.newValue);
    if (changes.browserHighlightedProfiles) updateProfileHighlights(changes.browserHighlightedProfiles.newValue);
  });
  setupCompletion();
  $('recent-activity').dataset.i18n = 'Recent activity';
  $('activity-title').dataset.i18n = 'Recent activity';
  $('activity-close').addEventListener('click', () => $('activity-dialog').close());
  $('recent-activity').addEventListener('click', async () => {
    $('related-dialog').close();
    const rows = $('activity-rows');
    rows.replaceChildren();
    $('activity-dialog').showModal();
    try {
      const data = await request('/api/activity');
      for (const entry of data.activity || []) {
        const row = node(entry.gift ? 'details' : 'div', undefined, 'activity-entry');
        row.append(node(entry.gift ? 'summary' : 'strong', entry.text),
          node('div', [platformName(entry.platform),entry.channel,entry.time].filter(Boolean).join(' · '), 'muted'));
        if (entry.gift) {
          const recipients = node('ul');
          for (const name of entry.recipients?.length ? entry.recipients : [t('Recipient details unavailable')])
            recipients.append(node('li', name));
          row.append(recipients);
        }
        rows.append(row);
      }
      if (!rows.childElementCount) rows.append(node('p', t('No activity received yet.'), 'detail-note'));
    } catch (error) { rows.append(node('p', error.message, 'detail-note error')); }
  });
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && !$('chat').hidden) { clearTimeout(timer); poll(); } });
const params = new URLSearchParams(location.hash.slice(1)); const code = params.get('pair');
if (!browserMode) history.replaceState(null, '', location.pathname);
const storedAppearance = browserMode ? extension.storage.local.get(['browserAppearance','browserHeaderLines','browserChatModeLines','browserHighlightedProfiles'])
  .then(data => {
    localAppearance = data.browserAppearance || {};
    setHeaderLines(data.browserHeaderLines);
    setChatModeLines(data.browserChatModeLines);
    updateProfileHighlights(data.browserHighlightedProfiles);
    applyBrowserAppearance();
  }).catch(() => {}) : Promise.resolve();
request('/api/config').then(async data => {
  language = data.language || 'en';
  alertIcons = data.alertIcons || (browserMode ? await fetch('alert-icons.json').then(response => response.json()) : {});
  roleIcons = data.roleIcons || {};
}).catch(() => {}).finally(async () => {
  await storedAppearance;
  translate();
  if (browserMode) { $('chat').hidden = false; poll(); }
  else if (code && /^[0-9]{6}$/.test(code)) { $('code').value = code; pair(code); }
  else request('/api/state?after=0').then(() => { $('pairing').hidden = true; $('chat').hidden = false; poll(); }).catch(() => pairView());
});
