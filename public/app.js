import { lookupPlayer } from './shared/lookup.js';
import { suggestNames, rememberPlayers } from './shared/names.js';
import { API_BASE } from './shared/config.js';

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ICON = (t) => `https://media.valorant-api.com/competitivetiers/03621f52-342b-cf4e-4f86-9350a49c6d04/${t || 0}/smallicon.png`;
const TIERS = ['Unrated', '', '', 'Iron 1', 'Iron 2', 'Iron 3', 'Bronze 1', 'Bronze 2', 'Bronze 3', 'Silver 1', 'Silver 2', 'Silver 3',
  'Gold 1', 'Gold 2', 'Gold 3', 'Platinum 1', 'Platinum 2', 'Platinum 3', 'Diamond 1', 'Diamond 2', 'Diamond 3',
  'Ascendant 1', 'Ascendant 2', 'Ascendant 3', 'Immortal 1', 'Immortal 2', 'Immortal 3', 'Radiant'];

const ERRORS = {
  bad_id: 'اكتب الاسم بالشكل الصحيح: Name#Tag',
  not_found: 'اللاعب غير موجود أو لم يلعب رانكد مؤخراً. تأكد من الاسم والتاق والسيرفر.',
  rate_limit: 'تم تجاوز حد الطلبات في الـ API. انتظر دقيقة وحاول مجدداً.',
  bad_key: 'مفتاح الـ API غير صالح أو منتهي.',
  no_key: 'الموقع بدون مفتاح API بعد، لذلك البحث متوقف مؤقتاً.',
  no_server: 'الموقع غير متصل بسيرفر البيانات حالياً. حاول مرة أخرى بعد دقيقة.',
  api_error: 'حدث خطأ أثناء جلب البيانات من الـ API.',
};

const signed = (n) => (n == null ? '—' : n > 0 ? `+${n}` : `${n}`);
const cls = (n) => (n > 0 ? 'pos' : n < 0 ? 'neg' : '');
function timeAgo(iso) {
  if (!iso) return '';
  const s = (Date.now() - new Date(iso)) / 1000;
  if (s < 3600) return `منذ ${Math.max(1, Math.round(s / 60))} دقيقة`;
  if (s < 86400) return `منذ ${Math.round(s / 3600)} ساعة`;
  return `منذ ${Math.round(s / 86400)} يوم`;
}

// hasKey=false -> sample data (local server without a key); request failed -> site offline
const statusP = fetch(`${API_BASE}/api/status`).then((r) => r.json()).catch(() => ({ offline: true }));

async function search(id, region) {
  $('#msg').classList.add('hidden');
  $('#result').classList.add('hidden');
  $('#loading').classList.remove('hidden');
  $('#loadingText').textContent = 'جاري جلب البيانات…';
  const slow = setTimeout(() => { $('#loadingText').textContent = 'جاري تحليل آخر المباريات…'; }, 4000);
  try {
    const [name, tag] = id.split('#').map((s) => s?.trim());
    if (!name || !tag) throw Object.assign(new Error(), { code: 'bad_id' });
    const status = await statusP;
    if (status.offline) throw Object.assign(new Error(), { code: 'no_server' });
    const demo = new URLSearchParams(location.search).get('demo') === '1' || !status.hasKey;
    const data = await lookupPlayer(name, tag, region, demo);
    render(data);
    history.replaceState(null, '', `?${new URLSearchParams({ id, region })}`);
    if (!data.demo) {
      addRecent({ name: data.account.name, tag: data.account.tag, tier: data.current.tier });
      rememberPlayers([{ ...data.account, tier: data.current.tier }, ...data.matches.flatMap((m) => m.players.filter((p) => !p.isMe))]);
    }
  } catch (e) {
    if (!e.code) console.error(e);
    $('#msg').textContent = ERRORS[e.code] || ERRORS.api_error;
    $('#msg').classList.remove('hidden');
  } finally {
    clearTimeout(slow);
    $('#loading').classList.add('hidden');
  }
}

function render(d) {
  $('#demoBanner').classList.toggle('hidden', !d.demo);
  const a = d.account;
  $('#player').style.backgroundImage = a.card ? `url(${a.card})` : '';
  $('#player').innerHTML = `
    ${a.cardSmall ? `<img src="${esc(a.cardSmall)}" alt="">` : ''}
    <div>
      <div class="pname">${esc(a.name)} <small>#${esc(a.tag)}</small></div>
      <div class="meta">المستوى ${esc(a.level)} · السيرفر ${esc(String(a.region).toUpperCase())}</div>
    </div>`;

  const c = d.current;
  $('#cardCurrent').innerHTML = `
    <img src="${c.icon}" alt="">
    <div><div class="label">الرانك الحالي</div>
      <div class="value">${esc(c.name)}</div>
      <div class="sub">${c.tier >= 3 ? `${c.rr} RR · آخر تغيير <span class="${cls(c.lastChange)}">${signed(c.lastChange)}</span>` : 'لم يحدد بعد'}</div></div>`;

  const p = d.peak;
  $('#cardPeak').innerHTML = `
    <img src="${p.icon}" alt="">
    <div><div class="label">أعلى رانك (Peak)</div>
      <div class="value">${esc(p.name)}</div>
      <div class="sub" dir="ltr" style="text-align:right">${esc(String(p.season).toUpperCase())}</div></div>`;

  renderHidden(d.hiddenMmr, c);
  renderChart(d.history);
  renderMatches(d.matches);
  renderTeammates(d.teammates || []);
  renderSeasons(d.seasons);
  $('#result').classList.remove('hidden');
}

function renderHidden(h, c) {
  const diffTxt = h.diff == null ? '' : `${signed(h.diff)} نقطة عن رانكك`;
  const conf = { high: 'ثقة عالية', medium: 'ثقة متوسطة', low: 'ثقة منخفضة' }[h.confidence];
  $('#cardHidden').innerHTML = `
    <img src="${h.estimateIcon}" alt="">
    <div><div class="label">الـ Hidden MMR المقدّر</div>
      <div class="value">${h.estimateElo == null ? 'غير معروف' : esc(h.estimateName)}</div>
      <div class="sub"><span class="${cls(h.diff)}">${diffTxt}</span> · ${conf}</div></div>`;

  const verdicts = {
    higher: `🔼 الـ MMR المخفي <b>أعلى</b> من رانكك الظاهر — اللعبة ترى أنك تستحق رانك أعلى، لذلك تكسب RR أكثر مما تخسر وستصعد بسرعة إن استمررت بالفوز.`,
    lower: `🔽 الـ MMR المخفي <b>أقل</b> من رانكك الظاهر — تكسب RR قليلاً وتخسر كثيراً. تحتاج إلى سلسلة انتصارات لرفع الـ MMR قبل أن يستقر رانكك.`,
    matched: `⚖️ الـ MMR المخفي <b>مطابق تقريباً</b> لرانكك الحالي — الكسب والخسارة في الـ RR متوازنان.`,
    unknown: `لا توجد بيانات كافية لتقدير الـ MMR المخفي (اللاعب غير مصنّف أو لم يلعب رانكد مؤخراً).`,
  };
  const notes = [];
  if (h.notes.includes('few_matches')) notes.push('عدد المباريات المتاحة قليل، التقدير تقريبي.');
  if (h.notes.includes('immortal_plus')) notes.push('في Immortal+ يعتمد الـ RR على الليدربورد، لذا التقدير أقل دقة.');

  $('#hmmrDetails').innerHTML = `
    <div class="stat"><div class="k">متوسط رانك اللوبي (${h.lobbyMatches} مباراة)</div>
      <div class="v">${h.lobbyName ? `<img src="${h.lobbyIcon}" alt="">${esc(h.lobbyName)}` : '—'}</div></div>
    <div class="stat"><div class="k">متوسط الكسب عند الفوز</div><div class="v pos" dir="ltr" style="justify-content:flex-end">${h.avgWinRR == null ? '—' : '+' + h.avgWinRR}</div></div>
    <div class="stat"><div class="k">متوسط الخسارة عند الهزيمة</div><div class="v neg" dir="ltr" style="justify-content:flex-end">${h.avgLossRR == null ? '—' : '-' + h.avgLossRR}</div></div>
    <div class="stat"><div class="k">MMR التقديري (رقم)</div><div class="v">${h.estimateElo ?? '—'} <small class="muted">/ الحالي ${h.currentElo ?? '—'}</small></div></div>
    <div class="verdict ${h.verdict}">${verdicts[h.verdict]}${notes.length ? `<br><small class="muted">${notes.join(' ')}</small>` : ''}</div>`;
}

function renderChart(history) {
  const pts = history.filter((h) => h.elo != null).slice(0, 30).reverse();
  if (pts.length < 2) { $('#chart').innerHTML = '<div class="empty">لا توجد بيانات كافية.</div>'; return; }
  const W = 1000, H = 220, P = 34;
  const elos = pts.map((p) => p.elo);
  let min = Math.floor((Math.min(...elos) - 20) / 100) * 100;
  let max = Math.ceil((Math.max(...elos) + 20) / 100) * 100;
  if (max - min < 200) max = min + 200;
  const x = (i) => P + 60 + (i * (W - 2 * P - 60)) / (pts.length - 1);
  const y = (e) => H - P - ((e - min) / (max - min)) * (H - 2 * P);

  let grid = '';
  for (let e = min; e <= max; e += 100) {
    const tier = Math.floor(e / 100) + 3;
    grid += `<line x1="${P + 50}" x2="${W - P}" y1="${y(e)}" y2="${y(e)}" stroke="#2a3a4a" stroke-dasharray="4 4"/>`;
    if (e < max) grid += `<image href="${ICON(tier)}" x="${P - 6}" y="${y(e + 50) - 14}" width="28" height="28"><title>${TIERS[tier] || ''}</title></image>`;
  }
  const line = pts.map((p, i) => `${x(i)},${y(p.elo)}`).join(' ');
  const dots = pts.map((p, i) => `<circle cx="${x(i)}" cy="${y(p.elo)}" r="5" fill="${p.change > 0 ? '#3fd28f' : p.change < 0 ? '#ff4655' : '#a0a7b0'}">
      <title>${esc(p.tierName)} ${p.rr}RR (${signed(p.change)}) — ${esc(p.map)}</title></circle>`).join('');
  $('#chart').innerHTML = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" style="direction:ltr">
    ${grid}<polyline points="${line}" fill="none" stroke="#ff4655" stroke-width="2.5"/>${dots}</svg>`;
}

function renderMatches(matches) {
  if (!matches.length) { $('#matches').innerHTML = '<div class="muted">لا توجد مباريات تنافسية حديثة.</div>'; return; }
  $('#matches').innerHTML = matches.map((m) => {
    const team = (t) => m.players.filter((p) => p.team === t).map((p) => `
      <div class="pl ${p.isMe ? 'me' : ''}">
        ${partyDot(p.party)}
        <img src="${p.agentIcon || ''}" alt="" title="${esc(p.agent)}">
        <img src="${p.tierIcon}" alt="" title="${esc(p.tierName)}">
        <span class="n" ${p.isMe ? '' : `data-id="${esc(p.name)}#${esc(p.tag)}"`}>${esc(p.name)}<small>#${esc(p.tag)}</small></span>
        <span>${p.k}/${p.d}/${p.a}</span><span>${p.acs}</span>
      </div>`).join('');
    const allies = m.players.filter((p) => p.team === 'ally' && !p.isMe);
    const strip = allies.map((p) => `
      <span class="chip ${p.party === 0 ? 'party' : ''}" data-id="${esc(p.name)}#${esc(p.tag)}" title="${esc(p.name)}#${esc(p.tag)} · ${esc(p.agent)} · ${esc(p.tierName)}">
        <img src="${p.agentIcon || ''}" alt=""><span class="nm">${esc(p.name)}</span><img src="${p.tierIcon}" alt="">
      </span>`).join('');
    const partyTxt = m.partySize > 1 ? `<span class="party-badge">بارتي ${m.partySize}</span>` : '';
    return `
    <div class="match ${m.result}">
      <div class="row">
        <img class="agent" src="${m.agentIcon || ''}" alt="" title="${esc(m.agent)}">
        <div><div class="map">${esc(m.map)}</div><div class="date">${timeAgo(m.date)} · ${esc(m.agent || '')}${partyTxt}</div></div>
        <div class="score">${esc(m.score)}</div>
        <div class="kda">${m.kills}/${m.deaths}/${m.assists}<small>ACS ${m.acs} · HS ${m.hsPct}%</small></div>
        <div class="lobby" title="متوسط رانك اللاعبين الآخرين"><img src="${m.lobbyAvgIcon}" alt="">
          <div>لوبي: ${esc(m.lobbyAvgName)}<br><small class="muted">فريقك ${esc(m.teamAvgName)} · الخصم ${esc(m.enemyAvgName)}</small></div></div>
        <div class="rr ${cls(m.rrChange)}">${m.rrChange == null ? '—' : signed(m.rrChange)}</div>
        <div class="chev">▾</div>
      </div>
      <div class="strip"><span class="lbl">فريقك:</span>${strip}</div>
      <div class="detail"><div class="teams">
        <div class="team ally"><h4>فريقك</h4>${team('ally')}</div>
        <div class="team enemy"><h4>الخصم</h4>${team('enemy')}</div>
      </div></div>
    </div>`;
  }).join('');
}

const partyDot = (idx) => (idx == null ? '<i></i>' : `<i class="pdot p${Math.min(idx, 4)}" title="${idx === 0 ? 'في البارتي معك' : 'بارتي آخر'}"></i>`);

function renderTeammates(list) {
  if (!list.length) { $('#teammates').innerHTML = '<div class="muted">لم يتكرر أي لاعب معك في الفريق ضمن آخر المباريات.</div>'; return; }
  $('#teammates').innerHTML = list.map((t) => `
    <div class="mate ${t.party ? 'party' : ''}" data-id="${esc(t.name)}#${esc(t.tag)}">
      <img src="${t.tierIcon}" alt="" title="${esc(t.tierName)}">
      <div>
        <div class="nm">${esc(t.name)}<small>#${esc(t.tag)}</small></div>
        <div class="info">${t.games} مباراة معاً · ${t.wins} فوز (${Math.round((t.wins / t.games) * 100)}%)${t.topAgent ? ` · ${esc(t.topAgent)}` : ''}</div>
        ${t.party ? `<div class="info" style="color:var(--gold)">في البارتي معك ${t.party} مرة</div>` : ''}
      </div>
    </div>`).join('');
}

function renderSeasons(seasons) {
  if (!seasons.length) { $('#seasons').innerHTML = '<div class="muted">لا يوجد تاريخ مواسم.</div>'; return; }
  $('#seasons').innerHTML = seasons.map((s) => `
    <div class="season">
      <div class="s">${esc(s.season)}</div>
      <img src="${s.icon}" alt="">
      <div class="t">${esc(s.name)}</div>
      <div class="wr">${s.games ? `${s.wins} فوز / ${s.games} مباراة (${Math.round((s.wins / s.games) * 100)}%)` : ''}</div>
    </div>`).join('');
}

// Click any player name / chip / teammate card -> search that player
document.addEventListener('click', (e) => {
  const target = e.target.closest('[data-id]');
  if (target && !target.closest('#acList')) {
    e.stopPropagation();
    $('#riotId').value = target.dataset.id;
    window.scrollTo({ top: 0, behavior: 'smooth' });
    search(target.dataset.id, $('#region').value);
    return;
  }
  const row = e.target.closest('.match .row');
  if (row) row.parentElement.classList.toggle('open');
});

$('#search').addEventListener('submit', (e) => {
  e.preventDefault();
  closeAc();
  search($('#riotId').value.trim(), $('#region').value);
});

/* ---------------- Autocomplete ----------------
 * Sources: (1) this browser's recent searches, (2) the name index (see shared/names.js),
 * (3) a "search directly" row once a full Name#Tag is typed, for players in neither.
 */
const RECENT_KEY = 'valormmr.recent';
const getRecent = () => { try { return JSON.parse(localStorage.getItem(RECENT_KEY)) || []; } catch { return []; } };
function addRecent(p) {
  const id = `${p.name}#${p.tag}`.toLowerCase();
  const list = [p, ...getRecent().filter((x) => `${x.name}#${x.tag}`.toLowerCase() !== id)].slice(0, 15);
  localStorage.setItem(RECENT_KEY, JSON.stringify(list));
}

const input = $('#riotId');
const acList = $('#acList');
let acItems = [], acActive = -1, acTimer = null, acSeq = 0;

function highlight(text, q) {
  const i = text.toLowerCase().indexOf(q.toLowerCase());
  if (!q || i < 0) return esc(text);
  return esc(text.slice(0, i)) + '<b>' + esc(text.slice(i, i + q.length)) + '</b>' + esc(text.slice(i + q.length));
}

function closeAc() {
  clearTimeout(acTimer);
  acSeq++; // drop any answer still on its way, so the list does not reopen
  acList.classList.add('hidden');
  input.setAttribute('aria-expanded', 'false');
  acActive = -1;
}

function showAc(items, q) {
  acItems = items;
  acActive = -1;
  if (!items.length) {
    if (!q) return closeAc();
    acList.innerHTML = '<div class="ac-hint">لا يوجد اسم مطابق في القائمة. اكتب الاسم كاملاً مع التاق: Name#Tag</div>';
  } else acList.innerHTML = items.map((p, i) => `
    <li role="option" data-i="${i}">
      <img src="${ICON(p.tier)}" alt="">
      <span>${highlight(p.name, q.split('#')[0].trim())}<span class="t">#${esc(p.tag)}</span></span>
      <span class="src">${p.direct ? 'بحث مباشر ↵' : p.recent ? 'بحث سابق' : TIERS[p.tier] || ''}</span>
    </li>`).join('');
  acList.classList.remove('hidden');
  input.setAttribute('aria-expanded', 'true');
}

async function updateAc() {
  const q = input.value.trim();
  const seq = ++acSeq;
  const ql = q.toLowerCase();
  const recent = getRecent()
    .filter((p) => !ql || `${p.name}#${p.tag}`.toLowerCase().includes(ql))
    .map((p) => ({ ...p, recent: true }));
  if (!q) return showAc(recent, q);
  try {
    const server = await suggestNames(q);
    if (seq !== acSeq) return; // a newer keystroke won
    const seen = new Set(recent.map((p) => `${p.name}#${p.tag}`.toLowerCase()));
    const merged = [...recent, ...server.filter((p) => !seen.has(`${p.name}#${p.tag}`.toLowerCase()))];
    const [name, tag] = q.split('#').map((x) => x.trim());
    if (name && tag?.length >= 3 && !merged.some((p) => `${p.name}#${p.tag}`.toLowerCase() === `${name}#${tag}`.toLowerCase())) {
      merged.unshift({ name, tag, tier: 0, direct: true });
    }
    showAc(merged, q);
  } catch { if (seq === acSeq) showAc(recent, q); }
}

function pickAc(i) {
  const p = acItems[i];
  if (!p) return;
  input.value = `${p.name}#${p.tag}`;
  closeAc();
  search(input.value, $('#region').value);
}

function moveAc(dir) {
  const lis = acList.querySelectorAll('li');
  if (!lis.length) return;
  acActive = (acActive + dir + lis.length) % lis.length;
  lis.forEach((li, i) => li.classList.toggle('active', i === acActive));
  lis[acActive].scrollIntoView({ block: 'nearest' });
}

input.addEventListener('input', () => { clearTimeout(acTimer); acTimer = setTimeout(updateAc, 120); });
input.addEventListener('focus', updateAc);
input.addEventListener('keydown', (e) => {
  if (acList.classList.contains('hidden')) return;
  if (e.key === 'ArrowDown') { e.preventDefault(); moveAc(1); }
  else if (e.key === 'ArrowUp') { e.preventDefault(); moveAc(-1); }
  else if (e.key === 'Enter' && acActive >= 0) { e.preventDefault(); pickAc(acActive); }
  else if (e.key === 'Escape') closeAc();
  else if (e.key === 'Tab' && acItems.length) {
    // Tab completes the first / highlighted suggestion without searching
    e.preventDefault();
    const p = acItems[Math.max(acActive, 0)];
    input.value = `${p.name}#${p.tag}`;
    closeAc();
  }
});
acList.addEventListener('mousedown', (e) => {
  const li = e.target.closest('li');
  if (li) { e.preventDefault(); pickAc(Number(li.dataset.i)); }
});
input.addEventListener('blur', () => setTimeout(closeAc, 100));

// init
statusP.then((s) => $('#demoBanner').classList.toggle('hidden', s.hasKey !== false));
const q = new URLSearchParams(location.search);
if (q.get('id')) {
  $('#riotId').value = q.get('id');
  $('#region').value = q.get('region') || '';
  search(q.get('id'), q.get('region') || '');
}
