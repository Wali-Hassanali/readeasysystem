'use strict';
const $ = id => document.getElementById(id);
const synth = window.speechSynthesis, canSpeak = !!(synth && window.SpeechSynthesisUtterance);
const KEY = 'readeasy-prefs', MIN = 14, MAX = 40, DEF = 20;
const prefs = Object.assign({theme:'light', size:DEF, rate:'1', lang:'auto'}, load());
let voices = [], token = 0, chunks = [], idx = 0, state = 'idle', simplified = '', currentUtter = null;

function load(){ try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } }
function save(){ try { localStorage.setItem(KEY, JSON.stringify(prefs)); } catch {} }
function say(msg, type){ const s = $('status'); s.textContent = msg; s.className = 'status ' + (type || ''); }
function countWords(t){ const m = t.trim().match(/\S+/g); return m ? m.length : 0; }

/* ---------- Samples ---------- */
const SAMPLES = {
 en: 'Protecting the environment is a responsibility that belongs to everyone. Trees clean the air, give shelter to animals, and keep the soil in place during heavy rain. When people throw garbage into rivers, the water becomes dirty and fish cannot survive. Simple actions, such as planting trees, saving water, and recycling plastic bottles, can make a big difference for future generations.',
 fil: 'Ang edukasyon ay mahalaga sa buhay ng bawat tao. Sa pamamagitan ng pag-aaral, natututo tayong magbasa, magsulat, at mag-isip nang mabuti. Ang mga batang nakapag-aral ay may mas malaking pagkakataong makakuha ng magandang trabaho sa hinaharap. Kaya dapat nating pahalagahan ang ating mga guro at ang bawat araw sa paaralan.',
 ceb: 'Ang pagpanguma usa ka importante nga trabaho sa atong katawhan. Ang mga mag-uuma magtanom og humay, mais, ug utanon aron aduna kitay makaon matag adlaw. Kinahanglan nila ang ulan, abono, ug maayong yuta aron motubo ang tanom. Busa angay natong dayegon ang mga mag-uuma tungod kay sila ang naghatag sa atong pagkaon.'
};

/* ---------- Counters & preview ---------- */
function updateAll(){
  const t = $('text').value;
  $('chars').textContent = t.length; $('words').textContent = countWords(t);
  const pv = $('preview'); pv.textContent = '';
  if (!t.trim()){ const p = document.createElement('p'); p.className = 'empty'; p.textContent = 'Your text will appear here. Paste or type in the box, or load a sample text to begin.'; pv.appendChild(p); return; }
  t.split(/\n\s*\n|\n/).filter(x => x.trim()).forEach(par => { const p = document.createElement('p'); p.textContent = par; pv.appendChild(p); });
}
function applyAppearance(){
  const pv = $('preview'); pv.dataset.theme = prefs.theme; pv.style.fontSize = prefs.size + 'px';
  $('theme').value = prefs.theme; $('rate').value = prefs.rate; $('lang').value = prefs.lang;
}

/* ---------- Language & voices ---------- */
function detectLang(t){
  const w = t.toLowerCase().match(/[a-zñ']+/g) || [];
  if (w.length < 5) return null;
  const sets = {fil:['ang','ng','mga','sa','ay','at','na','hindi','para','ako','ito','kaya','mahalaga','natin'], ceb:['nga','ug','kay','dili','naa','atong','usa','busa','mao','kinahanglan','sila','aron','og'], en:['the','and','of','to','is','that','in','for','are','with','can','when']};
  const score = {}; for (const k in sets) score[k] = w.filter(x => sets[k].includes(x)).length;
  const best = Object.keys(score).sort((a,b) => score[b]-score[a])[0];
  return score[best] >= 3 && score[best] > (score[Object.keys(score).sort((a,b)=>score[b]-score[a])[1]] || 0) ? best : null;
}
function effectiveLang(){ return prefs.lang !== 'auto' ? prefs.lang : (detectLang($('text').value) || null); }
function langMatches(v, lang){
  const l = v.lang.toLowerCase().replace('_','-');
  if (lang === 'fil') return l.startsWith('fil') || l.startsWith('tl');
  return l.startsWith(lang);
}
function loadVoices(){
  if (!canSpeak) return;
  voices = synth.getVoices();
  const sel = $('voice'), keep = sel.value; sel.textContent = '';
  const auto = new Option('Automatic (best match)', ''); sel.add(auto);
  voices.forEach((v, i) => sel.add(new Option(v.name + ' (' + v.lang + ')', String(i))));
  if (keep && sel.querySelector('[value="' + keep + '"]')) sel.value = keep;
  updateVoiceNote();
}
function pickVoice(){
  const chosen = $('voice').value;
  if (chosen !== '' && voices[+chosen]) return voices[+chosen];
  const lang = effectiveLang();
  if (lang){ const m = voices.find(v => langMatches(v, lang)); if (m) return m; }
  return null;
}
function updateVoiceNote(){
  const n = $('voiceNote'); const lang = effectiveLang();
  if (!canSpeak) { n.textContent = 'Speech is not supported in this browser.'; return; }
  if (!voices.length) { n.textContent = 'No speech voices are available yet. The browser default may be used.'; return; }
  const names = {en:'English', fil:'Filipino', ceb:'Cebuano', mrw:'Maranao'};
  if (lang && !voices.some(v => langMatches(v, lang))){
    n.textContent = 'No ' + names[lang] + ' voice was found on this device. You can pick any other voice, but pronunciation may be inaccurate.';
  } else if (prefs.lang === 'auto') {
    n.textContent = lang ? 'Language guessed as ' + names[lang] + ' (auto-detect is only a rough guess; choose manually if wrong).' : 'Language could not be confidently detected; using the browser default.';
  } else n.textContent = '';
}

/* ---------- Speech ---------- */
function setState(s){
  state = s; const names = {idle:'Idle', speaking:'Speaking', paused:'Paused'};
  $('state').textContent = 'State: ' + names[s];
  document.body.classList.toggle('speaking', s === 'speaking');
  const has = !!$('text').value.trim();
  $('play').disabled = !canSpeak || !has || s !== 'idle';
  $('pause').disabled = s !== 'speaking'; $('resume').disabled = s !== 'paused';
  $('stop').disabled = s === 'idle'; $('restart').disabled = !canSpeak || !has;
}
function chunkText(t){
  const parts = t.replace(/\r/g,'').match(/[^.!?\n]+[.!?]*["')\]]*\s*|\n+/g) || [t];
  const out = []; let cur = '';
  const flush = () => { if (cur.trim()) out.push(cur.trim()); cur = ''; };
  for (let p of parts){
    if (/^\n+$/.test(p)) { flush(); continue; }
    while (p.length > 220){ let cut = p.lastIndexOf(' ', 220); if (cut < 1) cut = 220; if (cur) flush(); out.push(p.slice(0, cut).trim()); p = p.slice(cut); }
    if ((cur + p).length > 220) flush();
    cur += p;
  }
  flush(); return out.filter(Boolean);
}
function cancelSpeech(){ token++; currentUtter = null; if (canSpeak) synth.cancel(); }
function startSpeech(){
  if (!canSpeak) return say('Speech is not supported in this browser. Try Chrome, Edge, or Safari.', 'err');
  const t = $('text').value;
  if (!t.trim()) return say('Please enter some text first.', 'err');
  cancelSpeech(); const id = token; chunks = chunkText(t); idx = 0;
  const v = pickVoice(), lang = effectiveLang();
  if (lang && !v && voices.length && !voices.some(x => langMatches(x, lang))) say('No matching voice for this language. Using a fallback voice; pronunciation may be inaccurate.', 'err');
  else say(t.trim().length < 15 ? 'Reading a very short text…' : 'Reading aloud…', 'ok');
  setState('speaking');
  setTimeout(() => nextChunk(id), 60);
}
function nextChunk(id){
  if (id !== token) return;
  if (idx >= chunks.length){ setState('idle'); say('Finished reading.', 'ok'); return; }
  const u = new SpeechSynthesisUtterance(chunks[idx++]); currentUtter = u;
  const v = pickVoice(), lang = effectiveLang();
  if (v){ u.voice = v; u.lang = v.lang; } else if (lang) u.lang = {en:'en-US', fil:'fil-PH', ceb:'ceb', mrw:'mrw'}[lang];
  u.rate = parseFloat(prefs.rate) || 1;
  u.onend = () => { if (id === token && currentUtter === u) nextChunk(id); };
  u.onerror = e => { if (id !== token || e.error === 'canceled' || e.error === 'interrupted') return; token++; setState('idle'); say('Speech error (' + e.error + '). Try another voice or reload the page.', 'err'); };
  synth.speak(u);
}
function pauseSpeech(){ if (state === 'speaking'){ synth.pause(); setState('paused'); say('Paused. Press Resume to continue.'); } }
function resumeSpeech(){ if (state === 'paused'){ synth.resume(); setState('speaking'); say('Resumed.', 'ok'); } }
function stopSpeech(msg){ cancelSpeech(); setState('idle'); if (msg !== false) say(msg || 'Stopped.'); }
function settingChanged(){ if (state !== 'idle'){ say('Settings changed: restarting playback from the beginning.'); startSpeech(); } }

/* ---------- Simplifier ---------- */
const WORDS = {utilize:'use',utilise:'use',commence:'start',terminate:'end',purchase:'buy',demonstrate:'show',approximately:'about',sufficient:'enough',additional:'more',assist:'help',obtain:'get',require:'need',requires:'needs',numerous:'many',endeavor:'try',consequently:'so',therefore:'so',however:'but',nevertheless:'still',subsequently:'later',previously:'before',individuals:'people',attempt:'try',facilitate:'help',beneficial:'helpful',essential:'very important',fundamental:'basic',significant:'important',construct:'build',inform:'tell',recycle:'reuse'};
function simplifyEnglish(text){
  let out = text.replace(/\b([A-Za-z]+)\b/g, (w) => { const r = WORDS[w.toLowerCase()]; if (!r || w === 'Recycle') return w; return w[0] === w[0].toUpperCase() ? r[0].toUpperCase() + r.slice(1) : r; });
  out = out.replace(/\b(?:which|who)\b/g, m => m); // keep relative pronouns untouched
  out = out.split('\n').map(line => line.replace(/[^.!?]+[.!?]*/g, s => {
    if (s.trim().split(/\s+/).length <= 22) return s;
    return s.replace(/,\s+(and|but|so)\s+(?=\w)/i, (m, c) => '. ' + c[0].toUpperCase() + c.slice(1) + ' ').replace(/;\s+/, '. ');
  })).join('\n');
  return out.replace(/\.\s+(and|but|so)\s+/g, (m, c) => '. ' + c[0].toUpperCase() + c.slice(1) + ' ').replace(/[ \t]{2,}/g, ' ');
}
function runSimplify(){
  const t = $('text').value; $('busy').hidden = false;
  setTimeout(() => {
    $('busy').hidden = true;
    if (!t.trim()) return say('Please enter some text to simplify.', 'err');
    const lang = effectiveLang();
    if (lang === 'fil' || lang === 'ceb' || lang === 'mrw') { return say('The basic simplifier only supports English. Filipino, Cebuano, and Maranao simplification needs an advanced AI service, so no changes were made.', 'err'); }
    if (!lang) return say('Could not confirm the text is English. Choose English in the language menu to simplify.', 'err');
    const out = simplifyEnglish(t);
    if (out.trim() === t.trim()) { simplified = ''; $('simpOut').value = ''; return say('No safe simplification was found. The text already looks simple enough for the basic tool.', 'err'); }
    simplified = out; $('simpOut').value = out; say('Simplified version created. Your original text is unchanged.', 'ok');
  }, 250);
}

/* ---------- Copy & download ---------- */
async function copyText(text, label){
  if (!text.trim()) return say('There is no ' + label + ' to copy.', 'err');
  try {
    if (navigator.clipboard && window.isSecureContext) await navigator.clipboard.writeText(text);
    else { const ta = document.createElement('textarea'); ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select(); const ok = document.execCommand('copy'); ta.remove(); if (!ok) throw new Error('copy failed'); }
    say(label[0].toUpperCase() + label.slice(1) + ' copied to clipboard.', 'ok');
  } catch { say('Could not copy automatically. Select the text and press Ctrl+C.', 'err'); }
}
function download(text, name, label){
  if (!text.trim()) return say('There is no ' + label + ' to download.', 'err');
  const url = URL.createObjectURL(new Blob([text], {type:'text/plain;charset=utf-8'}));
  const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000); say('Downloaded ' + name + '.', 'ok');
}

/* ---------- Events ---------- */
function onTextChanged(){ if (state !== 'idle') stopSpeech('Text changed, so playback was stopped.'); else setState('idle'); updateAll(); updateVoiceNote(); }
$('text').addEventListener('input', onTextChanged);
$('clear').addEventListener('click', () => {
  const t = $('text').value; if (!t.trim() && !simplified) return say('Nothing to clear.');
  if (t.length > 200 && !confirm('Clear all your text?')) return;
  stopSpeech(false); $('text').value = ''; simplified = ''; $('simpOut').value = ''; updateAll(); updateVoiceNote(); say('Text cleared.', 'ok');
});
$('sample').addEventListener('click', () => {
  const l = prefs.lang === 'auto' ? 'en' : prefs.lang;
  if (!SAMPLES[l]) return say('No verified Maranao sample is included yet. You can still paste or type your own Maranao text.', 'err');
  if ($('text').value.trim() && !confirm('Replace your current text with the sample?')) return;
  stopSpeech(false); $('text').value = SAMPLES[l]; simplified = ''; $('simpOut').value = ''; updateAll(); updateVoiceNote(); setState('idle');
  say('Sample text loaded (' + {en:'English',fil:'Filipino',ceb:'Cebuano',mrw:'Maranao'}[l] + ').', 'ok');
});
$('lang').addEventListener('change', e => { prefs.lang = e.target.value; save(); updateVoiceNote(); settingChanged(); });
$('voice').addEventListener('change', () => settingChanged());
$('rate').addEventListener('change', e => { prefs.rate = e.target.value; save(); settingChanged(); });
$('play').addEventListener('click', startSpeech); $('pause').addEventListener('click', pauseSpeech);
$('resume').addEventListener('click', resumeSpeech); $('stop').addEventListener('click', () => stopSpeech());
$('restart').addEventListener('click', startSpeech);
const setSize = n => { prefs.size = Math.max(MIN, Math.min(MAX, n)); save(); applyAppearance(); say('Text size: ' + prefs.size + 'px' + (prefs.size === MIN ? ' (minimum)' : prefs.size === MAX ? ' (maximum)' : '')); };
$('fMinus').addEventListener('click', () => setSize(prefs.size - 2)); $('fPlus').addEventListener('click', () => setSize(prefs.size + 2)); $('fReset').addEventListener('click', () => setSize(DEF));
$('theme').addEventListener('change', e => { prefs.theme = e.target.value; save(); applyAppearance(); });
function setFocus(on){ document.body.classList.toggle('focus', on); $('exitFocus').hidden = !on; $('focusBtn').setAttribute('aria-pressed', on); (on ? $('exitFocus') : $('focusBtn')).focus(); }
$('focusBtn').addEventListener('click', () => setFocus(!document.body.classList.contains('focus')));
$('exitFocus').addEventListener('click', () => setFocus(false));
document.addEventListener('keydown', e => { if (e.key === 'Escape'){ if (document.body.classList.contains('focus')) setFocus(false); closeMenu(); } });
$('simplify').addEventListener('click', runSimplify);
$('copyOrig').addEventListener('click', () => copyText($('text').value, 'original text'));
$('copySimp').addEventListener('click', () => copyText(simplified, 'simplified text'));
$('dlOrig').addEventListener('click', () => download($('text').value, 'readeasy-original.txt', 'original text'));
$('dlSimp').addEventListener('click', () => download(simplified, 'readeasy-simplified.txt', 'simplified text'));
$('replace').addEventListener('click', () => {
  if (!simplified.trim()) return say('Create a simplified version first.', 'err');
  if (!confirm('Replace your original text with the simplified version?')) return;
  stopSpeech(false); $('text').value = simplified; simplified = ''; $('simpOut').value = ''; updateAll(); setState('idle'); say('Original text replaced.', 'ok');
});
$('clearSimp').addEventListener('click', () => { simplified = ''; $('simpOut').value = ''; say('Simplified text cleared.'); });

/* ---------- Mobile menu ---------- */
function closeMenu(){ $('nav').classList.remove('open'); $('menuBtn').setAttribute('aria-expanded', 'false'); $('menuBtn').setAttribute('aria-label', 'Open menu'); }
$('menuBtn').addEventListener('click', () => { const o = $('nav').classList.toggle('open'); $('menuBtn').setAttribute('aria-expanded', o); $('menuBtn').setAttribute('aria-label', o ? 'Close menu' : 'Open menu'); if (o) $('nav').querySelector('a').focus(); });
$('nav').addEventListener('click', e => { if (e.target.closest('a')){ closeMenu(); } });

/* ---------- Init ---------- */
$('year').textContent = new Date().getFullYear();
if (canSpeak){ loadVoices(); synth.addEventListener ? synth.addEventListener('voiceschanged', loadVoices) : (synth.onvoiceschanged = loadVoices); }
else { say('Speech is not supported in this browser, but reading tools and the simplifier still work.', 'err'); updateVoiceNote(); }
applyAppearance(); updateAll(); setState('idle');
window.addEventListener('beforeunload', () => { if (canSpeak) synth.cancel(); });
