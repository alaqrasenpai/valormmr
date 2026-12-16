// Arabic / English. The choice is kept in localStorage; ?lang=en|ar also sets it.
// Static text in the pages uses data-i18n (inner HTML), data-i18n-ph (placeholder) and
// data-i18n-title; scripts call t(key, ...args). Dictionary values are trusted markup.
const KEY = 'valormmr.lang';

const AR = {
  title_search: 'ValorMMR — فحص الرانك والـ Hidden MMR',
  title_live: 'ValorMMR — المباراة المباشرة',
  nav_search: 'بحث عن لاعب',
  nav_live: 'مباشر',
  lang_switch: 'English',
  ph_riotid: 'الاسم#التاق  مثال: TenZ#0505',
  region_title: 'السيرفر',
  region_auto: 'تلقائي',
  btn_search: 'بحث',
  demo_banner: 'وضع تجريبي: لا يوجد مفتاح API — البيانات المعروضة وهمية. ضع <code>HENRIK_API_KEY</code> في ملف <code>.env</code> لعرض بيانات حقيقية.',
  loading: 'جاري جلب البيانات…',
  loading_slow: 'جاري تحليل آخر المباريات…',
  h_hmmr: 'تفاصيل تقدير الـ Hidden MMR',
  h_chart: 'تطوّر الـ RR (آخر المباريات)',
  h_mates: 'لعبت معهم مؤخراً (نفس الفريق)',
  h_matches: 'تاريخ المباريات',
  h_seasons: 'الرانكات السابقة (حسب الموسم)',
  legend_party: 'في البارتي معك',
  legend_premade: 'بارتي آخر (Premade)',
  legend_click: 'اضغط على أي مباراة لعرض كل اللاعبين، وعلى أي اسم لفحصه',
  legend_hidden: 'اللاعب الذي أخفى اسمه يظهر "مخفي" كما في اللعبة.',
  explain: `<h2>ما هو الـ Hidden MMR؟ وما هو متوسط اللوبي؟</h2>
      <p><b>الـ MMR (Matchmaking Rating)</b> هو رقم مخفي تحسبه Riot لكل لاعب ويمثّل مستواك "الحقيقي" في نظرها. الرانك الظاهر (مثل Gold 2 و 45 RR) ليس هو المستوى الذي يُستخدم لإيجاد المباريات — بل الـ MMR المخفي.</p>
      <ul>
        <li><b>اللوبي (Lobby):</b> نظام المطابقة يضعك مع لاعبين قريبين من الـ MMR المخفي الخاص بك. لذلك متوسط رانكات اللاعبين التسعة الآخرين في مبارياتك هو أفضل مؤشر على الـ MMR الحقيقي.</li>
        <li><b>الـ RR عند الفوز والخسارة:</b> إذا كان الـ MMR أعلى من رانكك، تكسب RR كثيراً عند الفوز (مثلاً +25) وتخسر قليلاً (−12) لأن اللعبة تريد رفعك إلى مستواك. وإذا كان أقل من رانكك يحدث العكس (+12 / −25).</li>
        <li><b>إذا كان MMR = رانكك:</b> ستكسب وتخسر تقريباً نفس المقدار (حوالي ±18 إلى ±22).</li>
      </ul>
      <p class="muted">⚠️ Riot لا تكشف الـ MMR المخفي أبداً. الرقم المعروض هنا <b>تقدير</b> مبني على متوسط رانك اللوبي (وزن 60%) وفرق الـ RR بين الفوز والخسارة (وزن 40%). كلما لعبت مباريات أكثر، زادت دقة التقدير.</p>`,
  footer: 'البيانات من <a href="https://docs.henrikdev.xyz" target="_blank" rel="noopener">HenrikDev API</a> (غير رسمي). هذا المشروع غير تابع لـ Riot Games.',

  err_bad_id: 'اكتب الاسم بالشكل الصحيح: Name#Tag',
  err_not_found: 'اللاعب غير موجود أو لم يلعب رانكد مؤخراً. تأكد من الاسم والتاق والسيرفر.',
  err_rate_limit: 'تم تجاوز حد الطلبات في الـ API. انتظر دقيقة وحاول مجدداً.',
  err_bad_key: 'مفتاح الـ API غير صالح أو منتهي.',
  err_no_key: 'الموقع بدون مفتاح API بعد، لذلك البحث متوقف مؤقتاً.',
  err_no_server: 'الموقع غير متصل بسيرفر البيانات حالياً. حاول مرة أخرى بعد دقيقة.',
  err_api_error: 'حدث خطأ أثناء جلب البيانات من الـ API.',

  ago_min: (n) => `منذ ${n} دقيقة`,
  ago_hour: (n) => `منذ ${n} ساعة`,
  ago_day: (n) => `منذ ${n} يوم`,
  level_region: (lvl, reg) => `المستوى ${lvl} · السيرفر ${reg}`,
  current_rank: 'الرانك الحالي',
  last_change: 'آخر تغيير',
  unranked_yet: 'لم يحدد بعد',
  peak_rank: 'أعلى رانك (Peak)',
  pts_vs_rank: (d) => `${d} نقطة عن رانكك`,
  conf_high: 'ثقة عالية', conf_medium: 'ثقة متوسطة', conf_low: 'ثقة منخفضة',
  est_hmmr: 'الـ Hidden MMR المقدّر',
  unknown: 'غير معروف',
  v_higher: '🔼 الـ MMR المخفي <b>أعلى</b> من رانكك الظاهر — اللعبة ترى أنك تستحق رانك أعلى، لذلك تكسب RR أكثر مما تخسر وستصعد بسرعة إن استمررت بالفوز.',
  v_lower: '🔽 الـ MMR المخفي <b>أقل</b> من رانكك الظاهر — تكسب RR قليلاً وتخسر كثيراً. تحتاج إلى سلسلة انتصارات لرفع الـ MMR قبل أن يستقر رانكك.',
  v_matched: '⚖️ الـ MMR المخفي <b>مطابق تقريباً</b> لرانكك الحالي — الكسب والخسارة في الـ RR متوازنان.',
  v_unknown: 'لا توجد بيانات كافية لتقدير الـ MMR المخفي (اللاعب غير مصنّف أو لم يلعب رانكد مؤخراً).',
  note_few: 'عدد المباريات المتاحة قليل، التقدير تقريبي.',
  note_immortal: 'في Immortal+ يعتمد الـ RR على الليدربورد، لذا التقدير أقل دقة.',
  lobby_avg_n: (n) => `متوسط رانك اللوبي (${n} مباراة)`,
  avg_win: 'متوسط الكسب عند الفوز',
  avg_loss: 'متوسط الخسارة عند الهزيمة',
  est_number: 'MMR التقديري (رقم)',
  current_short: 'الحالي',
  not_enough: 'لا توجد بيانات كافية.',
  no_matches: 'لا توجد مباريات تنافسية حديثة.',
  party_n: (n) => `بارتي ${n}`,
  lobby_title: 'متوسط رانك اللاعبين الآخرين',
  lobby: 'لوبي',
  your_team: 'فريقك',
  enemy: 'الخصم',
  in_party: 'في البارتي معك',
  other_party: 'بارتي آخر',
  no_mates: 'لم يتكرر أي لاعب معك في الفريق ضمن آخر المباريات.',
  mate_info: (g, w, pct) => `${g} مباراة معاً · ${w} فوز (${pct}%)`,
  mate_party: (n) => `في البارتي معك ${n} مرة`,
  no_seasons: 'لا يوجد تاريخ مواسم.',
  season_wr: (w, g, pct) => `${w} فوز / ${g} مباراة (${pct}%)`,
  ac_none: 'لا يوجد اسم مطابق في القائمة. اكتب الاسم كاملاً مع التاق: Name#Tag',
  ac_direct: 'بحث مباشر ↵',
  ac_recent: 'بحث سابق',

  live_explain: `<h2>كيف تعمل الصفحة المباشرة؟</h2>
      <ul>
        <li>شغّل هذا الموقع على <b>نفس الجهاز</b> الذي تلعب عليه، ثم افتح VALORANT.</li>
        <li>عند اختيار الإيجنت يظهر فريقك، وعند بداية المباراة يظهر الفريقان. الصفحة تتحدث تلقائياً كل بضع ثوانٍ.</li>
        <li>البيانات تُقرأ من Riot Client على جهازك (قراءة فقط، لا تلمس ملفات اللعبة). هذه طريقة غير رسمية من Riot، استخدمها على مسؤوليتك.</li>
      </ul>
      <p class="muted">للتجربة بدون اللعبة: <a href="live.html?demo=ingame">مثال داخل مباراة</a> · <a href="live.html?demo=pregame">مثال اختيار الإيجنت</a></p>`,
  st_no_client: ['Riot Client غير مشغّل', 'افتح VALORANT على هذا الجهاز وستظهر المباراة تلقائياً.'],
  st_not_logged_in: ['Riot Client مفتوح لكن بدون تسجيل دخول', 'سجّل الدخول وافتح VALORANT.'],
  st_no_region: ['لم يتم تحديد السيرفر', 'افتح VALORANT مرة واحدة على الأقل.'],
  st_remote: ['الصفحة المباشرة تعمل على جهازك فقط', 'الموقع على الإنترنت لا يستطيع قراءة لعبتك. شغّل ValorMMR على جهازك وافتح http://localhost:3000/live.html'],
  st_loading: ['جاري تحديث الجلسة…', ''],
  st_error: ['حدث خطأ', ''],
  st_menus: ['أنت في القائمة الرئيسية', 'ابدأ البحث عن مباراة — ستظهر البيانات عند اختيار الإيجنت.'],
  st_pregame: ['اختيار الإيجنت', 'فريقك فقط (اللعبة لا تكشف الخصم قبل بداية المباراة).'],
  st_ingame: ['داخل المباراة', 'الفريقان ظاهران.'],
  q_competitive: 'رانكد', q_unrated: 'غير مصنّف', q_custom: 'مخصص',
  your_rank: 'رانكك',
  fetching_ranks: (n) => `جاري جلب رانك ${n} لاعب…`,
  demo_suffix: ' (مثال تجريبي)',
  na: 'غير متاح',
  wr_games: (wr, g) => `${wr}% فوز · ${g} مباراة`,
  no_games_act: 'لم يلعب هذا الآكت',
  prev: 'السابق',
  hidden_name: 'مخفي (Incognito)',
  open_full: 'فتح الصفحة الكاملة',
  not_picked: 'لم يختر بعد',
  picking: 'يختار…',
  not_locked: ' (لم يثبّت)',
  level_n: (n) => `مستوى ${n}`,
  team_avg: 'متوسط الرانك',
  phase_pregame: 'اختيار الإيجنت',
  phase_live: 'مباشر',
  party: 'بارتي',
  local_down: 'السيرفر المحلي لا يستجيب — تأكد أن npm start يعمل.',
  site_down: 'الموقع غير متصل بسيرفر البيانات حالياً.',
};

const EN = {
  title_search: 'ValorMMR — Rank & Hidden MMR Checker',
  title_live: 'ValorMMR — Live Match',
  nav_search: 'Player search',
  nav_live: 'Live',
  lang_switch: 'العربية',
  ph_riotid: 'Name#Tag  e.g. TenZ#0505',
  region_title: 'Region',
  region_auto: 'Auto',
  btn_search: 'Search',
  demo_banner: 'Demo mode: no API key — the data shown is fake. Put <code>HENRIK_API_KEY</code> in <code>.env</code> to see real data.',
  loading: 'Fetching data…',
  loading_slow: 'Analyzing recent matches…',
  h_hmmr: 'Hidden MMR estimate details',
  h_chart: 'RR progression (recent matches)',
  h_mates: 'Recently played with (same team)',
  h_matches: 'Match history',
  h_seasons: 'Past ranks (by season)',
  legend_party: 'In your party',
  legend_premade: 'Another party (premade)',
  legend_click: 'Click a match to see every player, and a name to look them up',
  legend_hidden: 'Players who hid their name show as "Hidden", like in game.',
  explain: `<h2>What is hidden MMR? And what is the lobby average?</h2>
      <p><b>MMR (Matchmaking Rating)</b> is a hidden number Riot keeps for every player that represents your "real" skill in its eyes. Your visible rank (like Gold 2, 45 RR) is not what matchmaking uses — the hidden MMR is.</p>
      <ul>
        <li><b>Lobby:</b> matchmaking puts you with players close to your hidden MMR. So the average rank of the other nine players in your matches is the best indicator of your real MMR.</li>
        <li><b>RR on wins and losses:</b> if your MMR is above your rank, you gain a lot of RR on a win (e.g. +25) and lose little (−12), because the game wants to lift you to your level. If it is below your rank, the opposite happens (+12 / −25).</li>
        <li><b>If MMR = your rank:</b> you gain and lose about the same amount (around ±18 to ±22).</li>
      </ul>
      <p class="muted">⚠️ Riot never reveals hidden MMR. The number shown here is an <b>estimate</b> based on the lobby's average rank (60% weight) and the RR gap between wins and losses (40% weight). The more matches you play, the more accurate it gets.</p>`,
  footer: 'Data from <a href="https://docs.henrikdev.xyz" target="_blank" rel="noopener">HenrikDev API</a> (unofficial). This project is not affiliated with Riot Games.',

  err_bad_id: 'Enter the name in the right format: Name#Tag',
  err_not_found: "Player not found or hasn't played ranked recently. Check the name, tag and region.",
  err_rate_limit: 'Too many requests to the API. Wait a minute and try again.',
  err_bad_key: 'The API key is invalid or expired.',
  err_no_key: 'The site has no API key yet, so search is paused.',
  err_no_server: "The site can't reach its data server right now. Try again in a minute.",
  err_api_error: 'Something went wrong while fetching data from the API.',

  ago_min: (n) => `${n} min ago`,
  ago_hour: (n) => `${n} h ago`,
  ago_day: (n) => `${n} ${n === 1 ? 'day' : 'days'} ago`,
  level_region: (lvl, reg) => `Level ${lvl} · Region ${reg}`,
  current_rank: 'Current rank',
  last_change: 'last change',
  unranked_yet: 'Not ranked yet',
  peak_rank: 'Peak rank',
  pts_vs_rank: (d) => `${d} pts vs your rank`,
  conf_high: 'High confidence', conf_medium: 'Medium confidence', conf_low: 'Low confidence',
  est_hmmr: 'Estimated hidden MMR',
  unknown: 'Unknown',
  v_higher: '🔼 Your hidden MMR is <b>higher</b> than your visible rank — the game thinks you deserve a higher rank, so you gain more RR than you lose and will climb fast if you keep winning.',
  v_lower: '🔽 Your hidden MMR is <b>lower</b> than your visible rank — you gain little RR and lose a lot. You need a win streak to raise your MMR before your rank settles.',
  v_matched: '⚖️ Your hidden MMR <b>roughly matches</b> your current rank — RR gains and losses are balanced.',
  v_unknown: "Not enough data to estimate hidden MMR (the player is unranked or hasn't played ranked recently).",
  note_few: 'Few matches available, so the estimate is rough.',
  note_immortal: 'In Immortal+ RR depends on the leaderboard, so the estimate is less accurate.',
  lobby_avg_n: (n) => `Average lobby rank (${n} ${n === 1 ? 'match' : 'matches'})`,
  avg_win: 'Average gain per win',
  avg_loss: 'Average loss per defeat',
  est_number: 'Estimated MMR (number)',
  current_short: 'current',
  not_enough: 'Not enough data.',
  no_matches: 'No recent competitive matches.',
  party_n: (n) => `Party of ${n}`,
  lobby_title: 'Average rank of the other players',
  lobby: 'Lobby',
  your_team: 'Your team',
  enemy: 'Enemy',
  in_party: 'In your party',
  other_party: 'Another party',
  no_mates: 'No player was on your team more than once in recent matches.',
  mate_info: (g, w, pct) => `${g} ${g === 1 ? 'match' : 'matches'} together · ${w} ${w === 1 ? 'win' : 'wins'} (${pct}%)`,
  mate_party: (n) => `In your party ${n} ${n === 1 ? 'time' : 'times'}`,
  no_seasons: 'No season history.',
  season_wr: (w, g, pct) => `${w} W / ${g} ${g === 1 ? 'game' : 'games'} (${pct}%)`,
  ac_none: 'No matching name in the list. Type the full name with the tag: Name#Tag',
  ac_direct: 'Search directly ↵',
  ac_recent: 'Recent',

  live_explain: `<h2>How does the live page work?</h2>
      <ul>
        <li>Run this site on the <b>same PC</b> you play on, then open VALORANT.</li>
        <li>During agent select your team appears, and when the match starts both teams appear. The page refreshes itself every few seconds.</li>
        <li>Data is read from the Riot Client on your PC (read-only, it never touches game files). This is not an official Riot method; use it at your own risk.</li>
      </ul>
      <p class="muted">Try it without the game: <a href="live.html?demo=ingame">in-match example</a> · <a href="live.html?demo=pregame">agent select example</a></p>`,
  st_no_client: ['Riot Client is not running', 'Open VALORANT on this PC and the match will appear automatically.'],
  st_not_logged_in: ['Riot Client is open but not signed in', 'Sign in and open VALORANT.'],
  st_no_region: ['Region not detected', 'Open VALORANT at least once.'],
  st_remote: ['The live page only works on your own PC', "The online site can't read your game. Run ValorMMR on your PC and open http://localhost:3000/live.html"],
  st_loading: ['Refreshing session…', ''],
  st_error: ['Something went wrong', ''],
  st_menus: ["You're in the main menu", 'Start queueing — data appears at agent select.'],
  st_pregame: ['Agent select', "Your team only (the game doesn't reveal the enemy before the match starts)."],
  st_ingame: ['In match', 'Both teams are shown.'],
  q_competitive: 'Competitive', q_unrated: 'Unrated', q_custom: 'Custom',
  your_rank: 'Your rank',
  fetching_ranks: (n) => `Fetching ranks for ${n} ${n === 1 ? 'player' : 'players'}…`,
  demo_suffix: ' (demo)',
  na: 'Unavailable',
  wr_games: (wr, g) => `${wr}% WR · ${g} ${g === 1 ? 'game' : 'games'}`,
  no_games_act: 'No games this act',
  prev: 'Previous',
  hidden_name: 'Hidden (Incognito)',
  open_full: 'Open full profile',
  not_picked: 'Not picked yet',
  picking: 'Picking…',
  not_locked: ' (not locked)',
  level_n: (n) => `Level ${n}`,
  team_avg: 'Avg rank',
  phase_pregame: 'Agent select',
  phase_live: 'Live',
  party: 'Party',
  local_down: "The local server isn't responding — make sure npm start is running.",
  site_down: "The site can't reach its data server right now.",
};

const DICTS = { ar: AR, en: EN };

function pickLang() {
  const q = new URLSearchParams(location.search).get('lang');
  if (q && DICTS[q]) { try { localStorage.setItem(KEY, q); } catch {} return q; }
  try { const saved = localStorage.getItem(KEY); if (DICTS[saved]) return saved; } catch {}
  return (navigator.languages || [navigator.language || '']).some((l) => /^ar\b/i.test(l)) ? 'ar' : 'en';
}

export const lang = pickLang();

export function t(key, ...args) {
  const v = DICTS[lang][key] ?? AR[key] ?? key;
  return typeof v === 'function' ? v(...args) : v;
}

function apply() {
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
  document.querySelectorAll('[data-i18n]').forEach((el) => { el.innerHTML = t(el.dataset.i18n); });
  document.querySelectorAll('[data-i18n-ph]').forEach((el) => { el.placeholder = t(el.dataset.i18nPh); });
  document.querySelectorAll('[data-i18n-title]').forEach((el) => { el.title = t(el.dataset.i18nTitle); });
  const btn = document.getElementById('langBtn');
  if (btn) {
    btn.addEventListener('click', () => {
      try { localStorage.setItem(KEY, lang === 'ar' ? 'en' : 'ar'); } catch {}
      const u = new URL(location.href);
      u.searchParams.delete('lang');
      location.replace(u);
    });
  }
}
apply();
