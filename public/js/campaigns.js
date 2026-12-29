// Reuse the browser's existing per-table credentials, including pre-list saves.
// No global directory, duplicate token database or keys in links/markup.
const codePattern = /^[A-Z0-9]{5}$/;
export function knownCampaigns(storage) {
  const codes = [];
  for (let i = 0; i < storage.length; i++) {
    const key = storage.key(i);
    if (key?.startsWith('tok:') && codePattern.test(key.slice(4)) && storage.getItem(key))
      codes.push(key.slice(4));
  }
  return codes;
}

export function resumeRequest(storage, code) {
  if (!codePattern.test(code)) return null;
  const token = storage.getItem('tok:' + code);
  return token ? {c:'join', code, token} : null;
}

async function summary(storage, code, request, signal) {
  const member = resumeRequest(storage, code);
  if (!member) return {code, error:'Oturum bilgisi bulunamadı.'};
  const controller = new AbortController();
  const abort = () => controller.abort();
  const timeout = setTimeout(abort, 8000);
  signal?.addEventListener('abort', abort, {once:true});
  try {
    const res = await request('/api/campaign', {
      method:'POST', signal:controller.signal, redirect:'error', cache:'no-store',
      headers:{'x-room':code, 'x-token':member.token}
    });
    if (res.status === 403) return {code, error:'Oturum geçersiz veya erişim kaldırıldı.'};
    if (res.status === 404) return {code, error:'Masa bulunamadı.'};
    const item = res.ok && await res.json();
    if (item?.code === code && typeof item.name === 'string') return item;
  } catch { /* A single offline table must not hide the other saves. */ }
  finally {
    clearTimeout(timeout);
    signal?.removeEventListener('abort', abort);
  }
  return {code, error:'Sunucuya ulaşılamadı.'};
}

export async function loadCampaigns(storage, request = fetch, signal) {
  const codes = knownCampaigns(storage), items = [];
  const worker = async () => {
    while (codes.length && !signal?.aborted)
      items.push(await summary(storage, codes.shift(), request, signal));
  };
  await Promise.all(Array.from({length:Math.min(codes.length, 3)}, worker));
  const last = storage.getItem('last');
  return items.sort((a,b) => Number(!!a.error) - Number(!!b.error) ||
    (b.savedAt || 0) - (a.savedAt || 0) ||
    Number(b.code === last) - Number(a.code === last) || a.code.localeCompare(b.code));
}

const date = new Intl.DateTimeFormat('tr-TR', {
  day:'numeric', month:'short', year:'numeric', hour:'2-digit', minute:'2-digit'
});
function card(item) {
  const row = document.createElement(item.error ? 'div' : 'button');
  row.className = 'campaignRow';
  const line = (tag, value) => {
    const el = document.createElement(tag);
    el.textContent = value;
    row.append(el);
  };
  if (item.error) {
    row.classList.add('missing');
    line('small', item.code + ' · ' + item.error);
    return row;
  }
  row.type = 'button';
  row.dataset.do = 'resume';
  row.dataset.code = item.code;
  line('small', [item.role === 'dm' ? 'DM' : 'Oyuncu', item.code,
    item.manual ? 'Elle kayıt var' : ''].filter(Boolean).join(' · '));
  line('strong', item.name || 'İsimsiz macera');
  const stage = item.phase === 'setup' ? 'Hazırlık aşaması' :
    [item.day && item.day + '. gün', item.scene, item.round && 'Savaş · ' + item.round + '. tur']
      .filter(Boolean).join(' · ') || 'Oyun sürüyor';
  line('span', stage);
  line('small', item.savedAt ? date.format(item.savedAt) : 'Kayıt tarihi bilinmiyor');
  return row;
}

let pending;
export function cancelCampaigns() { pending?.abort(); }
export async function showCampaigns(form, storage, request = fetch) {
  cancelCampaigns();
  pending = new AbortController();
  const {signal} = pending;
  form.innerHTML = '<h2 tabindex="-1">Devam Et</h2>' +
    '<p>Bir kampanya seç. Masa son otomatik kayıttan açılır.</p>' +
    '<div class="campaignList" aria-live="polite">Kayıtlar aranıyor…</div>' +
    '<p class="mut sml">Yalnızca bu tarayıcıda katıldığın masalar görünür.</p>' +
    '<button class="btn" data-do="backLobby">Geri dön</button>';
  form.querySelector('h2').focus();
  const list = form.querySelector('.campaignList');
  const items = await loadCampaigns(storage, request, signal);
  if (signal.aborted) return;
  if (!items.length) {
    list.textContent = 'Henüz kayıt yok. Yeni bir masa kur veya oda koduyla bir masaya katıl.';
    return;
  }
  list.replaceChildren(...items.map(card));
  if (items.some(item => item.error)) {
    const retry = document.createElement('button');
    retry.className = 'btn';
    retry.dataset.do = 'campaigns';
    retry.textContent = 'Yeniden dene';
    list.append(retry);
  }
}
