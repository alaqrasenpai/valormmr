import { demoLiveState } from './shared/liveDemo.js';

const $ = (s) => document.querySelector(s);
const IS_LOCAL = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const signed = (n) => (n == null ? '' : n > 0 ? `+${n}` : `${n}`);

const demo = new URLSearchParams(location.search).get('demo');
const POLL_MS = 4000;

const STATUS = {
  no_client: ['⛔', 'Riot Client غير مشغّل', 'افتح VALORANT على هذا الجهاز وستظهر المباراة تلقائياً.', 'warn'],
  not_logged_in: ['🔒', 'Riot Client مفتوح لكن بدون تسجيل دخول', 'سجّل الدخول وافتح VALORANT.', 'warn'],
  no_region: ['🌍', 'لم يتم تحديد السيرفر', 'افتح VALORANT مرة واحدة على الأقل.', 'warn'],
  remote: ['💻', 'الصفحة المباشرة تعمل على جهازك فقط', 'الموقع على الإنترنت لا يستطيع قراءة لعبتك. شغّل ValorMMR على جهازك وافتح http://localhost:3000/live.html', 'warn'],
  loading: ['⏳', 'جاري تحديث الجلسة…', '', 'warn'],
  error: ['⚠️', 'حدث خطأ', '', 'warn'],
  menus: ['🏠', 'أنت في القائمة الرئيسية', 'ابدأ البحث عن مباراة — ستظهر البيانات عند اختيار الإيجنت.', 'ok'],
  pregame: ['🎯', 'اختيار الإيجنت', 'فريقك فقط (اللعبة لا تكشف الخصم قبل بداية المباراة).', 'ok'],
  ingame: ['⚔️', 'داخل المباراة', 'الفريقان ظاهران.', 'ok'],
};

const QUEUES = { competitive: 'رانكد', unrated: 'غير مصنّف', swiftplay: 'Swiftplay', spikerush: 'Spike Rush', deathmatch: 'Deathmatch', premier: 'Premier', hurm: 'Team Deathmatch', ggteam: 'Escalation', '': 'مخصص' };

function renderStatus(d) {
  const [icon, title, sub, cls] = STATUS[d.state] || STATUS.error;
  let extra = '';
  if (d.state === 'menus' && d.me?.rank) extra = ` · رانكك: <b>${esc(d.me.rank.name)}</b> ${d.me.rank.rr} RR`;
  if (d.pending) extra += ` · جاري جلب رانك ${d.pending} لاعب…`;
  $('#status').className = `live-status ${cls}`;
  $('#status').innerHTML = `
    <span class="st-icon">${icon}</span>
    <div><div class="st-title">${title}${d.demo ? ' (مثال تجريبي)' : ''}</div>
    <div class="st-sub">${esc(d.state === 'error' ? d.message : sub)}${extra}</div></div>`;
}

function rankBlock(p) {
  const r = p.rank;
  if (!r) return p.rankError ? '<span class="muted">غير متاح</span>' : '<span class="skeleton"></span>';
  const wr = r.games ? `${r.winRate}% فوز · ${r.games} مباراة` : 'لم يلعب هذا الآكت';
  return `
    <div class="rk">
      <div class="txt">
        <b>${esc(r.name)}</b>${r.tier >= 3 ? ` <span>${r.rr} RR</span>` : ''}
        ${r.lastChange != null ? `<span class="${r.lastChange > 0 ? 'pos' : 'neg'}" dir="ltr">${signed(r.lastChange)}</span>` : ''}
        <div class="muted">${wr}</div>
        <div class="peak">
          ${r.peak?.tier ? `<img src="${r.peak.icon}" alt="">Peak ${esc(r.peak.name)} <span dir="ltr">${esc(r.peak.season)}</span>` : ''}
        </div>
        ${r.prev ? `<div class="peak"><img src="${r.prev.icon}" alt="">السابق ${esc(r.prev.name)}</div>` : ''}
      </div>
      <img class="cur" src="${r.icon}" alt="">
    </div>`;
}

function playerRow(p) {
  const dot = p.party == null ? '<i></i>' : `<i class="pdot p${Math.min(p.party, 4)}" title="${p.party === 0 ? 'في البارتي معك' : 'بارتي'}"></i>`;
  const id = p.name ? `${p.name}#${p.tag}` : null;
  const name = p.hidden
    ? '<div class="nm hidden-name">مخفي (Incognito)</div>'
    : `<div class="nm"><a href="./?id=${encodeURIComponent(id || '')}" target="_blank" title="فتح الصفحة الكاملة">${esc(p.name ?? '…')}<small>#${esc(p.tag ?? '')}</small></a></div>`;
  return `
    <div class="lp ${p.isMe ? 'me' : ''}">
      ${dot}
      <img class="ag ${p.locked ? '' : 'picking'}" src="${p.agentIcon || ''}" alt="" title="${esc(p.agent || 'لم يختر بعد')}">
      <div class="who">
        ${name}
        <div class="sub">${esc(p.agent || 'يختار…')}${p.locked ? '' : ' (لم يثبّت)'}${p.level != null ? ` · مستوى ${p.level}` : ''}</div>
      </div>
      ${rankBlock(p)}
    </div>`;
}

function teamTitle(label, avg) {
  return `${label}${avg ? `<span class="avg">متوسط الرانك <img src="${avg.icon}" alt="">${esc(avg.name)}</span>` : ''}`;
}

function render(d) {
  renderStatus(d);
  if (d.state !== 'pregame' && d.state !== 'ingame') { $('#match').classList.add('hidden'); return; }
  $('#match').classList.remove('hidden');

  $('#matchHead').style.backgroundImage = d.mapImage ? `url(${d.mapImage})` : '';
  const vs = d.allyAvg && d.enemyAvg
    ? `<div class="vs"><img src="${d.allyAvg.icon}" alt="">${d.allyAvg.value > d.enemyAvg.value ? '>' : d.allyAvg.value < d.enemyAvg.value ? '<' : '='}<img src="${d.enemyAvg.icon}" alt=""></div>`
    : '';
  $('#matchHead').innerHTML = `
    <div><div class="mname">${esc(d.map)}</div><div class="mq">${esc(QUEUES[d.queue] ?? d.queue)} · ${esc(String(d.region).toUpperCase())}</div></div>
    ${vs}
    <span class="phase">${d.state === 'pregame' ? 'اختيار الإيجنت' : 'مباشر'}</span>`;

  const allies = d.players.filter((p) => p.team === 'ally');
  const enemies = d.players.filter((p) => p.team === 'enemy');
  $('#allyTitle').innerHTML = teamTitle('فريقك', d.allyAvg);
  $('#allyList').innerHTML = allies.map(playerRow).join('');
  $('#enemyCol').classList.toggle('hidden', !enemies.length);
  $('#enemyTitle').innerHTML = teamTitle('الخصم', d.enemyAvg);
  $('#enemyList').innerHTML = enemies.map(playerRow).join('');
}

let timer = null, stop = false;
async function poll() {
  if (demo) return render(demoLiveState(demo === 'pregame' ? 'pregame' : 'ingame'));
  if (!IS_LOCAL) return render({ state: 'remote' });
  try {
    const res = await fetch('api/live');
    const data = await res.json();
    stop = data.state === 'remote';
    render(data);
  } catch {
    render({ state: 'error', message: IS_LOCAL ? 'السيرفر المحلي لا يستجيب — تأكد أن npm start يعمل.' : 'الموقع غير متصل بسيرفر البيانات حالياً.' });
  }
  if (!demo && !stop) timer = setTimeout(poll, document.hidden ? POLL_MS * 3 : POLL_MS);
}
poll();
