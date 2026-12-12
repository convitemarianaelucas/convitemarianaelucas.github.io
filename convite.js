(() => {
  'use strict';

  const byId = id => document.getElementById(id);
  const cfg = typeof conviteConfig === 'object' && conviteConfig ? conviteConfig : {};
  const endpoint = typeof cfg.formulario === 'string' ? cfg.formulario.trim() : '';
  const storageKey = 'mariana-lucas:rsvp:2027-10-10';
  const maxPeople = Number.isInteger(cfg.maxPessoas) ? Math.max(1, cfg.maxPessoas) : 20;
  const wait = ms => new Promise(resolve => window.setTimeout(resolve, ms));

  const map = byId('map');
  if (map && typeof cfg.mapa === 'string' && /^https:\/\//i.test(cfg.mapa)) {
    map.href = cfg.mapa;
    map.rel = 'noopener noreferrer';
    map.hidden = false;
  }

  function identifier() {
    if (window.crypto && typeof window.crypto.randomUUID === 'function') return window.crypto.randomUUID();
    if (window.crypto && typeof window.crypto.getRandomValues === 'function') {
      const bytes = window.crypto.getRandomValues(new Uint8Array(16));
      bytes[6] = (bytes[6] & 15) | 64;
      bytes[8] = (bytes[8] & 63) | 128;
      const value = Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
      return [value.slice(0, 8), value.slice(8, 12), value.slice(12, 16), value.slice(16, 20), value.slice(20)].join('-');
    }
    throw new Error('identifier');
  }

  const form = byId('formulario');
  const response = byId('resposta');
  const error = byId('form-erro');
  const button = byId('enviar-resposta');
  let busy = false;
  let pending = null;
  let registered = null;
  try {
    const previous = JSON.parse(window.localStorage.getItem(storageKey) || 'null');
    if (previous && typeof previous.nome === 'string' && typeof previous.chave === 'string') registered = previous;
  } catch (_) {}

  if (form && response && button) {
    const nameInput = form.elements.namedItem('nome');
    const peopleInput = form.elements.namedItem('pessoas');
    const messageInput = form.elements.namedItem('mensagem');
    const choices = Array.from(form.querySelectorAll('input[name="presenca"]'));
    const defaultLabel = button.textContent.trim() || 'Confirmar resposta';
    const attending = () => Boolean(form.querySelector('input[name="presenca"][value="sim"]:checked'));
    const showError = (message, focus) => {
      if (error) {
        error.textContent = message;
        error.hidden = false;
      }
      if (focus) focus.focus();
    };
    const clearError = () => {
      if (error) { error.textContent = ''; error.hidden = true; }
    };

    function updateChoice() {
      const yes = attending();
      const peopleField = byId('pessoas-campo');
      if (peopleField) peopleField.hidden = !yes;
      if (peopleInput) {
        peopleInput.disabled = !yes || busy;
        peopleInput.required = yes;
        peopleInput.max = String(maxPeople);
      }
      choices.forEach(choice => {
        const label = choice.closest('label');
        if (label) label.classList.toggle('is-selected', choice.checked);
      });
    }

    function setBusy(value, yes) {
      busy = value;
      form.classList.toggle('is-submitting', value);
      form.setAttribute('aria-busy', String(value));
      button.disabled = value;
      button.textContent = value ? (yes ? 'Registrando sua presença…' : 'Registrando sua resposta…') : defaultLabel;
      if (nameInput) nameInput.readOnly = value;
      if (messageInput) messageInput.readOnly = value;
      choices.forEach(choice => { choice.disabled = value; });
      updateChoice();
    }

    function showReceipt(record) {
      const yes = record.presenca === 'sim';
      const title = byId('resposta-titulo');
      const text = byId('resposta-texto');
      if (title) title.textContent = yes ? 'Nos vemos no grande dia.' : 'Sentiremos sua falta.';
      if (text) text.textContent = yes
        ? 'Será uma alegria celebrar esse momento com você!'
        : 'Obrigado por nos avisar e por fazer parte da nossa história.';
      response.dataset.presenca = record.presenca;
      form.hidden = true;
      response.hidden = false;
      response.focus({ preventScroll: true });
      window.requestAnimationFrame(() => {
        const box = response.getBoundingClientRect();
        if (box.top < 24 || box.bottom > window.innerHeight - 24) {
          response.scrollIntoView({ block: 'center', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
        }
      });
    }

    // Sem um endpoint configurado, o registro é persistido somente neste navegador.
    // A interface do convite é a mesma; veja o LEIA-ME para conectar a lista dos noivos.
    function saveLocal(payload) {
      const record = { ...payload, registradoEm: new Date().toISOString(), origem: 'navegador' };
      const serialized = JSON.stringify(record);
      window.localStorage.setItem(storageKey, serialized);
      if (window.localStorage.getItem(storageKey) !== serialized) throw new Error('storage');
      return record;
    }

    async function saveRemote(payload) {
      if (!/^https:\/\//i.test(endpoint)) throw new Error('endpoint');
      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), 25000);
      try {
        const reply = await fetch(endpoint, {
          method: 'POST',
          credentials: 'omit',
          signal: controller.signal,
          headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
          body: JSON.stringify(payload)
        });
        if (!reply.ok) throw new Error('http');
        const receipt = await reply.json();
        if (receipt.ok !== true || receipt.chave !== payload.chave || receipt.presenca !== payload.presenca) throw new Error('receipt');
        const record = { ...payload, registradoEm: receipt.registradoEm || new Date().toISOString(), origem: 'planilha' };
        // A confirmação remota já ocorreu; cache local é opcional nesse modo.
        try { window.localStorage.setItem(storageKey, JSON.stringify(record)); } catch (_) {}
        return record;
      } finally {
        window.clearTimeout(timer);
      }
    }

    choices.forEach(choice => choice.addEventListener('change', () => { clearError(); updateChoice(); }));
    form.addEventListener('input', clearError);
    updateChoice();

    form.addEventListener('submit', async event => {
      event.preventDefault();
      if (busy) return;
      clearError();
      if (!nameInput || !peopleInput || !messageInput) {
        showError('Não foi possível abrir o formulário. Atualize a página e tente novamente.');
        return;
      }
      const name = nameInput.value.trim().replace(/\s+/g, ' ');
      if (name.length < 3 || name.length > 120 || name.split(' ').length < 2) {
        showError('Por favor, informe seu nome completo.', nameInput);
        return;
      }
      const selected = form.querySelector('input[name="presenca"]:checked');
      if (!selected || !['sim', 'nao'].includes(selected.value)) {
        showError('Escolha se você poderá estar presente.', choices[0]);
        return;
      }
      const yes = selected.value === 'sim';
      const people = yes ? Number(peopleInput.value) : 0;
      if (yes && (!Number.isInteger(people) || people < 1 || people > maxPeople)) {
        showError('Informe de 1 a ' + maxPeople + ' pessoas, incluindo você.', peopleInput);
        return;
      }
      const message = messageInput.value.trim();
      if (message.length > 1200) {
        showError('Sua mensagem pode ter até 1.200 caracteres.', messageInput);
        return;
      }
      const values = { nome: name, presenca: selected.value, pessoas: people, mensagem: message };
      const signature = JSON.stringify(values);
      const start = Date.now();
      setBusy(true, yes);
      try {
        // Uma tentativa repetida com os mesmos dados reutiliza o identificador.
        if (!pending || pending.signature !== signature) {
          const sameGuest = registered && registered.nome === name;
          pending = { signature, payload: { ...values, chave: sameGuest ? registered.chave : identifier() } };
        }
        const saved = endpoint ? await saveRemote(pending.payload) : saveLocal(pending.payload);
        registered = saved;
        const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        await wait(Math.max(0, (reduced ? 650 : 1450) - (Date.now() - start)));
        setBusy(false, yes);
        showReceipt(saved);
      } catch (_) {
        setBusy(false, yes);
        showError('Não foi possível registrar sua resposta. Tente novamente.');
      }
    });

    const edit = byId('editar-resposta');
    if (edit) edit.addEventListener('click', () => {
      response.hidden = true;
      form.hidden = false;
      clearError();
      if (nameInput) nameInput.focus({ preventScroll: true });
    });
  }

  const pix = typeof cfg.pix === 'string' ? cfg.pix.trim() : 'dabivisualdesign@gmail.com';
  const feedback = byId('pix-feedback');
  const manual = byId('pix-manual');
  const manualInput = byId('pix-chave');
  let feedbackTimer;
  let lastPixButton;
  let copying = false;
  const copyLabels = new WeakMap();
  const copyTimers = new WeakMap();

  function announce(message) {
    if (!feedback) return;
    window.clearTimeout(feedbackTimer);
    feedback.textContent = message;
    feedback.hidden = false;
    feedback.classList.add('is-visible');
    feedbackTimer = window.setTimeout(() => {
      feedback.classList.remove('is-visible');
      feedback.hidden = true;
    }, 3200);
  }

  function legacyCopy(value) {
    const input = document.createElement('textarea');
    input.value = value;
    input.setAttribute('readonly', '');
    input.setAttribute('aria-hidden', 'true');
    input.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:1px;padding:0;border:0;opacity:0;font-size:16px;';
    document.body.append(input);
    input.focus({ preventScroll: true });
    input.select();
    input.setSelectionRange(0, value.length);
    let copied = false;
    try { copied = document.execCommand('copy') === true; } catch (_) {}
    input.remove();
    return copied;
  }

  async function copyPix(trigger) {
    if (copying || !pix) return;
    copying = true;
    lastPixButton = trigger;
    let copied = false;
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function' && window.isSecureContext) {
        try { await navigator.clipboard.writeText(pix); copied = true; } catch (_) {}
      }
      if (!copied) copied = legacyCopy(pix);
      if (copied) {
        if (manual) manual.hidden = true;
        announce('Pix copiado!');
        if (!copyLabels.has(trigger)) copyLabels.set(trigger, trigger.textContent);
        window.clearTimeout(copyTimers.get(trigger));
        trigger.textContent = 'Pix copiado!';
        trigger.classList.add('is-copied');
        copyTimers.set(trigger, window.setTimeout(() => {
          trigger.textContent = copyLabels.get(trigger);
          trigger.classList.remove('is-copied');
        }, 2400));
        trigger.focus({ preventScroll: true });
      } else if (manual && manualInput) {
        manualInput.value = pix;
        manual.hidden = false;
        manualInput.focus({ preventScroll: true });
        manualInput.select();
        manualInput.setSelectionRange(0, pix.length);
        manual.scrollIntoView({ block: 'center', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
        announce('Selecione e copie a chave Pix abaixo.');
      } else {
        announce('Não foi possível copiar automaticamente. Chave Pix: ' + pix);
      }
    } finally { copying = false; }
  }

  document.querySelectorAll('[data-pix]').forEach(trigger => {
    trigger.addEventListener('click', event => {
      event.preventDefault();
      copyPix(trigger);
    });
  });
  const closeManual = byId('pix-fechar');
  if (closeManual) closeManual.addEventListener('click', () => {
    if (manual) manual.hidden = true;
    if (lastPixButton) lastPixButton.focus({ preventScroll: true });
  });
})();
