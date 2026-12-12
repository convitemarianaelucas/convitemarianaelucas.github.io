(() => {
  'use strict';
  const byId = id => document.getElementById(id);
  const cfg = typeof conviteConfig === 'object' ? conviteConfig : {};
  for (const [id, url] of [['map', cfg.mapa], ['gift', cfg.presentes]]) {
    const link = byId(id);
    if (link && typeof url === 'string' && /^https?:\/\//i.test(url)) {
      link.href = url;
      link.hidden = false;
      link.rel = 'noopener noreferrer';
    }
  }

  const countdown = byId('count');
  const target = new Date(cfg.data || '2027-09-18T16:00:00-03:00').getTime();
  const fields = [['DIAS',86400], ['HORAS',3600], ['MIN',60], ['SEG',1]];
  const numbers = fields.map(([label]) => {
    const cell = document.createElement('div');
    const number = document.createElement('strong');
    const caption = document.createElement('small');
    caption.textContent = label;
    cell.append(number, caption);
    countdown.append(cell);
    return number;
  });
  countdown.setAttribute('aria-label', 'Tempo até o casamento');
  function tick() {
    if (!Number.isFinite(target)) { countdown.hidden = true; return; }
    const remaining = Math.max(0, Math.floor((target - Date.now()) / 1000));
    numbers.forEach((node, i) => {
      const amount = i === 0 ? Math.floor(remaining / 86400) : Math.floor(remaining / fields[i][1]) % (i === 1 ? 24 : 60);
      node.textContent = String(amount).padStart(2,'0');
    });
  }
  tick();
  window.setInterval(tick,1000);

  const form = byId('formulario');
  const response = byId('resposta');
  const demo = byId('demo');
  const endpoint = typeof cfg.formulario === 'string' ? cfg.formulario.trim() : '';
  demo.hidden = Boolean(endpoint);
  let payload;
  function identifier() {
    if (window.crypto && typeof window.crypto.randomUUID === 'function') return window.crypto.randomUUID();
    if (window.crypto && typeof window.crypto.getRandomValues === 'function') {
      const bytes = window.crypto.getRandomValues(new Uint8Array(16));
      bytes[6] = (bytes[6] & 15) | 64;
      bytes[8] = (bytes[8] & 63) | 128;
      const text = Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
      return [text.slice(0,8),text.slice(8,12),text.slice(12,16),text.slice(16,20),text.slice(20)].join('-');
    }
    throw new Error('Não foi possível iniciar a confirmação neste navegador.');
  }
  form.addEventListener('submit', async event => {
    event.preventDefault();
    const button = form.querySelector('button');
    const input = form.elements.namedItem('nome');
    const name = input.value.trim();
    if (button.disabled) return;
    if (!name) {
      response.textContent = 'Informe o nome conforme o convite.';
      input.focus();
      return;
    }
    if (!endpoint) {
      response.textContent = 'Simulação concluída! Nenhum dado foi enviado.';
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(),30000);
    button.disabled = true;
    input.readOnly = true;
    response.textContent = 'Registrando sua presença…';
    try {
      if (!payload || payload.nome !== name) payload = {nome:name, chave:identifier()};
      const reply = await fetch(endpoint, {
        method:'POST',
        credentials:'omit',
        signal:controller.signal,
        headers:{'Content-Type':'text/plain;charset=UTF-8'},
        body:JSON.stringify(payload)
      });
      if (!reply.ok) throw new Error('HTTP');
      const receipt = await reply.json();
      if (receipt.ok !== true || receipt.chave !== payload.chave) throw new Error('Recibo');
      form.hidden = true;
      response.textContent = 'Presença confirmada! Nos vemos dia '+(cfg.dataCurta || '18/09')+'!';
    } catch (_) {
      response.textContent = 'Não foi possível confirmar. Tente novamente.';
      button.disabled = false;
      input.readOnly = false;
    } finally { window.clearTimeout(timer); }
  });
})();
