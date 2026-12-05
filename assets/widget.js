/* Lychgate Reply demo chat widget (UI). Uses textContent only; no network, cookies or storage. */
(function () {
  'use strict';
  var bot = VenueBot.createBot();
  var launcher = document.getElementById('lr-launcher');
  var panel = document.getElementById('lr-panel');
  var log = document.getElementById('lr-log');
  var quick = document.getElementById('lr-quick');
  var form = document.getElementById('lr-form');
  var input = document.getElementById('lr-input');
  var closeBtn = document.getElementById('lr-close');
  var resetBtn = document.getElementById('lr-reset');
  var started = false, busy = false, queue = [];
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function open() {
    panel.hidden = false;
    document.body.classList.add('lr-open');
    launcher.setAttribute('aria-expanded', 'true');
    launcher.classList.add('lr-hide');
    if (!started) { started = true; play(bot.start()); }
    setTimeout(function () { input.focus(); }, 50);
  }
  function close() {
    panel.hidden = true;
    document.body.classList.remove('lr-open');
    launcher.setAttribute('aria-expanded', 'false');
    launcher.classList.remove('lr-hide');
    launcher.focus();
  }
  window.openChat = open;

  function scroll() { log.scrollTop = log.scrollHeight; }

  function addBubble(from, text) {
    var d = document.createElement('div');
    d.className = 'lr-msg lr-' + from;
    var lines = String(text).split('\n');
    lines.forEach(function (ln, i) {
      if (i) d.appendChild(document.createElement('br'));
      d.appendChild(document.createTextNode(ln));
    });
    log.appendChild(d); scroll();
    return d;
  }

  function addHandoff(h) {
    var c = document.createElement('div');
    c.className = 'lr-card';
    c.setAttribute('role', 'group');
    c.setAttribute('aria-label', 'Example of the email the venue receives');
    var tag = document.createElement('div'); tag.className = 'lr-card-tag';
    tag.textContent = 'DEMO. What the venue receives by email (nothing has been sent)';
    c.appendChild(tag);
    var subj = document.createElement('div'); subj.className = 'lr-card-subj';
    subj.textContent = h.subject; c.appendChild(subj);
    var meta = document.createElement('div'); meta.className = 'lr-card-meta';
    meta.textContent = 'To: ' + h.to + ' · Ref ' + h.ref + ' · Received ' + h.received;
    c.appendChild(meta);
    var dl = document.createElement('dl');
    h.fields.forEach(function (f) {
      var dt = document.createElement('dt'); dt.textContent = f[0];
      var dd = document.createElement('dd'); dd.textContent = f[1];
      dl.appendChild(dt); dl.appendChild(dd);
    });
    c.appendChild(dl);
    log.appendChild(c); scroll();
  }

  function setQuick(list) {
    quick.textContent = '';
    (list || []).forEach(function (label) {
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'lr-chip'; b.textContent = label;
      b.addEventListener('click', function () { submit(label); });
      quick.appendChild(b);
    });
  }

  function typing() {
    var d = document.createElement('div');
    d.className = 'lr-msg lr-bot lr-typing'; d.setAttribute('aria-hidden', 'true');
    d.innerHTML = '<span></span><span></span><span></span>';
    log.appendChild(d); scroll(); return d;
  }

  function play(msgs) {
    queue = queue.concat(msgs);
    if (!busy) next();
  }
  function next() {
    if (!queue.length) { busy = false; input.disabled = false; return; }
    busy = true;
    var m = queue.shift();
    setQuick([]);
    var delay = reduce ? 0 : Math.min(250 + m.text.length * 6, 900);
    var t = reduce ? null : typing();
    setTimeout(function () {
      if (t) t.remove();
      addBubble('bot', m.text);
      if (m.handoff) addHandoff(m.handoff);
      if (!queue.length) { setQuick(m.quick); busy = false; }
      next();
      if (!queue.length) input.focus({ preventScroll: true });
    }, delay);
  }

  function submit(text) {
    text = (text || '').trim();
    if (!text || busy) return;
    addBubble('user', text);
    input.value = '';
    play(bot.send(text));
  }

  form.addEventListener('submit', function (e) { e.preventDefault(); submit(input.value); });
  launcher.addEventListener('click', open);
  closeBtn.addEventListener('click', close);
  resetBtn.addEventListener('click', function () {
    bot = VenueBot.createBot(); log.textContent = ''; queue = []; busy = false; setQuick([]); play(bot.start());
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !panel.hidden) close(); });
  Array.prototype.forEach.call(document.querySelectorAll('[data-open-chat]'), function (el) {
    el.addEventListener('click', function (e) { e.preventDefault(); open(); });
  });
  Array.prototype.forEach.call(document.querySelectorAll('[data-try]'), function (el) {
    el.addEventListener('click', function (e) {
      e.preventDefault(); open();
      var go = function () { if (busy || !started) return setTimeout(go, 200); submit(el.getAttribute('data-try')); };
      setTimeout(go, 300);
    });
  });
})();
