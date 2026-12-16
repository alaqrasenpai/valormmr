import { demoLiveState } from './shared/liveDemo.js';
import { t } from './shared/i18n.js';

const $ = (s) => document.querySelector(s);
const IS_LOCAL = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const signed = (n) => (n == null ? '' : n > 0 ? `+${n}` : `${n}`);

const demo = new URLSearchParams(location.search).get('demo');
const POLL_MS = 4000;

// [icon, style] per state; the words come from i18n (st_<state>)
const STATUS = {
  no_client: ['⛔', 'warn'], not_logged_in: ['🔒', 'warn'], no_region: ['🌍', 'warn'], remote: ['💻', 'warn'],
  loading: ['⏳', 'warn'], error: ['⚠️', 'warn'], menus: ['🏠', 'ok'], pregame: ['🎯', 'ok'], ingame: ['⚔️', 'ok'],
};

const QUEUES = { competitive: 'q_competitive', unrated: 'q_unrated', swiftplay: 'Swiftplay', spikerush: 'Spike Rush', deathmatch: 'Deathmatch', premier: 'Premier', hurm: 'Team Deathmatch', ggteam: 'Escalation', '': 'q_custom' };

function renderStatus(d) {
  const state = STATUS[d.state] ? d.state : 'error';
  const [icon, cls] = STATUS[state];
  const [title, sub] = t(`st_${state}`);
  let extra = '';
  if (d.state === 'menus' && d.me?.rank) extra = ` · ${t('your_rank')}: <b>${esc(d.me.rank.name)}</b> ${d.me.rank.rr} RR`;
  if (d.pending) extra += ` · ${t('fetching_ranks', d.pending)}`;
  $('#status').className = `live-status ${cls}`;
  $('#status').innerHTML = `
    <span class="st-icon">${icon}</span>
    <div><div class="st-title">${title}${d.demo ? t('demo_suffix') : ''}</div>
    <div class="st-sub">${esc(d.state === 'error' ? d.message : sub)}${extra}</div></div>`;
}

function rankBlock(p) {
  const r = p.rank;
  if (!r) return p.rankError ? `<span class="muted">${t('na')}</span>` : '<span class="skeleton"></span>';
  const wr = r.games ? t('wr_games', r.winRate, r.games) : t('no_games_act');
  return `
    <div class="rk">
      <div class="txt">
        <b>${esc(r.name)}</b>${r.tier >= 3 ? ` <span>${r.rr} RR</span>` : ''}
        ${r.lastChange != null ? `<span class="${r.lastChange > 0 ? 'pos' : 'neg'}" dir="ltr">${signed(r.lastChange)}</span>` : ''}
        <div class="muted">${wr}</div>
        <div class="peak">
          ${r.peak?.tier ? `<img src="${r.peak.icon}" alt="">Peak ${esc(r.peak.name)} <span dir="ltr">${esc(r.peak.season)}</span>` : ''}
        </div>
        ${r.prev ? `<div class="peak"><img src="${r.prev.icon}" alt="">${t('prev')} ${esc(r.prev.name)}</div>` : ''}
      </div>
      <img class="cur" src="${r.icon}" alt="">
    </div>`;
}

function playerRow(p) {
  const dot = p.party == null ? '<i></i>' : `<i class="pdot p${Math.min(p.party, 4)}" title="${p.party === 0 ? t('in_party') : t('party')}"></i>`;
  const id = p.name ? `${p.name}#${p.tag}` : null;
  const name = p.hidden
    ? `<div class="nm hidden-name">${t('hidden_name')}</div>`
    : `<div class="nm"><a href="./?id=${encodeURIComponent(id || '')}" target="_blank" title="${t('open_full')}">${esc(p.name ?? '…')}<small>#${esc(p.tag ?? '')}</small></a></div>`;
  return `
    <div class="lp ${p.isMe ? 'me' : ''}">
      ${dot}
      <img class="ag ${p.locked ? '' : 'picking'}" src="${p.agentIcon || ''}" alt="" title="${esc(p.agent || t('not_picked'))}">
      <div class="who">
        ${name}
        <div class="sub">${esc(p.agent || t('picking'))}${p.locked ? '' : t('not_locked')}${p.level != null ? ` · ${t('level_n', p.level)}` : ''}</div>
      </div>
      ${rankBlock(p)}
    </div>`;
}

function teamTitle(label, avg) {
  return `${label}${avg ? `<span class="avg">${t('team_avg')} <img src="${avg.icon}" alt="">${esc(avg.name)}</span>` : ''}`;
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
    <div><div class="mname">${esc(d.map)}</div><div class="mq">${esc(QUEUES[d.queue] != null ? t(QUEUES[d.queue]) : d.queue)} · ${esc(String(d.region).toUpperCase())}</div></div>
    ${vs}
    <span class="phase">${d.state === 'pregame' ? t('phase_pregame') : t('phase_live')}</span>`;

  const allies = d.players.filter((p) => p.team === 'ally');
  const enemies = d.players.filter((p) => p.team === 'enemy');
  $('#allyTitle').innerHTML = teamTitle(t('your_team'), d.allyAvg);
  $('#allyList').innerHTML = allies.map(playerRow).join('');
  $('#enemyCol').classList.toggle('hidden', !enemies.length);
  $('#enemyTitle').innerHTML = teamTitle(t('enemy'), d.enemyAvg);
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
    render({ state: 'error', message: IS_LOCAL ? t('local_down') : t('site_down') });
  }
  if (!demo && !stop) timer = setTimeout(poll, document.hidden ? POLL_MS * 3 : POLL_MS);
}
poll();
