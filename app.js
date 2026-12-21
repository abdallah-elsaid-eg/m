var CFG = { url:'https://lnujoonifbclwmbozpra.supabase.co', key:'sb_publishable_uXVj2yy1XdKo9UaucNTLSA_nPo3IYza' };
var sb = window.supabase.createClient(CFG.url, CFG.key, { auth:{ persistSession:true, autoRefreshToken:true, detectSessionInUrl:true, flowType:'implicit', storage: window.localStorage } });

var ME_ID = '19309b4c-a449-4f16-841a-7e91f6b90d06';
var HER_ID = 'cbd44376-cdf9-4a0a-ac0c-2a88c06d3706';
var NAMES = {}; NAMES[ME_ID] = 'عبدالله'; NAMES[HER_ID] = 'منة';

var session = null, me = null, posts = [], loves = [], comments = [], msgs = [], memories = [];
var profiles = {}, avatars = {}, profTarget = null;
var postImages = [], editingPost = null, replyTo = null, pendingChatImage = null;
var chatOpen = false, seenTick = null;

function $(id){ return document.getElementById(id); }
function esc(t){ return String(t==null?'':t).replace(/[&<>"']/g, function(c){ return ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]; }); }
function isMe(uid){ return uid === ME_ID; }
function nameOf(uid){ var p = profiles[uid]; if(p && p.display_name) return p.display_name; return NAMES[uid] || 'حد'; }
function avatarHtml(uid, cls){
  var u = avatars[uid];
  var c = 'av ' + (cls || avClass(uid));
  if(u) return '<div class="' + c + '"><img src="' + esc(u) + '" alt="صورة ' + esc(nameOf(uid)) + '"></div>';
  return '<div class="' + c + '">' + initial(uid) + '</div>';
}
function initial(uid){ return nameOf(uid).charAt(0); }
function avClass(uid){ return isMe(uid) ? 'me' : 'her'; }

/* ---------- الوقت النسبي ---------- */
function arNum(n){
  var d = '٠١٢٣٤٥٦٧٨٩';
  return String(n).split('').map(function(c){ return /[0-9]/.test(c) ? d[+c] : c; }).join('');
}

var AR_MONTHS = ['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];
function arDate(iso){
  var d = new Date(iso);
  if(isNaN(d.getTime())) return '';
  return arNum(d.getDate()) + ' ' + AR_MONTHS[d.getMonth()] + ' ' + arNum(d.getFullYear());
}
function arDayMonth(iso){
  var d = new Date(iso);
  if(isNaN(d.getTime())) return '';
  return arNum(d.getDate()) + ' ' + AR_MONTHS[d.getMonth()];
}
function relTime(iso){
  if(!iso) return '';
  var t = new Date(iso).getTime(), d = Date.now() - t;
  var m = Math.floor(d/60000);
  if(m < 1) return 'دلوقتي';
  if(m === 1) return 'من دقيقة';
  if(m === 2) return 'من دقيقتين';
  if(m <= 10) return 'من ' + arNum(m) + ' دقايق';
  if(m < 60) return 'من ' + arNum(m) + ' دقيقة';
  var h = Math.floor(m/60);
  if(h === 1) return 'من ساعة';
  if(h === 2) return 'من ساعتين';
  if(h <= 10) return 'من ' + arNum(h) + ' ساعات';
  if(h < 24) return 'من ' + arNum(h) + ' ساعة';
  var days = Math.floor(h/24);
  if(days === 1) return 'امبارح';
  if(days === 2) return 'من يومين';
  if(days <= 10) return 'من ' + arNum(days) + ' أيام';
  if(days < 30) return 'من ' + arNum(days) + ' يوم';
  return arDate(iso);
}
function clock(iso){
  var d = new Date(iso);
  var h = d.getHours(), m = d.getMinutes();
  var ap = h < 12 ? 'ص' : 'م';
  var hh = h % 12; if(hh === 0) hh = 12;
  return arNum(hh) + ':' + arNum(m < 10 ? '0' + m : m) + ' ' + ap;
}
function refreshTimes(){
  document.querySelectorAll('[data-rel]').forEach(function(el){
    var iso = el.getAttribute('data-rel');
    el.textContent = relTime(iso);
  });
  paintSeen();
}

/* ---------- ارتفاع الهيدر وثيم النظام ---------- */
(function(){
  var hdr = document.querySelector('header.top');
  function hdrH(){
    if(!hdr) return;
    document.documentElement.style.setProperty('--hdr-h', hdr.offsetHeight + 'px');
  }
  hdrH();
  window.addEventListener('resize', hdrH);
  window.addEventListener('orientationchange', function(){ setTimeout(hdrH, 120); });
  if(window.ResizeObserver && hdr) new ResizeObserver(hdrH).observe(hdr);
  var mq = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
  function themeColor(){
    var c = (mq && mq.matches) ? '#151213' : '#f4f1ee';
    var ms = document.querySelectorAll('meta[name="theme-color"]');
    for(var i = 0; i < ms.length; i++) ms[i].setAttribute('content', c);
  }
  themeColor();
  if(mq && mq.addEventListener) mq.addEventListener('change', themeColor);
})();

/* ---------- الدخول ---------- */
$('loginBtn').addEventListener('click', async function(){
  var btn = this, email = $('loginEmail').value.trim(), pass = $('loginPass').value, err = $('loginErr');
  err.textContent = '';
  if(!email || !pass){ err.textContent = 'اكتب الإيميل و كلمة السر'; return; }
  btn.disabled = true;
  var res = await sb.auth.signInWithPassword({ email: email, password: pass });
  btn.disabled = false;
  if(res.error){ err.textContent = 'الإيميل أو كلمة السر غلط'; return; }
  session = res.data.session;
  $('loginPass').value = '';
  document.body.classList.remove('gate-open');
  await boot();
});

var recoveryMode = false;

async function sendResetLink(){
  var err = $('loginErr'), email = $('loginEmail').value.trim();
  err.style.color = '';
  err.textContent = '';
  if(!email){ err.textContent = 'اكتب الإيميل الأول'; $('loginEmail').focus(); return; }
  var btn = $('forgotBtn');
  btn.disabled = true;
  try{
    var r = await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname });
    if(r.error) throw r.error;
    err.style.color = '#2e7d4f';
    err.textContent = 'بعتنالك لينك على ' + email + ' — افتحه واكتب باسورد جديد. لو مش لاقيه بص في السبام.';
  }catch(e){
    err.style.color = '';
    err.textContent = 'مش قدرت أبعت اللينك: ' + (e.message || e);
  }
  btn.disabled = false;
}

function openResetBox(){
  recoveryMode = true;
  $('resetBox').hidden = false;
  $('loginBtn').hidden = true;
  $('forgotBtn').hidden = true;
  $('loginErr').textContent = 'اكتب كلمة السر الجديدة';
  $('resetPass').focus();
}

async function saveNewPassword(){
  var err = $('loginErr'), p1 = $('resetPass').value, p2 = $('resetPass2').value;
  if(p1.length < 6){ err.textContent = 'كلمة السر ٦ حروف على الأقل'; return; }
  if(p1 !== p2){ err.textContent = 'الكلمتين مش زي بعض'; return; }
  try{
    var r = await sb.auth.updateUser({ password: p1 });
    if(r.error) throw r.error;
    err.textContent = 'اتحفظت ✓ — ادخل بيها من دلوقتي';
    $('resetBox').hidden = true;
    $('loginBtn').hidden = false;
    $('forgotBtn').hidden = false;
    $('loginPass').value = '';
    var s2 = await sb.auth.getSession();
    if(s2.data && s2.data.session) await startApp(s2.data.session);
  }catch(e){ err.textContent = 'مش قدرت أحفظ: ' + (e.message || e); }
}

function sayError(msg, e){
  try{ if(e) console.error(msg, e); }catch(_e){}
  try{ alert(msg); }catch(_e){}
}
/* ٢٤٨: رسالة فشل الرفع تقول السبب الحقيقي واللي يتعمل */
function uploadErrorText(e){
  var s = (e && (e.status || e.statusCode)) || 0;
  var m = String((e && (e.message || e.error_description || e.details)) || e || '');
  var why;
  try{ if(navigator.onLine === false) why = 'النت واقف — وصّل النت وجرّب تاني'; }catch(_e){}
  if(!why){
    if(/Failed to fetch|NetworkError|net::|Load failed|ERR_INTERNET/i.test(m)) why = 'النت قطع في نص الرفع — اتأكد من الشبكة وجرّب تاني';
    else if(s === 401 || s === 403 || /jwt|unauthor|forbidden|permission/i.test(m)) why = 'الجلسة انتهت — اعمل خروج ودخول تاني وبعدها ارفع';
    else if(s === 413 || /too large|payload too|exceeded the maximum/i.test(m)) why = 'الملف كبير أوي على الرفع — جرّب صورة أصغر';
    else if(s === 429) why = 'رفعت كتير بسرعة — استنى دقيقة وجرّب تاني';
    else if(s >= 500) why = 'السيرفر مش متاح دلوقتي — جرّب بعد شوية';
    else if(/quota|storage limit|no space/i.test(m)) why = 'مساحة التخزين خلصت — امسح صور قديمة وجرّب';
    else if(/timeout|aborted|ECONNRESET/i.test(m)) why = 'الرفع خد وقت طويل واتقطع — جرّب تاني';
    else if(s) why = 'كود ' + s + ' — جرّب تاني';
    else why = (m || 'سبب مش معروف') + (/جرّب|حاول/.test(m) ? '' : ' — جرّب تاني');
  }
  /* البادئة «فشل الرفع» ثابتة عشان زرار «جرّب الباقي تاني» (٦٤) يفضل يظهر */
  return 'فشل الرفع — ' + why;
}
window.uploadErrorText = uploadErrorText;

function on(id, ev, fn){ var el = $(id); if(el) el.addEventListener(ev, fn); }
function showLoadFail(failed){
  var box = $('feed');
  if(!box) return;
  var old = box.querySelector('.load-fail');
  if(old) old.remove();
  var el = document.createElement('div');
  el.className = 'empty load-fail';
  var AR = {Memories:'الذكريات', Posts:'البوستات', Loves:'الإعجابات', Comments:'التعليقات', Messages:'الرسائل', PostImages:'الصور', Profiles:'الحسابات'};
  var names = failed.map(function(f){ return AR[f] || f; });
  el.innerHTML = 'فيه حاجة مش راضية تحمّل (' + names.join(' · ') + ').<br>جرّب تاني، ولو فضلت كده اقفل الموقع وافتحه.';
  var b = document.createElement('button');
  b.id = 'feedRetry'; b.type = 'button'; b.className = 'retry-btn'; b.textContent = 'جرّب تاني';
  b.addEventListener('click', function(){ location.reload(); });
  el.appendChild(b);
  box.insertBefore(el, box.firstChild);
}
async function boot(){
  me = session.user.id;
  NAMES[me] = isMe(me) ? 'عبدالله' : 'منة';
  var hdr = $('hdrAv');
  if(hdr) hdr.textContent = initial(me);
  var other = isMe(me) ? HER_ID : ME_ID;
  loadChatLook();
  var first = [loadProfiles, loadMemories, loadPosts, loadLoves, loadComments, loadMessages, loadPostImages];
  var res = await Promise.allSettled(first.map(function(fn){
    try{ return Promise.resolve(fn()); }catch(e){ return Promise.reject(e); }
  }));
  var failed = [];
  res.forEach(function(r, i){ if(r.status === 'rejected') failed.push(first[i].name.replace('load','')); });
  try{ await hydrateImages(); }catch(e){}
  try{ await hydrateAvatars(); }catch(e){}
  paintStaticAvatars();
  paintStats(); paintDailyQ();
  [chLoad, xoLoad, c4Load, dmLoad, domLoad, bgLoad, otLoad].forEach(function(fn){
    try{ var r = fn(); if(r && r.catch) r.catch(function(){}); }catch(e){}
  });
  renderFeed();
  if(failed.length) showLoadFail(failed);
  renderChat(); refreshTimes();
  paintStats(); paintOnThisDay(); paintDailyQ();
  hydrateSigned();
  subscribe();
  if(seenTick) clearInterval(seenTick);
  seenTick = setInterval(refreshTimes, 30000);
  hideSplash();
}

/* ---------- تحميل ---------- */
async function loadMemories(){
  var r = await sb.from('memories').select('*').order('created_at', { ascending:false }).limit(200);
  memories = r.data || [];
}
async function loadPosts(){
  var r = await sb.from('posts').select('*').order('created_at', { ascending:false }).limit(200);
  var rows = r.data || [];
  /* ٤٥: إجابات سؤال النهاردة بتتخزن كبوستات متعلّمة — بتتشال من الحيط خالص */
  window.qAnswers = rows.filter(function(p){ return p && /^#qday:/.test(p.body || ''); });
  posts = rows.filter(function(p){ return !(p && /^#qday:/.test(p.body || '')); });
}
async function loadLoves(){
  var r = await sb.from('post_loves').select('*');
  loves = r.data || [];
}
async function loadPostImages(){
  var r = await sb.from('post_images').select('*').order('position', { ascending:true });
  postImages = r.data || [];
}
async function loadComments(){
  var r = await sb.from('post_comments').select('*').order('created_at', { ascending:true });
  comments = r.data || [];
}
var MSG_LIMIT = 50, msgsHasMore = false;
async function loadMessages(){
  var r = await sb.from('messages').select('*').order('created_at', { ascending:false }).limit(MSG_LIMIT);
  var rows = r.data || [];
  msgsHasMore = rows.length >= MSG_LIMIT;
  msgs = rows.slice().reverse();
}
async function loadOlderMsgs(){
  if(!msgs.length) return;
  var b = $('chatBody');
  var before = b ? b.scrollHeight : 0, top = b ? b.scrollTop : 0;
  var btn = $('loadOld');
  if(btn){ btn.disabled = true; btn.textContent = 'بحمّل…'; }
  var r = await sb.from('messages').select('*').lt('created_at', msgs[0].created_at)
            .order('created_at', { ascending:false }).limit(MSG_LIMIT);
  var rows = r.data || [];
  msgsHasMore = rows.length >= MSG_LIMIT;
  msgs = rows.slice().reverse().concat(msgs);
  renderChat(false);
  if(b) b.scrollTop = top + (b.scrollHeight - before);
}

/* ---------- الريفلكشن ---------- */
function lovesFor(pid){ return loves.filter(function(l){ return l.post_id === pid; }); }
function commentsFor(pid){ return comments.filter(function(c){ return c.post_id === pid; }); }

var popLove = null;
function paintToTop(){
  var b = $('toTop');
  if(!b) return;
  b.classList.toggle('on', (window.scrollY || 0) > 600);
}
window.addEventListener('scroll', paintToTop, { passive:true });
document.addEventListener('DOMContentLoaded', function(){
  var b = $('toTop');
  if(b) b.addEventListener('click', function(){ try{ window.scrollTo({ top:0, behavior:'smooth' }); }catch(e){ window.scrollTo(0,0); } });
  paintToTop();
});

async function toggleLove(pid){
  var mine = loves.find(function(l){ return l.post_id === pid && l.user_id === me; });
  if(mine){
    loves = loves.filter(function(l){ return l !== mine; });
    renderFeed();
    await sb.from('post_loves').delete().eq('post_id', pid).eq('user_id', me);
  } else {
    var row = { post_id:pid, user_id:me };
    loves.push(row);
    popLove = pid;
    renderFeed();
    var r = await sb.from('post_loves').insert(row);
    if(r.error){ loves = loves.filter(function(l){ return l !== row; }); renderFeed(); }
  }
}

async function addComment(pid, input){
  var body = input.value.trim();
  if(!body) return;
  input.value = '';
  var row = { post_id:pid, author:me, body:body, created_at:new Date().toISOString(), id:'tmp-' + Date.now() };
  comments.push(row);
  renderFeed();
  var r = await sb.from('post_comments').insert({ post_id:pid, author:me, body:body }).select().maybeSingle();
  if(r.error){ comments = comments.filter(function(c){ return c !== row; }); renderFeed(); }
  else if(r.data){ row.id = r.data.id; }
}

/* ٥٦: تعديل التعليق من نفس مكانه */
var editingComment = null;
async function saveComment(cid){
  var ta = $('ceditArea'); if(!ta) return;
  var body = ta.value.trim();
  var c = comments.find(function(x){ return String(x.id) === String(cid); });
  if(!c || c.author !== me) return;
  if(!body){ editingComment = null; renderFeed(); return; }
  var old = c.body;
  c.body = body; editingComment = null; renderFeed();
  var r = await sb.from('post_comments').update({ body:body }).eq('id', cid);
  if(r.error){ c.body = old; renderFeed(); sayError('مش قدرت أعدّل التعليق — جرّب تاني', r.error); }
}

/* ٢٩: حذف التعليق لصاحبه */
function deleteComment(cid){
  var c = comments.find(function(x){ return String(x.id) === String(cid); });
  if(!c || c.author !== me) return;
  askConfirm('متأكد إنك عايز تحذف التعليق؟', function(){ doDeleteComment(cid); });
}

async function doDeleteComment(cid){
  var before = comments.slice();
  comments = comments.filter(function(x){ return String(x.id) !== String(cid); });
  renderFeed();
  var r = await sb.from('post_comments').delete().eq('id', cid);
  if(r.error){ comments = before; renderFeed(); sayError('مش قدرت أحذف التعليق — جرّب تاني', r.error); }
}

async function editPost(pid){
  var ta = $('editArea');
  if(!ta) return;
  var body = ta.value.trim();
  var r = await sb.from('posts').update({ body:body, edited_at:new Date().toISOString() }).eq('id', pid);
  if(r.error){ sayError('مش قدرت أعدّل — جرّب تاني', r.error); return; }
  var p = posts.find(function(x){ return x.id === pid; });
  if(p){ p.body = body; p.edited_at = new Date().toISOString(); }
  editingPost = null;
  renderFeed();
}

function askConfirm(text, onYes, yesLabel){
  $('confirmText').textContent = text;
  $('confirmYes').textContent = yesLabel || 'احذف';
  $('confirmBox').classList.add('on');
  $('confirmYes').onclick = function(){ $('confirmBox').classList.remove('on'); onYes(); };
  $('confirmNo').onclick = function(){ $('confirmBox').classList.remove('on'); };
}

async function deletePost(pid){
  askConfirm('متأكد إنك عايز تحذف البوست؟ الحذف نهائي.', function(){ doDeletePost(pid); });
}

async function doDeletePost(pid){
  var r = await sb.from('posts').delete().eq('id', pid);
  if(r.error){ sayError('مش قدرت أحذف — جرّب تاني', r.error); return; }
  posts = posts.filter(function(x){ return x.id !== pid; });
  postImages = postImages.filter(function(x){ return x.post_id !== pid; });
  comments = comments.filter(function(x){ return x.post_id !== pid; });
  loves = loves.filter(function(x){ return x.post_id !== pid; });
  renderFeed();
}

/* ---------- الرسم ---------- */
function memoryCard(m){
  var media = '';
  if(m.kind === 'video' && m.storage_path){
    media = '<div class="media"><video controls playsinline src="' + esc(mediaUrl(m)) + '"></video></div>';
  } else if(m.storage_path){
    media = '<div class="media"><img loading="lazy" class="blurup" onload="this.classList.add(\'ok\')" src="' + esc(mediaUrl(m)) + '" alt="' + esc(String(m.caption || m.body || ('ذكرى من ' + nameOf(m.owner))).slice(0, 90)) + '"></div>';
  }
  var cap = m.caption || m.body || '';
  var when = m.taken_on ? m.taken_on : m.created_at;
  return '<div class="card">' +
    '<div class="post-head">' + avatarHtml(m.owner) +
      '<div><div class="who">' + esc(nameOf(m.owner)) + '</div><div class="when">' + esc(relTime(when)) + '</div></div></div>' +
    media + (cap ? '<div class="cap">' + emoEsc(cap) + '</div>' : '') + '</div>';
}
function mediaUrl(m){
  if(m.storage_backend === 'b2') return signedCache[m.storage_path] || '';
  var p = sb.storage.from('photos').getPublicUrl(m.storage_path);
  return p.data ? p.data.publicUrl : '';
}

async function downloadImage(u, btn){
  var was = btn.textContent;
  try{
    btn.textContent = '…';
    var r = await fetch(u);
    if(!r.ok) throw new Error('fetch ' + r.status);
    var bl = await r.blob();
    var a = document.createElement('a');
    a.href = URL.createObjectURL(bl);
    a.download = 'memory-' + Date.now() + '.jpg';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function(){ try{ URL.revokeObjectURL(a.href); }catch(e){} }, 5000);
    btn.textContent = '✓';
  }catch(e){
    btn.textContent = '✕';
    try{ window.open(u, '_blank'); }catch(err){}
  }
  setTimeout(function(){ btn.textContent = was || '⤓'; }, 1600);
}
function postAlt(p){
  var t = String((p && p.body) || '').replace(/\s+/g, ' ').trim();
  if(t.length > 90) t = t.slice(0, 90).trim() + '…';
  return t || ('صورة من بوست ' + nameOf(p.author));
}
/* ٥٨: علامة «فيه الاتنين» — في المتصفح بس (قرار 2026-12-21) */
function bothList(){ try{ var a = JSON.parse(localStorage.getItem('m_both') || '[]'); return Array.isArray(a) ? a : []; }catch(e){ return []; } }
function bothMarked(id){ return bothList().indexOf(String(id)) !== -1; }
function bothToggle(id){
  var a = bothList(), i = a.indexOf(String(id)), now;
  if(i === -1){ a.push(String(id)); now = true; } else { a.splice(i, 1); now = false; }
  try{ localStorage.setItem('m_both', JSON.stringify(a)); }catch(e){}
  return now;
}

function postImagesHtml(p){
  var imgs = postImages.filter(function(i){ return i.post_id === p.id; });
  if(!imgs.length) return '';
  var cls = imgs.length === 1 ? 'one' : (imgs.length === 2 ? 'two' : 'many');
  return '<div class="imgs ' + cls + '">' + imgs.map(function(i){
    var pm = parsePath(i.path);
    var u = signedCache[i.path] || signedCache[pm.key];
    if(isVidPath(pm.key)){
      if(!u) return '<div class="imgph"></div>';
      var stl = pm.meta.f ? ' style="filter:' + vfilterCss(pm.meta.f) + '"' : '';
      return '<video class="pvid" controls playsinline preload="metadata" src="' + esc(u) + '" data-s="' + (pm.meta.s || '') + '" data-e="' + (pm.meta.e || '') + '"' + stl + '></video>';
    }
    var alt = postAlt(p);
    var m = pm.meta || {}, css = '';
    var thumbUrl = (m.t && signedCache[m.t]) ? signedCache[m.t] : null;
    if(!u && !thumbUrl) return '<div class="imgph"></div>';
    if(m.f) css += vfilterCss(m.f);
    if(m.b || m.c || m.s || m.w) css += ' brightness(' + (m.b || 1) + ') contrast(' + (m.c || 1) + ') saturate(' + (m.s || 1) + ') sepia(' + (m.w || 0) + ')';
    var fstl = css ? ' style="filter:' + css.trim() + '"' : '';
    var srcAttr = thumbUrl ? (' src="' + esc(thumbUrl) + '"' + (u ? ' data-full="' + esc(u) + '"' : '')) : (' src="' + esc(u) + '"');
    return '<div class="imgwrap"><img loading="lazy" class="blurup" onload="this.classList.add(\'ok\')"' + fstl + srcAttr + ' alt="' + esc(alt) + '">' +
      '<button class="imgbtn" type="button" data-dl="' + esc(u) + '" aria-label="نزّل الصورة الأصلية">⤓</button></div>';
  }).join('') + '</div>';
}

/* ٥٢: وسوم #زي_كده قابلة للفلترة */
function tagify(html){
  try{
    return String(html || '').replace(/(^|[\s(\u060C،.])#([\p{L}\p{N}_]{2,30})/gu, function(m, pre, tag){
      return pre + '<button class="htag" type="button" data-tag="' + esc(tag) + '">#' + esc(tag) + '</button>';
    });
  }catch(e){ return html; }
}
window.tagify = tagify;

function postCard(p){
  var ls = lovesFor(p.id), cs = commentsFor(p.id);
  var mine = ls.some(function(l){ return l.user_id === me; });
  var isMine = (p.author === me);
  var counts = '<div class="counts">' +
      '<span>' + (ls.length ? '❤️ ' + arNum(ls.length) + ' لاڤ' : '') + '</span>' +
      '<span>' + (cs.length ? arNum(cs.length) + ' تعليق' : 'بدون تعليقات') + '</span>' +
    '</div>';
  var cmts = cs.map(function(c){
    /* ٢٩: صاحب التعليق بس هو اللي يقدر يحذفه · ٥٦: والتعديل من نفس المكان */
    var mineC = (c.author === me && c.id);
    if(mineC && editingComment === String(c.id)){
      return '<div class="cmt editing">' + avatarHtml(c.author, avClass(c.author) + ' small') +
        '<div class="bubble cedit"><b>' + esc(nameOf(c.author)) + '</b>' +
        '<textarea id="ceditArea" class="cedit-in" rows="2">' + esc(c.body) + '</textarea>' +
        '<div class="cedit-bar"><button class="act" type="button" data-csave="' + esc(c.id) + '">حفظ</button>' +
        '<button class="act" type="button" data-ccancel="1">إلغاء</button></div></div></div>';
    }
    var cd = mineC ? '<button class="cdel" type="button" data-cdel="' + esc(c.id) + '" aria-label="احذف تعليقي">×</button>' +
      '<button class="cedit-btn" type="button" data-cedit="' + esc(c.id) + '" aria-label="عدّل تعليقي">✎</button>' : '';
    return '<div class="cmt">' + avatarHtml(c.author, avClass(c.author) + ' small') +
      '<div class="bubble">' + cd + '<b>' + esc(nameOf(c.author)) + '</b>' + emoEsc(c.body) + '</div></div>';
  }).join('');
  var ownerActions = isMine ? '<div class="post-mine">' +
      '<button data-edit="' + esc(p.id) + '" type="button">تعديل</button>' +
      '<button data-del="' + esc(p.id) + '" type="button">حذف</button></div>' : '';
  var bodyBlock;
  if(editingPost === p.id){
    bodyBlock = '<textarea class="edit-area" id="editArea">' + esc(p.body) + '</textarea>' +
      '<div class="bar"><button class="act" data-saveedit="' + esc(p.id) + '" type="button">حفظ</button>' +
      '<button class="act" data-canceledit="1" type="button">إلغاء</button></div>';
  } else {
    bodyBlock = '<div class="body">' + tagify(emoEsc(p.body)) + '</div>';
  }
  /* ٢٨٩: توقيع بلون مختلف لكل واحد — كلاس باسم صاحب البوست */
  return '<div class="card ' + (isMine ? 'by-me' : 'by-her') + '" data-post="' + esc(p.id) + '">' +
    '<div class="post-head">' + avatarHtml(p.author) +
      '<div><div class="who">' + esc(nameOf(p.author)) + '</div>' +
      '<div class="when"><span data-rel="' + esc(p.created_at) + '">' + esc(relTime(p.created_at)) + '</span>' +
      (p.edited_at ? ' · اتعدّل' : '') + '</div></div>' + ownerActions + '</div>' +
    bodyBlock + postImagesHtml(p) + counts +
    '<div class="bar">' +
      '<button class="act ' + (mine?'loved':'') + (popLove === p.id ? ' pop' : '') + '" data-love="' + esc(p.id) + '">' + (mine?'❤️':'🤍') + ' لاڤ</button>' +
      '<button class="act" data-cfocus="' + esc(p.id) + '">تعليق</button>' +
      '<button class="act both' + (bothMarked(p.id) ? ' on' : '') + '" data-both="' + esc(p.id) + '" type="button">' + (bothMarked(p.id) ? '✓ فيه الاتنين' : 'فيه الاتنين') + '</button>' +
    '</div>' +
    '<div class="cmts">' + cmts +
      '<div class="cmt-in">' + avatarHtml(me, avClass(me) + ' small') +
      '<input data-cinput="' + esc(p.id) + '" placeholder="اكتب تعليق…"></div>' +
    '</div></div>';
}

var feedOrder = 'new';
try{ feedOrder = localStorage.getItem('m_feed_order_v1') || 'new'; }catch(e){}
function paintSortBtn(){
  var b = $('feedSortBtn');
  if(!b) return;
  b.textContent = feedOrder === 'new' ? 'الأحدث ⌄' : 'الأقدم ⌃';
  b.setAttribute('aria-label', feedOrder === 'new' ? 'الترتيب: الأحدث الأول' : 'الترتيب: الأقدم الأول');
}

function coupleCard(){
  var list = (posts || []).filter(function(p){ return p && p.created_at; });
  if(!list.length) return '';
  var first = list.reduce(function(a, b){ return new Date(a.created_at) < new Date(b.created_at) ? a : b; });
  var days = Math.max(1, Math.round((Date.now() - new Date(first.created_at).getTime()) / 86400000));
  return '<div class="card couple">' +
    '<div class="couple-av">' + avatarHtml(ME_ID) + avatarHtml(HER_ID) + '</div>' +
    '<div class="couple-txt"><b>إحنا الاتنين</b><span>مع بعض من ' + arDate(first.created_at) + '</span></div>' +
    '<div class="couple-days">' + arNum(days) + '<i>يوم</i></div>' +
  '</div>';
}
/* ٥٠: كارت المناسبات — عيد الميلاد وذكرى أول يوم */
function occasionCard(now){
  now = now || new Date();
  var m = now.getMonth() + 1, d = now.getDate(), parts = [];
  if(m === 9 && d === 6){
    parts.push('<div class="occ occ-bday"><span class="occ-ico">🎂</span><div class="occ-tx"><b>كل سنة وإنت طيب يا عبدالله</b><span>النهاردة عيد ميلادك</span></div></div>');
  }
  var list = (posts || []).filter(function(p){ return p && p.created_at; });
  if(list.length){
    var first = list.reduce(function(a,b){ return new Date(a.created_at) < new Date(b.created_at) ? a : b; });
    var f = new Date(first.created_at);
    /* ٢٨١: احتفال كل ١٠٠ يوم */
    var days = Math.floor((now.getTime() - f.getTime()) / 86400000) + 1;
    if(days > 0 && days % 100 === 0){
      parts.push('<div class="occ occ-mile"><span class="occ-ico">🎉</span><div class="occ-tx"><b>' + arNum(days) + ' يوم مع بعض</b><span>عقبال ١٠٠ كمان</span></div></div>');
    }
    if((f.getMonth() + 1) === m && f.getDate() === d){
      var yrs = now.getFullYear() - f.getFullYear();
      if(yrs > 0){
        parts.push('<div class="occ occ-anniv"><span class="occ-ico">❤</span><div class="occ-tx"><b>ذكرى أول يوم لينا</b><span>' + arNum(yrs) + (yrs === 1 ? ' سنة' : ' سنين') + ' مع بعض</span></div></div>');
      }
    }
  }
  if(!parts.length) return '';
  return '<div class="card occ-card">' + parts.join('') + '</div>';
}
window.__occasionCard = occasionCard;

function renderFeed(){
  var items = [];
  var q = (typeof feedQuery === 'string' ? feedQuery : '').trim().toLowerCase();
  function hit(txt){ return !q || String(txt || '').toLowerCase().indexOf(q) >= 0; }
  var dq = (typeof window.dateQuery === 'function') ? window.dateQuery(feedQuery) : null;
  function dateHit(iso){
    if(!dq) return true;
    var d = new Date(iso);
    if(dq.y && d.getFullYear() !== dq.y) return false;
    if(dq.m && (d.getMonth() + 1) !== dq.m) return false;
    return true;
  }
  posts.forEach(function(p){
    if(dq){ if(!dateHit(p.created_at)) return; }
    else if(q && !hit(p.body) && !hit(nameOf(p.author))) return;
    items.push({ t:new Date(p.created_at).getTime(), html:postCard(p) });
  });
  memories.forEach(function(m){
    if(dq){ if(!dateHit(m.taken_on || m.created_at)) return; }
    else if(q && !hit(m.caption)) return;
    var t = new Date(m.taken_on || m.created_at).getTime();
    items.push({ t:t, html:memoryCard(m) });
  });
  items.sort(function(a,b){ return feedOrder === 'old' ? (a.t - b.t) : (b.t - a.t); });
  paintSortBtn();
  var top = (!q && !dq) ? (occasionCard() + coupleCard()) : '';
  if(items.length){
    $('feed').innerHTML = top + items.map(function(i){ return i.html; }).join('');
  } else if(top){
    $('feed').innerHTML = top + '<div class="empty">لسه مفيش حاجة هنا — اكتب أول بوست فوق.</div>';
  } else {
    $('feed').innerHTML = q
      ? '<div class="empty">مفيش نتايج عن «' + esc(feedQuery.trim()) + '» — جرّب كلمة تانية أو امسح البحث.</div>'
      : '<div class="empty">لسه مفيش حاجة هنا — اكتب أول بوست فوق.</div>';
  }
  paintStats(); paintOnThisDay(); paintDailyQ();
  popLove = null;
}

/* ---------- الشات ---------- */
function msgById(id){ return msgs.find(function(x){ return x.id === id; }); }

var chatRendered = false;
function dayKey(iso){ var d = new Date(iso); return d.getFullYear() + '-' + d.getMonth() + '-' + d.getDate(); }
function dayLabel(iso){
  var d = new Date(iso), now = new Date();
  var a = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  var b = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  var diff = Math.round((a - b) / 86400000);
  if(diff === 0) return 'النهاردة';
  if(diff === 1) return 'امبارح';
  var wd = ['الأحد','الاتنين','التلات','الأربع','الخميس','الجمعة','السبت'][d.getDay()];
  if(diff < 7) return wd;
  /* ١٠٢: رسالة من سنة تانية لازم تقول السنة — كان بيطلع «الأحد ١٦ نوفمبر» بس */
  if(d.getFullYear() !== now.getFullYear()) return wd + ' ' + arDayMonth(iso) + ' ' + arNum(d.getFullYear());
  return wd + ' ' + arDayMonth(iso);
}
function renderChat(forceBottom){
  var body = $('chatBody');
  var near = !!forceBottom || !chatRendered || !chatOpen || (body.scrollHeight - body.scrollTop - body.clientHeight) < 90;
  var lastDay = null, lastSender = null, html = '';
  msgs.forEach(function(m){
    var dk = dayKey(m.created_at);
    if(dk !== lastDay){
      html += '<div class="daysep">' + dayLabel(m.created_at) + '</div>';
      lastDay = dk; lastSender = null;
    }
    var mine = m.sender === me;
    var tick = mine ? '<span class="tick">' + (m.read_at ? '✓✓' : '✓') + '</span>' : '';
    var q = '';
    if(m.reply_to){
      var o = msgById(m.reply_to);
      if(o) q = '<div class="quote">' + esc(nameOf(o.sender)) + ': ' + emoEsc((o.body || 'صورة').slice(0, 45)) + '</div>';
    }
    var img = (m.image_path && signedCache[m.image_path]) ? '<img class="chatimg" src="' + esc(signedCache[m.image_path]) + '" alt="">' : '';
    var grp = (lastSender === m.sender) ? ' grp' : '';
    html += '<div class="msg ' + (mine ? 'mine' : 'hers') + grp + '" data-msg="' + esc(m.id) + '" data-at="' + esc(m.created_at) + '">' + q +
      (m.body ? emoEsc(m.body) : '') + img +
      '<div class="meta"><span class="tm">' + clock(m.created_at) + '</span>' + tick +
      '<button class="re" data-reply="' + esc(m.id) + '" type="button">رد</button></div></div>';
    lastSender = m.sender;
  });
  var older = msgsHasMore ? '<button class="load-old" id="loadOld" type="button">حمّل الأقدم</button>' : '';
  body.innerHTML = older + (html || '<div class="empty">لسه مفيش كلام بينكوا — أول رسالة بتكسر الجو.<br>'+
      '<button type="button" class="first-msg" data-firstmsg="وحشتني ❤️">قولّها: وحشتني ❤️</button></div>');
  /* ١٩٣: حركة خفيفة على آخر رسالة لما توصل جديدة */
  (function(){
    var all = body.querySelectorAll('.msg');
    var lastEl = all.length ? all[all.length - 1] : null;
    if(!lastEl) return;
    var mid = lastEl.getAttribute('data-msg');
    if(mid && mid !== lastMsgSeen){ lastEl.classList.add('msg-in'); lastMsgSeen = mid; }
  })();
  if(near) body.scrollTop = body.scrollHeight;
  /* الصور بتوصل بعد الرسم فبتزحّط المحتوى — نثبّت على الآخر طالما إحنا تحت */
  if(near) Array.prototype.forEach.call(body.querySelectorAll('img'), function(im){
    im.addEventListener('load', function(){ body.scrollTop = body.scrollHeight; });
  });
  chatRendered = true;
  paintSeen();
  paintBadge();
  if(!document.querySelector('.gchat')) buildGameChats(); else paintGameChat();
}
function chatToBottom(){
  var b = $('chatBody');
  if(!b) return;
  b.scrollTop = b.scrollHeight;
}

/* ---------- شريط الرسالة + صندوق الإرسال فوق كل لعبة ---------- */
var GAME_KEYS = ['chess','xo','c4','dm','dom','bg','ot'];
function gchatHtml(){
  return '<div class="gchat">' +
    '<div class="gchat-msg"><div class="av her" data-gcav>م</div>' +
      '<div class="gchat-tx"><div class="gchat-nm" data-gcnm>—</div><div class="gchat-bd" data-gcbd>لسه مفيش رسايل…</div></div>' +
      '<div class="gchat-tm" data-gctm></div></div>' +
    '<div class="gchat-in"><input data-gcin type="text" placeholder="اكتب رسالة…" autocomplete="off" enterkeyhint="send">' +
      '<button class="send" data-gcsend type="button" aria-label="ابعت">➤</button></div>' +
  '</div>';
}
function buildGameChats(){
  GAME_KEYS.forEach(function(k){
    var p = $(k + 'Panel');
    if(!p || p.querySelector('.gchat')) return;
    p.insertAdjacentHTML('afterbegin', gchatHtml());
  });
  paintGameChat();
}
function lastMsg(){
  var best = null, bt = -Infinity;
  msgs.forEach(function(m){
    var t = new Date(m.created_at).getTime();
    if(t >= bt){ bt = t; best = m; }
  });
  return best;
}
function paintGameChat(){
  var m = lastMsg();
  Array.prototype.forEach.call(document.querySelectorAll('.gchat'), function(g){
    var av = g.querySelector('[data-gcav]'), nm = g.querySelector('[data-gcnm]');
    var bd = g.querySelector('[data-gcbd]'), tm = g.querySelector('[data-gctm]');
    if(!m){ nm.textContent = '—'; bd.textContent = 'لسه مفيش رسايل…'; tm.textContent = ''; av.className = 'av her'; av.textContent = 'م'; return; }
    nm.textContent = nameOf(m.sender);
    bd.textContent = m.body ? m.body : (m.image_path ? '📷 صورة' : '');
    tm.textContent = clock(m.created_at);
    av.className = 'av ' + avClass(m.sender);
    av.innerHTML = avatars[m.sender] ? '<img src="' + esc(avatars[m.sender]) + '" alt="">' : initial(m.sender);
  });
}
async function gchatSend(inp){
  if(!inp) return;
  var body = (inp.value || '').trim();
  if(!body || !me) return;
  inp.value = '';
  try{
    var r = await sb.from('messages').insert({ sender:me, body:body }).select().maybeSingle();
    if(r.error) throw r.error;
    if(r.data){ msgs.push(r.data); renderChat(); }
  }catch(e){
    inp.value = body;
    sayError('مش قدرت أبعت — جرّب تاني', e);
  }
}
function paintSeen(){
  var other = isMe(me) ? HER_ID : ME_ID;
  var last = null;
  for(var i = msgs.length - 1; i >= 0; i--){ if(msgs[i].sender === other){ last = msgs[i]; break; } }
  if(!last){ $('herSeen').textContent = 'مفيش رسايل لسه'; return; }
  $('herSeen').textContent = last.read_at ? ('آخر ظهور ' + relTime(last.read_at)) : ('آخر رسالة ' + relTime(last.created_at));
}
function paintBadge(){ return; }
async function sendMsg(forcedBody){
  var inp = $('chatInput'), body = (typeof forcedBody === 'string' ? forcedBody : inp.value).trim();
  if(!body && !pendingChatImage) return;
  var payload = { sender:me, body:body };
  if(replyTo) payload.reply_to = replyTo;
  var keep = pendingChatImage;
  pendingChatImage = null;
  try{
    if(keep) payload.image_path = await uploadImage(keep);
    var r = await sb.from('messages').insert(payload).select().maybeSingle();
    if(r.error) throw r.error;
    inp.value = '';
    if(r.data){ msgs.push(r.data); renderChat(); }
    clearReply();
  }catch(e){
    inp.value = body;
    pendingChatImage = keep;
    sayError('مش قدرت أبعت — جرّب تاني', e);
  }
}

function setReply(mid){
  replyTo = mid;
  var o = msgById(mid);
  $('replyText').textContent = 'بترد على ' + (o ? nameOf(o.sender) : '') + ': ' + (o ? (o.body || 'صورة').slice(0, 40) : '');
  $('replyBar').classList.add('on');
}
function clearReply(){
  replyTo = null;
  $('replyBar').classList.remove('on');
  $('replyText').textContent = '';
}
async function markRead(){
  var other = isMe(me) ? HER_ID : ME_ID;
  var unread = msgs.filter(function(m){ return m.sender === other && !m.read_at; });
  if(!unread.length) return;
  var now = new Date().toISOString();
  unread.forEach(function(m){ m.read_at = now; });
  renderChat();
  await sb.from('messages').update({ read_at:now }).is('read_at', null).eq('sender', other);
}


/* ---------- شاشة التحميل ---------- */
function hideSplash(){
  var s = document.getElementById('splash');
  if(!s || s.classList.contains('out')) return;
  s.classList.add('out');
  setTimeout(function(){ if(s && s.parentNode) s.parentNode.removeChild(s); }, 520);
}
setTimeout(hideSplash, 4500);

/* ---------- تنقل موحّد: تابات تحت + تاريخ + سكرول لكل تاب ---------- */
var TAB_NAME = {tabFeed:'feed', tabChat:'chat', tabGames:'games', tabChess:'games', tabXo:'games',
                tabC4:'games', tabDm:'games', tabDom:'games', tabBg:'games', tabOt:'games'};
var TAB_HASH = {feed:'wall', chat:'chat', games:'games'};
var CUR_TAB = null, TAB_SCROLL = {}, navSilent = false, lastY = 0;
function setNav(name){
  var map = {bnFeed:'feed', bnChat:'chat', bnGames:'games'};
  Object.keys(map).forEach(function(bid){
    var b = $(bid);
    if(!b) return;
    var on = (map[bid] === name);
    b.classList.toggle('on', on);
    if(on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
  });
}
function afterTabChange(id){
  var name = TAB_NAME[id] || 'feed';
  var prev = CUR_TAB;
  var prevName = prev || 'feed';
  if(prevName !== name) TAB_SCROLL[prevName] = Math.max(window.scrollY || 0, lastY);
  CUR_TAB = name;
  try{ localStorage.setItem('mem_tab', id); }catch(e){}
  setNav(name);
  var back = $('backGames');
  if(back) back.hidden = (name !== 'games' || id === 'tabGames');
  if(prev !== name){
    var y = TAB_SCROLL[name] || 0;
    var restore = function(){ window.scrollTo(0, y); };
    requestAnimationFrame(restore);
    if(y > 0){ setTimeout(restore, 80); setTimeout(restore, 260); }
  }
  if(!navSilent){
    try{ history.pushState({ tab:id }, '', '#' + (TAB_HASH[name] || 'wall')); }catch(e){}
  }
  hideSplash();
}
document.addEventListener('click', function(e){
  var t = e.target && e.target.closest ? e.target.closest('.tab') : null;
  if(!t || !t.id) return;
  afterTabChange(t.id);
}, false);
window.addEventListener('popstate', function(ev){
  var id = (ev.state && ev.state.tab) || 'tabFeed';
  var el = $(id);
  if(!el) return;
  navSilent = true;
  try{ el.click(); }catch(e){}
  navSilent = false;
});
['bnFeed','bnChat','bnGames'].forEach(function(bid){
  var b = $(bid);
  if(!b) return;
  b.addEventListener('click', function(){
    var target = {bnFeed:'tabFeed', bnChat:'tabChat', bnGames:'tabGames'}[bid];
    var el = $(target);
    if(el) el.click();
  });
});
(function(){
  var g = $('tabGames');
  if(g) g.addEventListener('click', function(){ $('gamesPanel').style.display = 'block'; });
  var back = $('backGames');
  if(back) back.addEventListener('click', function(){ var t = $('tabGames'); if(t) t.click(); });
})();
document.addEventListener('click', function(e){
  var c = e.target && e.target.closest ? e.target.closest('[data-game]') : null;
  if(!c) return;
  var el = $(c.getAttribute('data-game'));
  if(el) el.click();
});

/* ---------- الكيبورد ما يغطيش حقل الشات ---------- */
(function(){
  var vv = window.visualViewport;
  if(!vv) return;
  function sync(){
    var kb = Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop));
    document.documentElement.style.setProperty('--kb', kb + 'px');
    var open = kb > 60;
    if(open !== document.body.classList.contains('kb-open')){
      document.body.classList.toggle('kb-open', open);
      if(open && typeof chatToBottom === 'function'){ setTimeout(chatToBottom, 60); setTimeout(chatToBottom, 260); }
    }
  }
  vv.addEventListener('resize', sync);
  vv.addEventListener('scroll', sync);
  sync();
})();

/* ---------- عارض الصور بملء الشاشة + زوم ---------- */
(function(){
  var v = $('iview'), img = $('iviewImg'), stage = $('iviewStage'), x = $('iviewX');
  if(!v || !img || !stage) return;
  var sc = 1, tx = 0, ty = 0, pinch = null, drag = null, lastTap = 0;
  function apply(){ img.style.transform = 'translate(' + tx + 'px,' + ty + 'px) scale(' + sc + ')'; }
  function reset(){ sc = 1; tx = 0; ty = 0; apply(); }
  function open(src){
    img.src = src;
    reset();
    v.hidden = false;
    document.body.style.overflow = 'hidden';
    requestAnimationFrame(function(){ v.classList.add('on'); });
  }
  function close(){
    v.classList.remove('on');
    document.body.style.overflow = '';
    setTimeout(function(){ v.hidden = true; img.removeAttribute('src'); }, 220);
  }
  window.openImgViewer = open;
  if(x) x.addEventListener('click', close);
  var dl = $('iviewDl');
  if(dl) dl.addEventListener('click', function(ev){
    if(ev) ev.stopPropagation();
    var src = img.getAttribute('src');
    if(!src) return;
    var ext = '.jpg';
    var m = src.split('?')[0].match(/\.(jpe?g|png|webp|gif|heic|avif|bmp)$/i);
    if(m) ext = '.' + m[1].toLowerCase();
    var name = 'memory-' + Date.now() + ext;
    dl.disabled = true;
    function done(){ dl.disabled = false; }
    if(window.fetch && window.URL && URL.createObjectURL){
      fetch(src, { credentials: 'omit' }).then(function(r){
        if(!r.ok) throw new Error('bad');
        return r.blob();
      }).then(function(b){
        var u = URL.createObjectURL(b);
        var a = document.createElement('a');
        a.href = u; a.download = name; a.rel = 'noopener';
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(function(){ URL.revokeObjectURL(u); }, 4000);
        done();
      }).catch(function(){ done(); try{ window.open(src, '_blank', 'noopener'); }catch(e){} });
    } else {
      done(); try{ window.open(src, '_blank', 'noopener'); }catch(e){}
    }
  });
  v.addEventListener('click', function(e){ if(e.target === stage || e.target === v) close(); });
  function dist(a, b){ var dx = a.clientX - b.clientX, dy = a.clientY - b.clientY; return Math.sqrt(dx*dx + dy*dy); }
  function mid(a, b){ return { x:(a.clientX + b.clientX)/2, y:(a.clientY + b.clientY)/2 }; }
  stage.addEventListener('touchstart', function(e){
    if(e.touches.length === 2){
      pinch = { d: dist(e.touches[0], e.touches[1]), sc: sc };
      drag = null;
    } else if(e.touches.length === 1){
      var now = Date.now();
      if(now - lastTap < 300){
        sc = (sc > 1.2) ? 1 : 2.3;
        tx = 0; ty = 0; apply();
        lastTap = 0;
        e.preventDefault();
        return;
      }
      lastTap = now;
      if(sc > 1.02) drag = { x:e.touches[0].clientX, y:e.touches[0].clientY, tx:tx, ty:ty };
    }
  }, { passive:true });
  stage.addEventListener('touchmove', function(e){
    if(pinch && e.touches.length === 2){
      var d = dist(e.touches[0], e.touches[1]);
      sc = Math.min(4, Math.max(1, pinch.sc * (d / (pinch.d || 1))));
      if(sc <= 1.01){ tx = 0; ty = 0; }
      apply();
      e.preventDefault();
    } else if(drag && e.touches.length === 1 && sc > 1.02){
      tx = drag.tx + (e.touches[0].clientX - drag.x);
      ty = drag.ty + (e.touches[0].clientY - drag.y);
      apply();
      e.preventDefault();
    }
  }, { passive:false });
  stage.addEventListener('touchend', function(e){
    if(e.touches.length < 2) pinch = null;
    if(e.touches.length === 0){
      drag = null;
      if(sc <= 1.05){ reset(); }
      else {
        var lim = Math.max(0, (img.clientWidth * (sc - 1)) / 2);
        tx = Math.max(-lim, Math.min(lim, tx));
        ty = Math.max(-lim, Math.min(lim, ty));
        apply();
      }
    }
  });
  /* الفتح بقى من هاندلر الضغط المزدوج (تحت) */
})();

/* ---------- بحث الحيط ---------- */
var feedQuery = '';
document.addEventListener('input', function(e){
  if(!e.target || e.target.id !== 'feedSearch') return;
  feedQuery = e.target.value || '';
  renderFeed();
});

/* ---------- التابات ---------- */
$('tabFeed').addEventListener('click', function(){
  chatOpen = false;
  document.querySelectorAll('.tab').forEach(function(t){ t.classList.remove('on'); });
  $('tabFeed').classList.add('on');
  $('feedPanel').style.display = 'block'; $('chatPanel').style.display = 'none'; $('chessPanel').style.display = 'none'; $('xoPanel').style.display = 'none'; $('c4Panel').style.display = 'none';
  paintBadge(); paintXoBadge(); paintC4Badge();
});
$('tabChat').addEventListener('click', function(){
  chatOpen = true;
  document.querySelectorAll('.tab').forEach(function(t){ t.classList.remove('on'); });
  $('tabChat').classList.add('on');
  $('feedPanel').style.display = 'none'; $('chatPanel').style.display = 'block'; $('chessPanel').style.display = 'none'; $('xoPanel').style.display = 'none'; $('c4Panel').style.display = 'none';
  renderChat(true); markRead(); paintXoBadge(); paintC4Badge();
  chatToBottom();
  requestAnimationFrame(chatToBottom);
  setTimeout(chatToBottom, 90);
  setTimeout(chatToBottom, 350);
});

/* ---------- أحداث ---------- */
$('chatBtn').addEventListener('click', sendMsg);
$('chatInput').addEventListener('keydown', function(e){ if(e.key === 'Enter'){ sendMsg(); } });
/* صندوق الإرسال اللي فوق الألعاب */
document.addEventListener('click', function(e){
  if(e.target && e.target.id === 'loadOld'){ loadOlderMsgs(); return; }
  var b = e.target.closest ? e.target.closest('[data-gcsend]') : null;
  if(b){ gchatSend(b.parentNode.querySelector('[data-gcin]')); }
});
document.addEventListener('keydown', function(e){
  var i = e.target.closest ? e.target.closest('[data-gcin]') : null;
  if(i && e.key === 'Enter'){ e.preventDefault(); gchatSend(i); }
});
document.addEventListener('input', function(e){
  var i = e.target.closest ? e.target.closest('[data-gcin]') : null;
  if(!i) return;
  var btn = i.parentNode.querySelector('[data-gcsend]');
  if(btn) btn.disabled = !i.value.trim();
});

document.addEventListener('click', function(e){
  var dl = e.target.closest ? e.target.closest('[data-dl]') : null;
  if(dl){ e.preventDefault(); downloadImage(dl.getAttribute('data-dl'), dl); return; }
  var t = e.target.closest('[data-love]');
  if(t){ toggleLove(t.getAttribute('data-love')); return; }
  var f = e.target.closest('[data-cfocus]');
  if(f){ var pid = f.getAttribute('data-cfocus'); var inp = document.querySelector('[data-cinput="' + pid + '"]'); if(inp) inp.focus(); return; }
  var ed = e.target.closest('[data-edit]');
  if(ed){ editingPost = ed.getAttribute('data-edit'); renderFeed(); var ta = $('editArea'); if(ta) ta.focus(); return; }
  var sv = e.target.closest('[data-saveedit]');
  if(sv){ editPost(sv.getAttribute('data-saveedit')); return; }
  var cn = e.target.closest('[data-canceledit]');
  if(cn){ editingPost = null; renderFeed(); return; }
  var dl = e.target.closest('[data-del]');
  if(dl){ deletePost(dl.getAttribute('data-del')); return; }
  var hg = e.target.closest('[data-tag]');
  if(hg){
    feedQuery = '#' + hg.getAttribute('data-tag');
    var si = $('feedSearch'); if(si) si.value = feedQuery;
    renderFeed();
    var fd = $('feed'); if(fd && fd.scrollIntoView) fd.scrollIntoView({block:'start'});
    return;
  }
  var cdl = e.target.closest('[data-cdel]');
  if(cdl){ deleteComment(cdl.getAttribute('data-cdel')); return; }
  var ced = e.target.closest('[data-cedit]');
  if(ced){ editingComment = String(ced.getAttribute('data-cedit')); renderFeed(); var ea = $('ceditArea'); if(ea){ ea.focus(); try{ ea.setSelectionRange(ea.value.length, ea.value.length); }catch(err){} } return; }
  var csv = e.target.closest('[data-csave]');
  if(csv){ saveComment(csv.getAttribute('data-csave')); return; }
  var cca = e.target.closest('[data-ccancel]');
  if(cca){ editingComment = null; renderFeed(); return; }
  var rp = e.target.closest('[data-reply]');
  if(rp){ setReply(rp.getAttribute('data-reply')); $('chatInput').focus(); return; }
});

$('chatPick').addEventListener('click', function(){ $('chatFile').click(); });
$('chatFile').addEventListener('change', function(){
  var f = this.files && this.files[0];
  this.value = '';
  if(!f) return;
  pendingChatImage = f;
  $('chatInput').value = $('chatInput').value || '';
  $('chatInput').placeholder = 'صورة جاهزة للإرسال — اضغط ➤';
});
$('replyCancel').addEventListener('click', clearReply);
document.addEventListener('keydown', function(e){
  if(e.key !== 'Enter') return;
  var inp = e.target.closest('[data-cinput]');
  if(inp){ e.preventDefault(); addComment(inp.getAttribute('data-cinput'), inp); }
});

/* ---------- الريال تايم ---------- */
function applyRow(list, payload){
  var row = payload.new || payload.old;
  if(!row || !row.id) return list;
  if(payload.eventType === 'INSERT'){
    if(!list.some(function(x){ return x.id === row.id; })) list.push(row);
  } else if(payload.eventType === 'UPDATE'){
    var i = list.findIndex(function(x){ return x.id === row.id; });
    if(i >= 0) list[i] = Object.assign({}, list[i], row);
  } else if(payload.eventType === 'DELETE'){
    list = list.filter(function(x){ return x.id !== row.id; });
  }
  return list;
}
function subscribe(){
  sb.channel('feed')
    .on('postgres_changes', { event:'*', schema:'public', table:'posts' }, function(payload){
      var nrow = payload && payload.new;
      if(nrow && /^#qday:/.test(nrow.body || '')){
        window.qAnswers = applyRow(window.qAnswers || [], payload);
        paintDailyQ(); return;
      }
      posts = applyRow(posts, payload);
      renderFeed(); refreshTimes();
    })
    .on('postgres_changes', { event:'*', schema:'public', table:'post_loves' }, function(payload){
      loves = applyRow(loves, payload);
      renderFeed();
    })
    .on('postgres_changes', { event:'*', schema:'public', table:'post_comments' }, function(payload){
      comments = applyRow(comments, payload);
      renderFeed();
    })
    .on('postgres_changes', { event:'*', schema:'public', table:'post_images' }, function(payload){
      postImages = applyRow(postImages, payload);
      hydrateImages(); renderFeed();
    })
    .subscribe();
  sb.channel('chess')
    .on('postgres_changes', { event:'*', schema:'public', table:'chess_games' }, async function(){
      var prevBoard = (CH && CH.board) ? CH.board.slice() : null;
      var prevN = (CH_GAME && CH_GAME.moves) ? CH_GAME.moves.length : -1;
      var r = await sb.from('chess_games').select('*').order('updated_at', { ascending:false }).limit(1);
      var rows = r.data || [];
      if(rows.length){
        CH_GAME = rows[0];
        CH = chFromFen(CH_GAME.fen);
        CH_SEL = -1; CH_LEGAL = [];
        var list = CH_GAME.moves || [];
        var anim = null;
        if(prevBoard && list.length === prevN + 1 && list[list.length-1] && list[list.length-1].f){
          var f = chSqFromName(list[list.length-1].f), t = chSqFromName(list[list.length-1].t);
          anim = { from: f, to: t, cap: prevBoard[t] || null };
          var pm = prevBoard[f];
          if(pm && pm.t === 'k' && Math.abs((f % 8) - (t % 8)) === 2){
            anim.rook = t > f ? { from: t + 1, to: t - 1 } : { from: t - 2, to: t + 1 };
          }
        }
        renderChess(anim);
      }
    })
    .subscribe();
  sb.channel('xo')
    .on('postgres_changes', { event:'*', schema:'public', table:'xo_games' }, async function(){
      var r = await sb.from('xo_games').select('*').order('updated_at', { ascending:false }).limit(1);
      var rows = r.data || [];
      if(rows.length){ XO_GAME = rows[0]; renderXo(); }
    })
    .subscribe();
  sb.channel('c4')
    .on('postgres_changes', { event:'*', schema:'public', table:'c4_games' }, async function(){
      var r = await sb.from('c4_games').select('*').order('updated_at', { ascending:false }).limit(1);
      var rows = r.data || [];
      if(rows.length){ C4 = rows[0]; renderC4(); }
    })
    .subscribe();
  sb.channel('dama')
    .on('postgres_changes', { event:'*', schema:'public', table:'dama_games' }, async function(){
      var r = await sb.from('dama_games').select('*').order('updated_at', { ascending:false }).limit(1);
      var rows = r.data || [];
      if(rows.length){ D = rows[0]; D_SEL = -1; D_LEGAL = []; D_WORK = null; D_CHAIN = false; renderDm(); }
    })
    .subscribe();
  sb.channel('dom')
    .on('postgres_changes', { event:'*', schema:'public', table:'dom_games' }, async function(){
      var r = await sb.from('dom_games').select('*').order('updated_at', { ascending:false }).limit(1);
      var rows = r.data || [];
      if(rows.length){ DOM = rows[0]; renderDom({ put: true }); }
    })
    .subscribe();
  sb.channel('bg')
    .on('postgres_changes', { event:'*', schema:'public', table:'bg_games' }, async function(){
      var r = await sb.from('bg_games').select('*').order('updated_at', { ascending:false }).limit(1);
      var rows = r.data || [];
      if(rows.length){ BG = rows[0]; BG_SEL = -1; renderBg(); }
    })
    .subscribe();
  sb.channel('ot')
    .on('postgres_changes', { event:'*', schema:'public', table:'ot_games' }, async function(){
      var r = await sb.from('ot_games').select('*').order('updated_at', { ascending:false }).limit(1);
      var rows = r.data || [];
      if(rows.length){ OT = rows[0]; renderOt(); }
    })
    .subscribe();
  sb.channel('chatlook')
    .on('postgres_changes', { event:'*', schema:'public', table:'chat_settings' }, function(payload){
      var row = payload && payload.new;
      if(!row || !row.id) return;
      chatLookRow = row;
      var st = lookFromRow(row);
      applyLook(st);
      lookCacheSet(st);
      if(row.updated_by && row.updated_by !== me) lookToast(row.updated_by);
    })
    .subscribe();
  sb.channel('chat')
    .on('postgres_changes', { event:'*', schema:'public', table:'messages' }, function(payload){
      msgs = applyRow(msgs, payload);
      if(payload.eventType === 'INSERT'){
        msgs.sort(function(a,b){ return new Date(a.created_at) - new Date(b.created_at); });
      }
      renderChat();
      if(chatOpen && payload.new && payload.new.sender !== me) markRead();
      try{ if(window.__chatBadgePaint) window.__chatBadgePaint(); }catch(e){}
    })
    .subscribe();
}

/* ---------- رفع الصور والفيديو (ضغط + B2) ---------- */
var pendingFile = null, signedCache = {};
var FN_URL = CFG.url + '/functions/v1/b2-sign';

async function signUrl(action, key){
  var s = await sb.auth.getSession();
  var tok = (s.data && s.data.session) ? s.data.session.access_token : '';
  var r = await fetch(FN_URL, { method:'POST', headers:{ 'Content-Type':'application/json', 'Authorization':'Bearer ' + tok }, body: JSON.stringify({ action:action, key:key }) });
  if(!r.ok){ var se = new Error('sign ' + r.status); se.status = r.status; throw se; }
  var j = await r.json();
  return j.url;
}

async function uploadImage(file){
  var blob = await compressImage(file);
  var key = 'm/' + crypto.randomUUID() + '.jpg';
  var url = await signUrl('put', key);
  var put = await fetch(url, { method:'PUT', body:blob, headers:{ 'Content-Type':'image/jpeg' } });
  if(!put.ok){ var ue = new Error('upload ' + put.status); ue.status = put.status; throw ue; }
  signedCache[key] = URL.createObjectURL(blob);
  return key;
}

async function hydrateImages(){
  var paths = [];
  postImages.forEach(function(i){ paths.push(i.path); });
  msgs.forEach(function(m){ if(m.image_path) paths.push(m.image_path); });
  var todo = paths.filter(function(pth){ return pth && !signedCache[pth]; });
  if(!todo.length) return;
  for(var i=0;i<todo.length;i++){
    try{
      var pm = parsePath(todo[i]);
      signedCache[todo[i]] = await signUrl('get', pm.key);
      /* ٦١: رابط المصغّرة كمان */
      if(pm.meta && pm.meta.t && !signedCache[pm.meta.t]){
        try{ signedCache[pm.meta.t] = await signUrl('get', pm.meta.t); }catch(e){}
      }
    }catch(e){}
  }
  renderFeed(); renderChat();
}

async function compressImage(file){
  var maxDim = 1600, quality = 0.82;
  var bmp = await createImageBitmap(file);
  var w = bmp.width, h = bmp.height;
  if(w > maxDim || h > maxDim){ var k = Math.min(maxDim/w, maxDim/h); w = Math.round(w*k); h = Math.round(h*k); }
  var c = document.createElement('canvas'); c.width = w; c.height = h;
  c.getContext('2d').drawImage(bmp, 0, 0, w, h);
  var out = await new Promise(function(res){ c.toBlob(res, 'image/jpeg', quality); });
  return out || file;
}

function resetUpload(){
  pendingFile = null; $('uplFile').value = '';
  $('uplPanel').classList.remove('on');
  $('uplThumb').hidden = true; $('uplThumb').removeAttribute('src');
  $('uplCap').value = '';
}

async function uploadPending(){
  if(!pendingFile) return;
  var st = $('uplState');
  try{
    var file = pendingFile, isImg = /^image\//.test(file.type);
    st.textContent = isImg ? 'بضغط الصورة…' : 'بجهّز الفيديو…';
    var blob = isImg ? await compressImage(file) : file;
    var ext = isImg ? 'jpg' : ((file.name.split('.').pop() || 'mp4').toLowerCase());
    var key = 'm/' + crypto.randomUUID() + '.' + ext;
    st.textContent = 'برفع…';
    var url = await signUrl('put', key);
    var put = await fetch(url, { method:'PUT', body:blob, headers:{ 'Content-Type': isImg ? 'image/jpeg' : (file.type || 'application/octet-stream') } });
    if(!put.ok){ var ue2 = new Error('upload ' + put.status); ue2.status = put.status; throw ue2; }
    st.textContent = 'بحفظ…';
    var row = { owner:me, storage_path:key, storage_backend:'b2', kind: isImg ? 'photo' : 'video',
                caption: $('uplCap').value.trim() || null, taken_on: $('uplDate').value || null };
    var ins = await sb.from('memories').insert(row).select().maybeSingle();
    if(ins.error) throw ins.error;
    signedCache[key] = URL.createObjectURL(blob);
    memories.unshift(ins.data);
    resetUpload();
    st.textContent = 'تم ✓';
    renderFeed();
    setTimeout(function(){ st.textContent = ''; }, 2500);
  } catch(e){
    st.textContent = uploadErrorText(e);
  }
}

async function loadProfiles(){
  var r = await sb.from('profiles').select('*').in('id', [ME_ID, HER_ID]);
  profiles = {};
  (r.data || []).forEach(function(p){ profiles[p.id] = p; });
}
async function hydrateAvatars(){
  for(var uid in profiles){
    var p = profiles[uid];
    if(p && p.avatar_path && !avatars[uid]){
      try{ avatars[uid] = await signUrl('get', p.avatar_path); }catch(e){}
    }
  }
}
function paintStaticAvatars(){
  var other = isMe(me) ? HER_ID : ME_ID;
  var myAvEl = $('myAv');
  if(myAvEl) myAvEl.outerHTML = avatarHtml(me, 'me').replace('class="av me"', 'class="av me" id="myAv"');
  var herAvEl = $('herAv');
  if(herAvEl) herAvEl.outerHTML = avatarHtml(other, 'her').replace('class="av her"', 'class="av her" id="herAv"');
  $('hdrAv').innerHTML = avatars[me] ? '<img src="' + esc(avatars[me]) + '" alt="" style="width:100%;height:100%;object-fit:cover">' : initial(me);
  $('herName').textContent = nameOf(other);
}

async function hydrateSigned(){
  var todo = memories.filter(function(m){ return m.storage_backend === 'b2' && m.storage_path && !signedCache[m.storage_path]; });
  if(!todo.length) return;
  for(var i=0;i<todo.length;i++){
    try{ signedCache[todo[i].storage_path] = await signUrl('get', todo[i].storage_path); }catch(e){}
  }
  renderFeed();
}

on('pickBtn', 'click', function(){ $('uplFile').click(); });
on('uplFile', 'change', function(){
  var f = this.files && this.files[0];
  if(!f) return;
  pendingFile = f;
  $('uplPanel').classList.add('on');
  $('uplDate').value = new Date().toISOString().slice(0,10);
  if(/^image\//.test(f.type)){ $('uplThumb').src = URL.createObjectURL(f); $('uplThumb').hidden = false; }
  else { $('uplThumb').hidden = true; }
});
on('uplGo', 'click', uploadPending);
on('uplCancel', 'click', resetUpload);

/* ---------- البروفايل ---------- */
function openProfile(uid){
  profTarget = uid;
  var mine = (uid === me);
  var p = profiles[uid] || {};
  $('profAv').innerHTML = avatars[uid] ? '<img src="' + esc(avatars[uid]) + '" alt="" style="width:100%;height:100%;object-fit:cover">' : initial(uid);
  $('profStatusView').textContent = p.status || '';
  $('profName').value = nameOf(uid);
  $('profStatus').value = p.status || '';
  $('profName').disabled = !mine;
  $('profStatus').disabled = !mine;
  document.querySelectorAll('.own-only').forEach(function(el){ el.style.display = mine ? '' : 'none'; });
  $('profMsg').textContent = '';
  $('pwMsg').textContent = '';
  $('profOther').textContent = mine ? ('شوف بروفايل ' + nameOf(isMe(me) ? HER_ID : ME_ID)) : 'رجّعني لبروفايلي';
  paintAccRow();
  $('profPanel').classList.add('on');
}
function closeProfile(){ $('profPanel').classList.remove('on'); }
var ACCENTS = [['#b0304d', 'أحمر'], ['#2f6f5e', 'أخضر'], ['#3b5b9a', 'أزرق'], ['#8a5a2b', 'بني'], ['#6b3f8f', 'بنفسجي']];
function hexSoft(hex, a){
  var h = hex.replace('#', '');
  return 'rgba(' + parseInt(h.slice(0, 2), 16) + ',' + parseInt(h.slice(2, 4), 16) + ',' + parseInt(h.slice(4, 6), 16) + ',' + a + ')';
}
function applyAccent(hex){
  document.documentElement.style.setProperty('--accent', hex);
  document.documentElement.style.setProperty('--accent-soft', hexSoft(hex, .13));
}
function savedAccent(){
  try{ return localStorage.getItem('m_accent') || ''; }catch(e){ return ''; }
}
function paintAccRow(){
  var box = $('accRow');
  if(!box) return;
  var cur = savedAccent() || '#b0304d';
  box.innerHTML = ACCENTS.map(function(a){
    return '<button class="acc-dot' + (a[0] === cur ? ' on' : '') + '" type="button" data-acc="' + a[0] + '" title="' + a[1] + '" aria-label="' + a[1] + '" style="background:' + a[0] + '"></button>';
  }).join('');
}
function setAccent(hex){
  applyAccent(hex);
  try{ localStorage.setItem('m_accent', hex); }catch(e){}
  paintAccRow();
}
function paintAbout(){
  var el = $('aboutSince');
  if(!el) return;
  var list = (posts || []).filter(function(p){ return p && p.created_at; });
  if(!list.length){ el.textContent = 'أول ذكرى لسه مستنياك'; return; }
  var first = list.reduce(function(a, b){ return new Date(a.created_at) < new Date(b.created_at) ? a : b; });
  el.textContent = 'أول ذكرى: ' + arDate(first.created_at);
  var v = $('aboutVer');
  if(v && $('verLine')) v.textContent = $('verLine').textContent;
}
(function(){
  var a = savedAccent();
  if(a) applyAccent(a);
  if($('accRow')) $('accRow').addEventListener('click', function(e){
    var b = e.target.closest('[data-acc]');
    if(b) setAccent(b.getAttribute('data-acc'));
  });
  if($('aboutBtn')) $('aboutBtn').addEventListener('click', function(){ paintAbout(); $('aboutSheet').classList.add('on'); });
  if($('aboutClose')) $('aboutClose').addEventListener('click', function(){ $('aboutSheet').classList.remove('on'); });
  if($('aboutSheet')) $('aboutSheet').addEventListener('click', function(e){ if(e.target === this) this.classList.remove('on'); });
})();


async function saveProfile(){
  var nm = $('profName').value.trim();
  var st = $('profStatus').value.trim();
  if(!nm){ $('profMsg').textContent = 'الاسم ما ينفعش يبقى فاضي'; return; }
  if(st.length > 140){ $('profMsg').textContent = 'الحالة أطول من ١٤٠ حرف'; return; }
  var r = await sb.from('profiles').update({ display_name:nm, status: st || null, updated_at:new Date().toISOString() }).eq('id', me);
  if(r.error){ $('profMsg').textContent = 'فشل: ' + r.error.message; return; }
  profiles[me] = Object.assign({}, profiles[me], { display_name:nm, status: st || null });
  $('profMsg').textContent = 'تم ✓';
  paintStaticAvatars(); renderFeed(); renderChat();
}

async function compressSquare(file, size, q){
  var bmp = await createImageBitmap(file);
  var side = Math.min(bmp.width, bmp.height);
  var sx = (bmp.width - side) / 2, sy = (bmp.height - side) / 2;
  var c = document.createElement('canvas'); c.width = size; c.height = size;
  c.getContext('2d').drawImage(bmp, sx, sy, side, side, 0, 0, size, size);
  var out = await new Promise(function(res){ c.toBlob(res, 'image/jpeg', q); });
  return out || file;
}

async function uploadAvatar(file){
  var msg = $('profMsg');
  try{
    msg.textContent = 'بضغط الصورة…';
    var blob = await compressSquare(file, 512, 0.85);
    var key = 'm/avatar-' + crypto.randomUUID() + '.jpg';
    msg.textContent = 'برفع…';
    var url = await signUrl('put', key);
    var put = await fetch(url, { method:'PUT', body:blob, headers:{ 'Content-Type':'image/jpeg' } });
    if(!put.ok) throw new Error('upload ' + put.status);
    var r = await sb.from('profiles').update({ avatar_path:key, avatar_backend:'b2', updated_at:new Date().toISOString() }).eq('id', me);
    if(r.error) throw r.error;
    profiles[me] = Object.assign({}, profiles[me], { avatar_path:key, avatar_backend:'b2' });
    avatars[me] = URL.createObjectURL(blob);
    openProfile(me);
    paintStaticAvatars(); renderFeed(); renderChat();
    msg.textContent = 'تم ✓';
  } catch(e){ msg.textContent = 'فشل: ' + (e.message || e); }
}

async function changePassword(){
  var msg = $('pwMsg');
  var o = $('pwOld').value, n = $('pwNew').value, n2 = $('pwNew2').value;
  if(n.length < 8){ msg.textContent = 'كلمة السر الجديدة ٨ حروف على الأقل'; return; }
  if(n !== n2){ msg.textContent = 'الكلمتين مش زي بعض'; return; }
  msg.textContent = 'بتأكد…';
  var email = session.user.email || '';
  var chk = await sb.auth.signInWithPassword({ email:email, password:o });
  if(chk.error){ msg.textContent = 'كلمة السر الحالية غلط'; return; }
  session = chk.data.session;
  var up = await sb.auth.updateUser({ password:n });
  if(up.error){ msg.textContent = 'فشل: ' + up.error.message; return; }
  $('pwOld').value = $('pwNew').value = $('pwNew2').value = '';
  msg.textContent = 'اتغيرت ✓';
}

$('hdrAv').addEventListener('click', function(){ openProfile(me); });
$('profClose').addEventListener('click', closeProfile);
$('profPanel').addEventListener('click', function(e){ if(e.target === this) closeProfile(); });
$('profPick').addEventListener('click', function(){ $('profFile').click(); });
$('profFile').addEventListener('change', function(){ if(this.files && this.files[0]) uploadAvatar(this.files[0]); });
$('profSave').addEventListener('click', saveProfile);
$('pwGo').addEventListener('click', changePassword);
$('profOther').addEventListener('click', function(){ openProfile(profTarget === me ? (isMe(me) ? HER_ID : ME_ID) : me); });

/* ---------- لمسات يومية ---------- */
var DAILY_Q = [
  'إيه أول حاجة عجبتك فيّ؟',
  'إيه أحلى يوم قضيناه مع بعض؟',
  'لو سافرنا بكرة، تحب نروح فين؟',
  'إيه الحاجة اللي بتخليك تضحك من قلبك؟',
  'إيه أكتر حاجة بحبها فيك ومقولتهاش؟',
  'فاكر أول مرة قلتلك فيها إني بحبك؟',
  'إيه أكلة نفسك ناكلها مع بعض؟',
  'إيه اللي نفسك تعمله السنة الجاية؟',
  'إيه أحلى كلمة قالتها لك؟',
  'إيه الحاجة الصغيرة اللي بتعملهالي وبتحبها؟',
  'لو تكتب لي جملة واحدة دلوقتي، هتكون إيه؟',
  'إيه أكتر موقف ضحكنا فيه لحد ما عيّطنا؟',
  'إيه الحاجة اللي نفسك نتكلم فيها أكتر؟',
  'إيه أحلى هدية اتهديتها؟',
  'إيه أول انطباع أخدته عني؟',
  'إيه الحاجة اللي بتخاف منها ومش بتقولها؟',
  'إيه أكثر حاجة بتحس بيها إننا قريبين؟',
  'إيه الحلم اللي نفسك نحققه سوا؟',
  'إيه اليوم اللي نفسك تعيده تاني؟',
  'إيه الحاجة اللي بتشكر ربنا عليها فينا؟'
];

function dayIndex(){ var d = new Date(); var start = new Date(d.getFullYear(), 0, 0); return Math.floor((d - start) / 86400000); }

function paintStats(){
  var all = [];
  posts.forEach(function(p){ all.push(new Date(p.created_at)); });
  memories.forEach(function(m){ all.push(new Date(m.taken_on || m.created_at)); });
  var strip = $('statsStrip');
  if(!all.length){ strip.innerHTML = 'لسه في البداية — أول بوست هيبدأ الحكاية'; return; }
  var first = new Date(Math.min.apply(null, all));
  var days = Math.max(1, Math.floor((Date.now() - first.getTime()) / 86400000) + 1);
  var imgs = postImages.length + memories.filter(function(m){ return m.storage_path; }).length;
  var parts = ['بقالكم <b>' + arNum(days) + '</b> ' + (days === 1 ? 'يوم' : 'يوم'),
               '<b>' + arNum(posts.length + memories.length) + '</b> حاجة',
               '<b>' + arNum(imgs) + '</b> صورة'];
  strip.innerHTML = parts.join(' · ');
  var sig = days + '|' + (posts.length + memories.length) + '|' + imgs;
  if(statsPrev !== null && statsPrev !== sig){
    Array.prototype.forEach.call(strip.querySelectorAll('b'), function(el, i){
      el.classList.add('bump');
      el.style.animationDelay = (i * 45) + 'ms';
    });
  }
  statsPrev = sig;
}
var statsPrev = null, otdPrev = null;

function paintOnThisDay(){
  var box = $('otdCard');
  var items = [];
  posts.forEach(function(p){ items.push({ at:new Date(p.created_at), html:postCard(p), kind:'post' }); });
  memories.forEach(function(m){ items.push({ at:new Date(m.taken_on || m.created_at), html:memoryCard(m), kind:'memory' }); });
  if(!items.length){ box.hidden = true; return; }
  var now = new Date();
  var same = items.filter(function(x){
    return x.at.getDate() === now.getDate() && x.at.getMonth() === now.getMonth() && x.at.getFullYear() < now.getFullYear();
  });
  if(!same.length){ box.hidden = true; return; }
  var pick = same[0];
  var yrs = now.getFullYear() - pick.at.getFullYear();
  var label = 'في اليوم ده — من ' + arNum(yrs) + (yrs === 1 ? ' سنة' : ' سنين');
  box.hidden = false;
  box.innerHTML = '<div class="lbl">🕰 ' + esc(label) + '</div>' + pick.html.replace('class="card"', 'class="otd-inner"');
  if(otdPrev !== null && otdPrev !== label){
    box.classList.remove('otd-bump');
    void box.offsetWidth;
    box.classList.add('otd-bump');
  }
  otdPrev = label;
}

/* ٤٥: إجابات سؤال النهاردة مخفية لحد ما الاتنين يردوا */
function qdayKey(){ return '#qday:' + dayKey(new Date().toISOString()) + '|'; }
function qdayOf(who){
  var k = qdayKey(), list = window.qAnswers || [];
  for(var i=0;i<list.length;i++){
    var a = list[i];
    if(!a || a.author !== who) continue;
    var b = a.body || '';
    if(b.indexOf(k) === 0) return { row:a, text:b.slice(k.length) };
  }
  return null;
}
function saveQday(text){
  var body = qdayKey() + String(text || '').trim();
  if(!String(text || '').trim()) return;
  var row = { id:'qtmp-' + Date.now(), author:me, body:body, created_at:new Date().toISOString() };
  window.qAnswers = (window.qAnswers || []).concat([row]);
  paintDailyQ();
  sb.from('posts').insert({ author:me, body:body }).select().maybeSingle().then(function(r){
    if(r && r.data && r.data.id) row.id = r.data.id;
    if(r && r.error){ window.qAnswers = window.qAnswers.filter(function(x){ return x !== row; }); paintDailyQ(); }
  });
}
function paintDailyQ(){
  var q = DAILY_Q[dayIndex() % DAILY_Q.length];
  var row = $('qdayRow');
  if(!row) return;
  /* ٢٧٥: أول «سؤال النهاردة» يظهر بعد أول بوست — مش قبل ما حد يكتب حاجة */
  if(!posts.length && !(window.qAnswers || []).length){
    Array.prototype.forEach.call(row.querySelectorAll('.qday-q,.qday-b,.qday-both,.qday-wait,.qday-in,.qday-bar,span,#qdayBtn'), function(n){ n.remove(); });
    row.style.display = row.children.length ? '' : 'none';
    return;
  }
  var answered = posts.some(function(p){
    return new Date(p.created_at).toDateString() === new Date().toDateString() && (p.body || '').indexOf(q) >= 0;
  });
  var mine = qdayOf(me), hers = qdayOf(HER_ID);
  row.style.display = (mine || hers) ? 'block' : '';
  if(mine && hers){
    row.innerHTML = '<div class="qday-q">سؤال النهاردة: ' + esc(q) + '</div>' +
      '<div class="qday-both">' +
        '<div class="qday-b mine"><b>إجابتك</b><span>' + emoEsc(mine.text) + '</span></div>' +
        '<div class="qday-b hers"><b>' + esc(nameOf(HER_ID)) + '</b><span>' + emoEsc(hers.text) + '</span></div>' +
      '</div>';
    return;
  }
  if(mine){
    row.innerHTML = '<div class="qday-q">سؤال النهاردة: ' + esc(q) + '</div>' +
      '<div class="qday-b mine"><b>إجابتك</b><span>' + emoEsc(mine.text) + '</span></div>' +
      '<div class="qday-wait">إجابتك مخفية لحد ما ' + esc(nameOf(HER_ID)) + ' ترد — مستنيينها.</div>';
    return;
  }
  if(hers){
    row.innerHTML = '<div class="qday-q">سؤال النهاردة: ' + esc(q) + '</div>' +
      '<div class="qday-wait">' + esc(nameOf(HER_ID)) + ' ردّت — إجابتها مخفية لحد ما ترد إنت.</div>' +
      '<button id="qdayBtn" type="button">ردّ عشان تشوفوا الاتنين</button>';
  } else {
    if(answered){ row.innerHTML = 'سؤال النهاردة اتجاوب ✓'; return; }
    row.innerHTML = '<span>سؤال النهاردة: ' + esc(q) + '</span><button id="qdayBtn" type="button">ردّ</button>';
  }
  var b = $('qdayBtn');
  if(b) b.onclick = function(){
    row.innerHTML = '<div class="qday-q">سؤال النهاردة: ' + esc(q) + '</div>' +
      '<textarea id="qdayIn" class="qday-in" rows="2" placeholder="اكتب إجابتك… (مخفية لحد ما الاتنين يردوا)"></textarea>' +
      '<div class="qday-bar"><button class="act" id="qdaySave" type="button">ابعت إجابتي</button>' +
      '<button class="act" id="qdayCancel" type="button">إلغاء</button></div>';
    var ta = $('qdayIn'); if(ta) ta.focus();
    $('qdaySave').onclick = function(){ var t = $('qdayIn').value; if(t && t.trim()) saveQday(t); else paintDailyQ(); };
    $('qdayCancel').onclick = function(){ paintDailyQ(); };
  };
}

/* ================= شطرنج ================= */
var CH = null;            /* {board:[64], turn, castling:{wK,wQ,bK,bQ}, ep, half, full} */
var CH_SEL = -1;          /* selected square */
var CH_LEGAL = [];        /* legal moves for the selected square */
var CH_LAST = null;       /* {from,to} */
var CH_GAME = null;       /* db row */
var CH_PENDING_PROMO = null;
var CH_LOCK_UNTIL = 0;
var CH_VIEW = false;

var CH_START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
var CH_VS = '\uFE0E'; /* VS15: ارسم القطعة كنص مش إيموجي ملوّن */
var CH_GLYPH = {
  wK:'♚'+CH_VS, wQ:'♛'+CH_VS, wR:'♜'+CH_VS, wB:'♝'+CH_VS, wN:'♞'+CH_VS, wP:'♟'+CH_VS,
  bK:'♚'+CH_VS, bQ:'♛'+CH_VS, bR:'♜'+CH_VS, bB:'♝'+CH_VS, bN:'♞'+CH_VS, bP:'♟'+CH_VS
};
var CB_PIECES = {
  wP: '<path fill="#fff" stroke="#000000" stroke-linecap="round" stroke-width="1.5" d="M22.5 9c-2.21 0-4 1.79-4 4 0 .89.29 1.71.78 2.38C17.33 16.5 16 18.59 16 21c0 2.03.94 3.84 2.41 5.03-3 1.06-7.41 5.55-7.41 13.47h23c0-7.92-4.41-12.41-7.41-13.47 1.47-1.19 2.41-3 2.41-5.03 0-2.41-1.33-4.5-3.28-5.62.49-.67.78-1.49.78-2.38 0-2.21-1.79-4-4-4z"/>',
  wN: '<g fill="none" fill-rule="evenodd" stroke="#000000" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5"><path fill="#fff" d="M22 10c10.5 1 16.5 8 16 29H15c0-9 10-6.5 8-21"/><path fill="#fff" d="M24 18c.38 2.91-5.55 7.37-8 9-3 2-2.82 4.34-5 4-1.042-.94 1.41-3.04 0-3-1 0 .19 1.23-1 2-1 0-4.003 1-4-4 0-2 6-12 6-12s1.89-1.9 2-3.5c-.73-.994-.5-2-.5-3 1-1 3 2.5 3 2.5h2s.78-1.992 2.5-3c1 0 1 3 1 3"/><path fill="#000000" d="M9.5 25.5a.5.5 0 1 1-1 0 .5.5 0 1 1 1 0m5.433-9.75a.5 1.5 30 1 1-.866-.5.5 1.5 30 1 1 .866.5"/></g>',
  wB: '<g fill="none" fill-rule="evenodd" stroke="#000000" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5"><g fill="#fff" stroke-linecap="butt"><path d="M9 36c3.39-.97 10.11.43 13.5-2 3.39 2.43 10.11 1.03 13.5 2 0 0 1.65.54 3 2-.68.97-1.65.99-3 .5-3.39-.97-10.11.46-13.5-1-3.39 1.46-10.11.03-13.5 1-1.35.49-2.32.47-3-.5 1.35-1.94 3-2 3-2z"/><path d="M15 32c2.5 2.5 12.5 2.5 15 0 .5-1.5 0-2 0-2 0-2.5-2.5-4-2.5-4 5.5-1.5 6-11.5-5-15.5-11 4-10.5 14-5 15.5 0 0-2.5 1.5-2.5 4 0 0-.5.5 0 2z"/><path d="M25 8a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0z"/></g><path stroke-linejoin="miter" d="M17.5 26h10M15 30h15m-7.5-14.5v5M20 18h5"/></g>',
  wR: '<g fill="#fff" fill-rule="evenodd" stroke="#000000" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5"><path stroke-linecap="butt" d="M9 39h27v-3H9zm3-3v-4h21v4zm-1-22V9h4v2h5V9h5v2h5V9h4v5"/><path d="m34 14-3 3H14l-3-3"/><path stroke-linecap="butt" stroke-linejoin="miter" d="M31 17v12.5H14V17"/><path d="m31 29.5 1.5 2.5h-20l1.5-2.5"/><path fill="none" stroke-linejoin="miter" d="M11 14h23"/></g>',
  wQ: '<g fill="#fff" fill-rule="evenodd" stroke="#000000" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5"><path d="M8 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0m16.5-4.5a2 2 0 1 1-4 0 2 2 0 1 1 4 0M41 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0M16 8.5a2 2 0 1 1-4 0 2 2 0 1 1 4 0M33 9a2 2 0 1 1-4 0 2 2 0 1 1 4 0"/><path stroke-linecap="butt" d="M9 26c8.5-1.5 21-1.5 27 0l2-12-7 11V11l-5.5 13.5-3-15-3 15-5.5-14V25L7 14z"/><path stroke-linecap="butt" d="M9 26c0 2 1.5 2 2.5 4 1 1.5 1 1 .5 3.5-1.5 1-1.5 2.5-1.5 2.5-1.5 1.5.5 2.5.5 2.5 6.5 1 16.5 1 23 0 0 0 1.5-1 0-2.5 0 0 .5-1.5-1-2.5-.5-2.5-.5-2 .5-3.5 1-2 2.5-2 2.5-4-8.5-1.5-18.5-1.5-27 0z"/><path fill="none" d="M11.5 30c3.5-1 18.5-1 22 0M12 33.5c6-1 15-1 21 0"/></g>',
  wK: '<g fill="none" fill-rule="evenodd" stroke="#000000" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5"><path stroke-linejoin="miter" d="M22.5 11.63V6M20 8h5"/><path fill="#fff" stroke-linecap="butt" stroke-linejoin="miter" d="M22.5 25s4.5-7.5 3-10.5c0 0-1-2.5-3-2.5s-3 2.5-3 2.5c-1.5 3 3 10.5 3 10.5"/><path fill="#fff" d="M11.5 37c5.5 3.5 15.5 3.5 21 0v-7s9-4.5 6-10.5c-4-6.5-13.5-3.5-16 4V27v-3.5c-3.5-7.5-13-10.5-16-4-3 6 5 10 5 10z"/><path d="M11.5 30c5.5-3 15.5-3 21 0m-21 3.5c5.5-3 15.5-3 21 0m-21 3.5c5.5-3 15.5-3 21 0"/></g>',
  bP: '<path stroke="#FFFFFF" stroke-linecap="round" stroke-width="1.15" d="M22.5 9a4 4 0 0 0-3.22 6.38 6.48 6.48 0 0 0-.87 10.65c-3 1.06-7.41 5.55-7.41 13.47h23c0-7.92-4.41-12.41-7.41-13.47a6.46 6.46 0 0 0-.87-10.65A4.01 4.01 0 0 0 22.5 9z"/>',
  bN: '<g fill="none" fill-rule="evenodd" stroke="#FFFFFF" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.15"><path fill="#000000" d="M22 10c10.5 1 16.5 8 16 29H15c0-9 10-6.5 8-21"/><path fill="#000000" d="M24 18c.38 2.91-5.55 7.37-8 9-3 2-2.82 4.34-5 4-1.04-.94 1.41-3.04 0-3-1 0 .19 1.23-1 2-1 0-4 1-4-4 0-2 6-12 6-12s1.89-1.9 2-3.5c-.73-1-.5-2-.5-3 1-1 3 2.5 3 2.5h2s.78-2 2.5-3c1 0 1 3 1 3"/><path fill="#ececec" stroke="#ececec" d="M9.5 25.5a.5.5 0 1 1-1 0 .5.5 0 1 1 1 0m5.43-9.75a.5 1.5 30 1 1-.86-.5.5 1.5 30 1 1 .86.5"/><path fill="#ececec" stroke="none" d="m24.55 10.4-.45 1.45.5.15c3.15 1 5.65 2.49 7.9 6.75S35.75 29.06 35.25 39l-.05.5h2.25l.05-.5c.5-10.06-.88-16.85-3.25-21.34s-5.79-6.64-9.19-7.16z"/></g>',
  bB: '<g fill="none" fill-rule="evenodd" stroke="#FFFFFF" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.15"><g fill="#000000" stroke-linecap="butt"><path d="M9 36c3.4-1 10.1.4 13.5-2 3.4 2.4 10.1 1 13.5 2 0 0 1.6.5 3 2-.7 1-1.6 1-3 .5-3.4-1-10.1.5-13.5-1-3.4 1.5-10.1 0-13.5 1-1.4.5-2.3.5-3-.5 1.4-2 3-2 3-2z"/><path d="M15 32c2.5 2.5 12.5 2.5 15 0 .5-1.5 0-2 0-2 0-2.5-2.5-4-2.5-4 5.5-1.5 6-11.5-5-15.5-11 4-10.5 14-5 15.5 0 0-2.5 1.5-2.5 4 0 0-.5.5 0 2z"/><path d="M25 8a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0z"/></g><path stroke="#ececec" stroke-linejoin="miter" d="M17.5 26h10M15 30h15m-7.5-14.5v5M20 18h5"/></g>',
  bR: '<g fill-rule="evenodd" stroke="#FFFFFF" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.15"><path stroke-linecap="butt" d="M9 39h27v-3H9zm3.5-7 1.5-2.5h17l1.5 2.5zm-.5 4v-4h21v4z"/><path stroke-linecap="butt" stroke-linejoin="miter" d="M14 29.5v-13h17v13z"/><path stroke-linecap="butt" d="M14 16.5 11 14h23l-3 2.5zM11 14V9h4v2h5V9h5v2h5V9h4v5z"/><path fill="none" stroke="#ececec" stroke-linejoin="miter" stroke-width="1" d="M12 35.5h21m-20-4h19m-18-2h17m-17-13h17M11 14h23"/></g>',
  bQ: '<g fill-rule="evenodd" stroke="#FFFFFF" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.15"><g stroke="none"><circle cx="6" cy="12" r="2.75"/><circle cx="14" cy="9" r="2.75"/><circle cx="22.5" cy="8" r="2.75"/><circle cx="31" cy="9" r="2.75"/><circle cx="39" cy="12" r="2.75"/></g><path stroke-linecap="butt" d="M9 26c8.5-1.5 21-1.5 27 0l2.5-12.5L31 25l-.3-14.1-5.2 13.6-3-14.5-3 14.5-5.2-13.6L14 25 6.5 13.5z"/><path stroke-linecap="butt" d="M9 26c0 2 1.5 2 2.5 4 1 1.5 1 1 .5 3.5-1.5 1-1.5 2.5-1.5 2.5-1.5 1.5.5 2.5.5 2.5 6.5 1 16.5 1 23 0 0 0 1.5-1 0-2.5 0 0 .5-1.5-1-2.5-.5-2.5-.5-2 .5-3.5 1-2 2.5-2 2.5-4-8.5-1.5-18.5-1.5-27 0z"/><path fill="none" stroke-linecap="butt" d="M11 38.5a35 35 1 0 0 23 0"/><path fill="none" stroke="#ececec" d="M11 29a35 35 1 0 1 23 0m-21.5 2.5h20m-21 3a35 35 1 0 0 22 0m-23 3a35 35 1 0 0 24 0"/></g>',
  bK: '<g fill="none" fill-rule="evenodd" stroke="#FFFFFF" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.15"><path stroke-linejoin="miter" d="M22.5 11.6V6"/><path fill="#000000" stroke-linecap="butt" stroke-linejoin="miter" d="M22.5 25s4.5-7.5 3-10.5c0 0-1-2.5-3-2.5s-3 2.5-3 2.5c-1.5 3 3 10.5 3 10.5"/><path fill="#000000" d="M11.5 37a22.3 22.3 0 0 0 21 0v-7s9-4.5 6-10.5c-4-6.5-13.5-3.5-16 4V27v-3.5c-3.5-7.5-13-10.5-16-4-3 6 5 10 5 10z"/><path stroke-linejoin="miter" d="M20 8h5"/><path stroke="#ececec" d="M32 29.5s8.5-4 6-9.7C34.1 14 25 18 22.5 24.6v2.1-2.1C20 18 9.9 14 7 19.9c-2.5 5.6 4.8 9 4.8 9"/><path stroke="#ececec" d="M11.5 30c5.5-3 15.5-3 21 0m-21 3.5c5.5-3 15.5-3 21 0m-21 3.5c5.5-3 15.5-3 21 0"/></g>'
};
function pieceSvg(c, t){
  var key = c + String(t).toUpperCase();
  var inner = CB_PIECES[key] || CB_PIECES['wP'];
  return '<svg class="psvg" viewBox="0 0 45 45">' + inner + '</svg>';
}

function chFromFen(fen){
  var p = fen.split(' ');
  var board = new Array(64).fill(null);
  var rows = p[0].split('/');
  for(var r=0;r<8;r++){
    var f = 0;
    for(var i=0;i<rows[r].length;i++){
      var ch = rows[r][i];
      if(/[1-8]/.test(ch)){ f += Number(ch); }
      else {
        var c = ch === ch.toUpperCase() ? 'w' : 'b';
        board[r*8+f] = { c:c, t: ch.toLowerCase() };
        f++;
      }
    }
  }
  var cast = { wK:false, wQ:false, bK:false, bQ:false };
  if(p[2] && p[2] !== '-'){ cast.wK = p[2].indexOf('K')>=0; cast.wQ = p[2].indexOf('Q')>=0; cast.bK = p[2].indexOf('k')>=0; cast.bQ = p[2].indexOf('q')>=0; }
  return { board:board, turn:p[1] || 'w', castling:cast, ep: (p[3] && p[3] !== '-') ? chSqFromName(p[3]) : -1, half: Number(p[4]||0), full: Number(p[5]||1) };
}

function chSqName(i){ return 'abcdefgh'[i%8] + String(8 - Math.floor(i/8)); }
function chSqFromName(n){ var f='abcdefgh'.indexOf(n[0]); var r=8-Number(n[1]); return r*8+f; }

function chToFen(st){
  var rows = [];
  for(var r=0;r<8;r++){
    var s = '', empty = 0;
    for(var f=0;f<8;f++){
      var p = st.board[r*8+f];
      if(!p){ empty++; continue; }
      if(empty){ s += empty; empty = 0; }
      s += p.c === 'w' ? p.t.toUpperCase() : p.t;
    }
    if(empty) s += empty;
    rows.push(s);
  }
  var c = '';
  if(st.castling.wK) c += 'K';
  if(st.castling.wQ) c += 'Q';
  if(st.castling.bK) c += 'k';
  if(st.castling.bQ) c += 'q';
  return rows.join('/') + ' ' + st.turn + ' ' + (c || '-') + ' ' + (st.ep >= 0 ? chSqName(st.ep) : '-') + ' ' + st.half + ' ' + st.full;
}

function chClone(st){
  return { board: st.board.map(function(p){ return p ? { c:p.c, t:p.t } : null; }),
           turn: st.turn, castling: { wK:st.castling.wK, wQ:st.castling.wQ, bK:st.castling.bK, bQ:st.castling.bQ },
           ep: st.ep, half: st.half, full: st.full };
}

function chOn(i){ return i >= 0 && i < 64; }
function chFile(i){ return i % 8; }
function chRank(i){ return Math.floor(i / 8); }

function chAttacked(st, sq, by){
  var b = st.board, r = chRank(sq), f = chFile(sq);
  /* pawns */
  var pr = by === 'w' ? r + 1 : r - 1;
  for(var df of [-1,1]){
    var ff = f + df;
    if(ff>=0 && ff<8 && pr>=0 && pr<8){
      var p = b[pr*8+ff];
      if(p && p.c === by && p.t === 'p') return true;
    }
  }
  /* knights */
  for(var d of [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]]){
    var rr = r + d[0], ff2 = f + d[1];
    if(rr<0||rr>7||ff2<0||ff2>7) continue;
    var q = b[rr*8+ff2];
    if(q && q.c === by && q.t === 'n') return true;
  }
  /* king */
  for(var dr=-1;dr<=1;dr++) for(var dc=-1;dc<=1;dc++){
    if(!dr && !dc) continue;
    var r2 = r+dr, c2 = f+dc;
    if(r2<0||r2>7||c2<0||c2>7) continue;
    var k = b[r2*8+c2];
    if(k && k.c === by && k.t === 'k') return true;
  }
  /* sliding */
  var dirs = [[-1,0],[1,0],[0,-1],[0,1],[-1,-1],[-1,1],[1,-1],[1,1]];
  for(var i=0;i<dirs.length;i++){
    var dr2 = dirs[i][0], dc2 = dirs[i][1];
    var rr2 = r + dr2, cc2 = f + dc2;
    while(rr2>=0 && rr2<8 && cc2>=0 && cc2<8){
      var s = b[rr2*8+cc2];
      if(s){
        if(s.c === by){
          var diag = dr2 !== 0 && dc2 !== 0;
          if(s.t === 'q' || (diag && s.t === 'b') || (!diag && s.t === 'r')) return true;
        }
        break;
      }
      rr2 += dr2; cc2 += dc2;
    }
  }
  return false;
}

function chKingSq(st, color){
  for(var i=0;i<64;i++){ var p = st.board[i]; if(p && p.c === color && p.t === 'k') return i; }
  return -1;
}

function chPseudo(st, color){
  var out = [], b = st.board;
  for(var i=0;i<64;i++){
    var p = b[i];
    if(!p || p.c !== color) continue;
    var r = chRank(i), f = chFile(i);
    if(p.t === 'p'){
      var dir = color === 'w' ? -1 : 1;
      var startRank = color === 'w' ? 6 : 1;
      var one = (r+dir)*8 + f;
      if(chOn(one) && !b[one]){
        chAddPawn(out, i, one, color, r+dir);
        var two = (r+2*dir)*8 + f;
        if(r === startRank && !b[two]) out.push({ from:i, to:two, piece:'p', dbl:true });
      }
      for(var df of [-1,1]){
        var tf = f + df, tr = r + dir;
        if(tf<0||tf>7||tr<0||tr>7) continue;
        var t2 = tr*8+tf;
        if(b[t2] && b[t2].c !== color) chAddPawn(out, i, t2, color, tr);
        else if(t2 === st.ep) out.push({ from:i, to:t2, piece:'p', ep:true });
      }
    } else if(p.t === 'n'){
      for(var d of [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]]){
        var rr = r+d[0], ff = f+d[1];
        if(rr<0||rr>7||ff<0||ff>7) continue;
        var tt = rr*8+ff;
        if(!b[tt] || b[tt].c !== color) out.push({ from:i, to:tt, piece:'n' });
      }
    } else if(p.t === 'k'){
      for(var dr=-1;dr<=1;dr++) for(var dc=-1;dc<=1;dc++){
        if(!dr && !dc) continue;
        var r3 = r+dr, c3 = f+dc;
        if(r3<0||r3>7||c3<0||c3>7) continue;
        var t3 = r3*8+c3;
        if(!b[t3] || b[t3].c !== color) out.push({ from:i, to:t3, piece:'k' });
      }
      /* castling */
      var home = color === 'w' ? 60 : 4;
      if(i === home && !chAttacked(st, home, color === 'w' ? 'b' : 'w')){
        var kSide = color === 'w' ? st.castling.wK : st.castling.bK;
        var qSide = color === 'w' ? st.castling.wQ : st.castling.bQ;
        var rookK = color === 'w' ? 63 : 7, rookQ = color === 'w' ? 56 : 0;
        if(kSide && !b[home+1] && !b[home+2] && b[rookK] && b[rookK].t === 'r' && b[rookK].c === color &&
           !chAttacked(st, home+1, color === 'w' ? 'b' : 'w') && !chAttacked(st, home+2, color === 'w' ? 'b' : 'w')){
          out.push({ from:i, to:home+2, piece:'k', castle:'k' });
        }
        if(qSide && !b[home-1] && !b[home-2] && !b[home-3] && b[rookQ] && b[rookQ].t === 'r' && b[rookQ].c === color &&
           !chAttacked(st, home-1, color === 'w' ? 'b' : 'w') && !chAttacked(st, home-2, color === 'w' ? 'b' : 'w')){
          out.push({ from:i, to:home-2, piece:'k', castle:'q' });
        }
      }
    } else {
      var dirs = [];
      if(p.t === 'r' || p.t === 'q') dirs = dirs.concat([[-1,0],[1,0],[0,-1],[0,1]]);
      if(p.t === 'b' || p.t === 'q') dirs = dirs.concat([[-1,-1],[-1,1],[1,-1],[1,1]]);
      for(var d2 of dirs){
        var rr2 = r+d2[0], ff2 = f+d2[1];
        while(rr2>=0 && rr2<8 && ff2>=0 && ff2<8){
          var t4 = rr2*8+ff2;
          if(!b[t4]) out.push({ from:i, to:t4, piece:p.t });
          else { if(b[t4].c !== color) out.push({ from:i, to:t4, piece:p.t }); break; }
          rr2 += d2[0]; ff2 += d2[1];
        }
      }
    }
  }
  return out;
}

function chAddPawn(out, from, to, color, rank){
  if(rank === 0 || rank === 7){
    ['q','r','b','n'].forEach(function(pr){ out.push({ from:from, to:to, piece:'p', promo:pr }); });
  } else {
    out.push({ from:from, to:to, piece:'p' });
  }
}

function chApply(st, mv){
  var n = chClone(st);
  var p = n.board[mv.from];
  n.board[mv.from] = null;
  if(mv.ep){ n.board[(chRank(mv.from)*8) + chFile(mv.to)] = null; }
  n.board[mv.to] = { c:p.c, t: mv.promo ? mv.promo : p.t };
  if(mv.castle === 'k'){
    var home = p.c === 'w' ? 60 : 4;
    n.board[home+1] = n.board[home+3]; n.board[home+3] = null;
  }
  if(mv.castle === 'q'){
    var home2 = p.c === 'w' ? 60 : 4;
    n.board[home2-1] = n.board[home2-4]; n.board[home2-4] = null;
  }
  /* castling rights */
  if(p.t === 'k'){ if(p.c === 'w'){ n.castling.wK = false; n.castling.wQ = false; } else { n.castling.bK = false; n.castling.bQ = false; } }
  if(p.t === 'r'){
    if(mv.from === 63) n.castling.wK = false;
    if(mv.from === 56) n.castling.wQ = false;
    if(mv.from === 7) n.castling.bK = false;
    if(mv.from === 0) n.castling.bQ = false;
  }
  if(mv.to === 63) n.castling.wK = false;
  if(mv.to === 56) n.castling.wQ = false;
  if(mv.to === 7) n.castling.bK = false;
  if(mv.to === 0) n.castling.bQ = false;
  /* en passant target */
  n.ep = mv.dbl ? ((chRank(mv.from) + chRank(mv.to)) / 2) * 8 + chFile(mv.from) : -1;
  var captured = st.board[mv.to] || (mv.ep ? true : null);
  n.half = (p.t === 'p' || captured) ? 0 : st.half + 1;
  if(st.turn === 'b') n.full = st.full + 1;
  n.turn = st.turn === 'w' ? 'b' : 'w';
  return n;
}

function chLegal(st, color){
  var out = [];
  var moves = chPseudo(st, color);
  for(var i=0;i<moves.length;i++){
    var nx = chApply(st, moves[i]);
    var k = chKingSq(nx, color);
    if(k >= 0 && !chAttacked(nx, k, color === 'w' ? 'b' : 'w')) out.push(moves[i]);
  }
  return out;
}

function chStatus(st){
  var moves = chLegal(st, st.turn);
  var k = chKingSq(st, st.turn);
  var inCheck = k >= 0 && chAttacked(st, k, st.turn === 'w' ? 'b' : 'w');
  if(!moves.length) return inCheck ? 'checkmate' : 'stalemate';
  if(inCheck) return 'check';
  if(st.half >= 100) return 'draw';
  return 'ok';
}

/* ---------- الواجهة ---------- */
function chMyColor(){
  return me === CH_GAME.white ? 'w' : 'b';
}
function chIsMyTurn(){
  return CH_GAME && CH_GAME.status === 'active' && CH.turn === chMyColor();
}

function renderChess(anim){
  if(!CH || !CH_GAME){ return; }
  var mine = chMyColor();
  var st = chStatus(CH);
  var turnName = CH.turn === 'w' ? nameOf(CH_GAME.white) : nameOf(CH_GAME.black);
  var line = '';
  if(CH_GAME.status === 'checkmate') line = 'كش مات — ' + (CH_GAME.winner ? nameOf(CH_GAME.winner) + ' كسب' : '');
  else if(CH_GAME.status === 'resigned') line = 'انسحاب — ' + (CH_GAME.winner ? nameOf(CH_GAME.winner) + ' كسب' : '');
  else if(CH_GAME.status === 'stalemate' || CH_GAME.status === 'draw') line = 'تعادل';
  else if(st === 'check') line = 'كش! دور ' + turnName;
  else line = CH.turn === mine ? 'دورك' : 'دور ' + turnName;

  var cells = new Array(64);
  var targets = {};
  for(var k=0;k<CH_LEGAL.length;k++){ targets[CH_LEGAL[k].to] = 1; }
  for(var i=0;i<64;i++){
    var p = CH.board[i];
    var light = (chRank(i) + chFile(i)) % 2 === 0;
    var cls = 'sq ' + (light ? 'lt' : 'dk');
    if(CH_LAST && (CH_LAST.from === i || CH_LAST.to === i)) cls += ' last';
    if(CH_SEL === i) cls += ' sel';
    if(targets[i]) cls += (p ? ' cap' : ' dot');
    var sc = 0.9 + chRank(i) * 0.014;
    var dp = (0.05 + chRank(i) * 0.035).toFixed(3);
    cells[i] = '<button class="' + cls + '" data-sq="' + i + '" style="--sc:' + sc.toFixed(3) + ';--dp:' + dp + '">' +
      (p ? '<span class="pc ' + p.c + '">' + pieceSvg(p.c, p.t) + '</span>' : '') +
      '</button>';
  }
  /* بنحدّث المربعات اللي اتغيّرت بس — مش الرقعة كلها كل نقلة */
  var boardEl = $('chBoard');
  if(boardEl.children.length === 64){
    for(var q=0;q<64;q++){
      var el = boardEl.children[q];
      if(el.__h !== cells[q]){ el.__h = cells[q]; el.outerHTML = cells[q]; }
      else {
        var pcEl = el.firstChild;
        if(pcEl && pcEl.classList && pcEl.classList.contains('arrive')) pcEl.classList.remove('arrive');
      }
    }
  } else {
    boardEl.innerHTML = cells.join('');
    for(var w=0;w<64;w++){ boardEl.children[w].__h = cells[w]; }
  }
  $('chTurn').textContent = line;
  $('chTurn').className = 'ch-turn' + (CH_GAME.status === 'active' && CH.turn === mine ? ' you' : '') + (st === 'check' ? ' chk' : '');
  var mv = (CH_GAME.moves || []);
  $('chMoves').textContent = mv.length ? (arNum(mv.length) + ' نقلة') : 'لسه مفيش نقلات';
  $('chOver').hidden = CH_GAME.status === 'active';
  paintChessBadge();
  if(anim) chAnimate(anim);
}

/* ---------- حركة القطع: انتقال ناعم بدل ما تنطّ ---------- */
function chSlideGhost(from, to){
  var board = $('chBoard');
  if(!board) return null;
  var a = board.querySelector('[data-sq="' + from + '"]');
  var b = board.querySelector('[data-sq="' + to + '"]');
  if(!a || !b) return null;
  var dest = b.querySelector('.pc');
  var g = document.createElement('div');
  g.className = 'ch-ghost';
  g.style.left = a.offsetLeft + 'px';
  g.style.top = a.offsetTop + 'px';
  g.style.width = a.offsetWidth + 'px';
  g.style.height = a.offsetHeight + 'px';
  if(dest){
    var c = dest.cloneNode(true);
    c.classList.remove('arrive','landed');
    g.appendChild(c);
    dest.classList.add('arrive');
  }
  board.appendChild(g);
  var dx = b.offsetLeft - a.offsetLeft, dy = b.offsetTop - a.offsetTop;
  requestAnimationFrame(function(){
    g.style.transform = 'translate3d(' + dx + 'px,' + dy + 'px,0)';
  });
  return { g: g, dest: dest };
}
function chFinishSlide(sl){
  if(!sl) return;
  if(sl.g && sl.g.parentNode) sl.g.parentNode.removeChild(sl.g);
  if(sl.dest){ sl.dest.classList.remove('arrive'); sl.dest.classList.add('landed'); }
}
function chAnimate(anim){
  var board = $('chBoard');
  if(!board || !anim) return;
  var b = board.querySelector('[data-sq="' + anim.to + '"]');
  var capEl = null;
  if(anim.cap && b){
    capEl = document.createElement('div');
    capEl.className = 'ch-ghost';
    capEl.style.left = b.offsetLeft + 'px';
    capEl.style.top = b.offsetTop + 'px';
    capEl.style.width = b.offsetWidth + 'px';
    capEl.style.height = b.offsetHeight + 'px';
    capEl.innerHTML = '<span class="pc ' + anim.cap.c + '">' + pieceSvg(anim.cap.c, anim.cap.t) + '</span>';
    board.appendChild(capEl);
  }
  var s1 = chSlideGhost(anim.from, anim.to);
  var s2 = anim.rook ? chSlideGhost(anim.rook.from, anim.rook.to) : null;
  if(capEl) requestAnimationFrame(function(){ capEl.classList.add('land'); });
  var done = false;
  function fin(){
    if(done) return;
    done = true;
    chFinishSlide(s1); chFinishSlide(s2);
    if(capEl && capEl.parentNode) capEl.parentNode.removeChild(capEl);
  }
  if(s1 && s1.g) s1.g.addEventListener('transitionend', fin);
  setTimeout(fin, 190);
}

function markTurnTab(tabId, show){
  var t = $(tabId);
  if(!t) return;
  if(show) t.classList.add('turn-dot'); else t.classList.remove('turn-dot');
}
function paintChessBadge(){
  var open = $('chessPanel') && $('chessPanel').style.display !== 'none';
  var show = !!(CH_GAME && CH_GAME.status === 'active' && me && CH && CH.turn === chMyColor() && !open);
  markTurnTab('tabChess', show);
}

function chSelect(sq){
  if(!chIsMyTurn()) return;
  var p = CH.board[sq];
  if(CH_SEL >= 0){
    var mv = CH_LEGAL.filter(function(m){ return m.to === sq; });
    if(mv.length){
      if(Date.now() < CH_LOCK_UNTIL) return;
      if(mv.length > 1 && mv[0].promo){ chAskPromo(mv); return; }
      chPlay(mv[0]);
      return;
    }
  }
  if(p && p.c === chMyColor()){
    CH_SEL = sq;
    CH_LEGAL = chLegal(CH, chMyColor()).filter(function(m){ return m.from === sq; });
  } else {
    CH_SEL = -1; CH_LEGAL = [];
  }
  renderChess();
}

function chAskPromo(moves){
  CH_PENDING_PROMO = moves;
  $('chPromo').hidden = false;
}

async function chPlay(mv){
  CH_LOCK_UNTIL = Date.now() + 600;
  var prevBoard = CH.board.slice();
  var before = chToFen(CH);
  var next = chApply(CH, mv);
  var st = chStatus(next);
  var patch = {
    fen: chToFen(next),
    turn: next.turn,
    moves: (CH_GAME.moves || []).concat([{ f: chSqName(mv.from), t: chSqName(mv.to), p: mv.promo || mv.piece }]),
    updated_at: new Date().toISOString()
  };
  if(st === 'checkmate'){ patch.status = 'checkmate'; patch.winner = CH.turn === 'w' ? CH_GAME.white : CH_GAME.black; }
  else if(st === 'stalemate'){ patch.status = 'stalemate'; }
  else if(st === 'draw'){ patch.status = 'draw'; }

  var r = await sb.from('chess_games').update(patch).eq('id', CH_GAME.id);
  if(r.error){ sayError('مش قدرت أنقل — جرّب تاني', r.error); return; }
  CH = next;
  CH_SEL = -1; CH_LEGAL = [];
  CH_LAST = { from: mv.from, to: mv.to };
  Object.assign(CH_GAME, patch);
  var anim = { from: mv.from, to: mv.to, cap: prevBoard[mv.to] || null };
  var moving = prevBoard[mv.from];
  if(moving && moving.t === 'k' && Math.abs((mv.from % 8) - (mv.to % 8)) === 2){
    anim.rook = mv.to > mv.from ? { from: mv.to + 1, to: mv.to - 1 } : { from: mv.to - 2, to: mv.to + 1 };
  }
  renderChess(anim);
}

async function chLoad(){
  var r = await sb.from('chess_games').select('*').order('updated_at', { ascending:false }).limit(1);
  var rows = r.data || [];
  if(!rows.length){ await chNewGame(); return; }
  CH_GAME = rows[0];
  CH = chFromFen(CH_GAME.fen);
  CH_SEL = -1; CH_LEGAL = []; CH_LAST = null;
  renderChess();
}

function chDeal(){
  var board = $('chBoard');
  if(!board) return;
  board.classList.add('deal');
  var sqs = board.querySelectorAll('.sq');
  Array.prototype.forEach.call(sqs, function(sq, i){
    var pc = sq.querySelector('.pc');
    if(pc) pc.style.animationDelay = (Math.floor(i / 8) * 55 + (i % 8) * 15) + 'ms';
  });
  setTimeout(function(){
    board.classList.remove('deal');
    Array.prototype.forEach.call(sqs, function(sq){
      var pc = sq.querySelector('.pc');
      if(pc) pc.style.animationDelay = '';
    });
  }, 1300);
}
async function chNewGame(){
  var white = ME_ID, black = HER_ID;
  var row = { white: white, black: black, fen: CH_START, turn: 'w', status: 'active', moves: [] };
  if(CH_GAME){
    var u = await sb.from('chess_games').update(row).eq('id', CH_GAME.id);
    if(!u.error){ CH_GAME = Object.assign({}, CH_GAME, row); CH = chFromFen(CH_START); CH_SEL=-1; CH_LEGAL=[]; CH_LAST=null; renderChess(); chDeal(); return; }
  }
  var r = await sb.from('chess_games').insert(row).select().maybeSingle();
  if(r.error){ sayError('مش قدرت أبدأ لعبة — جرّب تاني', r.error); return; }
  CH_GAME = r.data;
  CH = chFromFen(CH_START);
  CH_SEL = -1; CH_LEGAL = []; CH_LAST = null;
  renderChess();
  chDeal();
}

async function chResign(){
  if(!CH_GAME || CH_GAME.status !== 'active') return;
  askConfirm('متأكد إنك عايز تنسحب؟', async function(){
    var winner = me === CH_GAME.white ? CH_GAME.black : CH_GAME.white;
    var r = await sb.from('chess_games').update({ status:'resigned', winner:winner, updated_at:new Date().toISOString() }).eq('id', CH_GAME.id);
    if(!r.error){ CH_GAME.status = 'resigned'; CH_GAME.winner = winner; renderChess(); }
  });
}

document.addEventListener('click', function(e){
  var sq = e.target.closest('[data-sq]');
  if(sq){ chSelect(Number(sq.getAttribute('data-sq'))); return; }
  var pr = e.target.closest('[data-promo]');
  if(pr){
    var piece = pr.getAttribute('data-promo');
    var mv = CH_PENDING_PROMO.filter(function(m){ return m.promo === piece; })[0];
    $('chPromo').hidden = true;
    CH_PENDING_PROMO = null;
    if(mv) chPlay(mv);
    return;
  }
});


$('tabChess').addEventListener('click', function(){
  chatOpen = false;
  document.querySelectorAll('.tab').forEach(function(t){ t.classList.remove('on'); });
  $('tabChess').classList.add('on');
  $('feedPanel').style.display = 'none';
  $('chatPanel').style.display = 'none';
  $('chessPanel').style.display = 'block';
  $('xoPanel').style.display = 'none';
  $('c4Panel').style.display = 'none';
  if(!CH_GAME){ chLoad(); } else { renderChess(); }
});
$('chNew').addEventListener('click', function(){
  askConfirm('نبدأ لعبة جديدة من الأول؟', function(){ chNewGame(); }, 'ابدأ');
});
$('chResign').addEventListener('click', chResign);

/* ---------- إكس أو ---------- */
var XO_GAME = null, XO_BUSY = false;
var XO_LINES = [[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];
var XO_GLYPH = { x:'✕', o:'◯' };

function xoMyMark(){ return me === XO_GAME.x_player ? 'x' : 'o'; }
function xoNameX(){ return nameOf(XO_GAME.x_player); }
function xoNameO(){ return nameOf(XO_GAME.o_player); }
function xoNameOf(uid){ return uid === XO_GAME.x_player ? xoNameX() : xoNameO(); }
function xoWinLine(b){
  for(var i=0;i<XO_LINES.length;i++){
    var l = XO_LINES[i];
    if(b.charAt(l[0]) !== '.' && b.charAt(l[0]) === b.charAt(l[1]) && b.charAt(l[1]) === b.charAt(l[2])) return l;
  }
  return null;
}

function paintXoLine(wl){
  var el = $('xoLine');
  if(!el) return;
  if(!wl || wl.length !== 3){ el.classList.remove('on'); return; }
  var cells = $('xoBoard').querySelectorAll('[data-xo]');
  if(cells.length !== 9) return;
  var a = cells[wl[0]], c = cells[wl[2]];
  var ax = a.offsetLeft + a.offsetWidth/2, ay = a.offsetTop + a.offsetHeight/2;
  var cx = c.offsetLeft + c.offsetWidth/2, cy = c.offsetTop + c.offsetHeight/2;
  var dx = cx - ax, dy = cy - ay;
  var len = Math.sqrt(dx*dx + dy*dy);
  if(!len) return;
  el.style.left = ax + 'px';
  el.style.top = (ay - 2.5) + 'px';
  el.style.width = len + 'px';
  el.style.transform = 'rotate(' + (Math.atan2(dy, dx) * 180 / Math.PI) + 'deg)';
  el.classList.add('on');
}

function renderXo(){
  if(!XO_GAME) return;
  var b = XO_GAME.board || '.........';
  var mine = xoMyMark();
  var wl = (XO_GAME.win_line && XO_GAME.win_line.length === 3) ? XO_GAME.win_line : null;
  var html = '';
  for(var i=0;i<9;i++){
    var v = b.charAt(i) || '.';
    var cls = 'xo-sq' + (v === 'x' ? ' x' : (v === 'o' ? ' o' : '')) + (wl && wl.indexOf(i) >= 0 ? ' win' : '');
    html += '<button class="' + cls + '" type="button" data-xo="' + i + '" aria-label="' + (v === '.' ? 'فاضي' : v) + '">' + (v === '.' ? '' : XO_GLYPH[v]) + '</button>';
  }
  html += '<div class="xo-line" id="xoLine"></div>';
  $('xoBoard').innerHTML = html;
  $('xoBoard').classList.toggle('locked', XO_GAME.status === 'active' && !!me &&
    (me === XO_GAME.x_player || me === XO_GAME.o_player) &&
    (XO_GAME.turn === 'x' || XO_GAME.turn === 'o') && XO_GAME.turn !== mine);
  $('xoNameX').textContent = xoNameX();
  $('xoNameO').textContent = xoNameO();
  $('xoScoreX').textContent = arNum(XO_GAME.wins_x || 0);
  $('xoScoreO').textContent = arNum(XO_GAME.wins_o || 0);

  var line, cls2 = 'xo-turn';
  if(XO_GAME.status === 'win'){
    line = (XO_GAME.winner === me) ? 'كسبت! 🎉' : (xoNameOf(XO_GAME.winner) + ' كسب');
    if(XO_GAME.winner === me) cls2 += ' you';
  } else if(XO_GAME.status === 'draw'){
    line = 'تعادل';
  } else if(XO_GAME.turn === mine){
    line = 'دورك';
    cls2 += ' you';
  } else {
    line = 'دور ' + (XO_GAME.turn === 'x' ? xoNameX() : xoNameO());
  }
  $('xoTurn').textContent = line;
  $('xoTurn').className = cls2;
  $('xoOver').hidden = XO_GAME.status === 'active';
  $('xoOver').textContent = XO_GAME.status === 'active' ? '' : 'اضغط على لعبة جديدة تلعب تاني';
  paintXoLine(wl);
  paintXoBadge();
}

function markTurnTab(tabId, show){
  var t = $(tabId);
  if(!t) return;
  if(show) t.classList.add('turn-dot'); else t.classList.remove('turn-dot');
}
function paintXoBadge(){
  var open = $('xoPanel') && $('xoPanel').style.display !== 'none';
  var show = !!(XO_GAME && XO_GAME.status === 'active' && me && XO_GAME.turn === xoMyMark() && !open);
  markTurnTab('tabXo', show);
}

async function xoPlay(i){
  if(!XO_GAME || XO_GAME.status !== 'active' || XO_BUSY || !me) return;
  var mine = xoMyMark();
  if(XO_GAME.turn !== mine) return;
  var b = XO_GAME.board || '.........';
  if(b.charAt(i) !== '.') return;
  var nb = b.substring(0, i) + mine + b.substring(i + 1);
  var wl = xoWinLine(nb);
  var patch = { board: nb, updated_at: new Date().toISOString(), moves: (XO_GAME.moves || 0) + 1 };
  if(wl){
    patch.status = 'win';
    patch.winner = me;
    patch.win_line = wl;
    if(mine === 'x') patch.wins_x = (XO_GAME.wins_x || 0) + 1;
    else patch.wins_o = (XO_GAME.wins_o || 0) + 1;
  } else if(nb.indexOf('.') < 0){
    patch.status = 'draw';
    patch.win_line = null;
  } else {
    patch.turn = (mine === 'x' ? 'o' : 'x');
  }
  XO_BUSY = true;
  Object.assign(XO_GAME, patch);
  renderXo();
  var r = await sb.from('xo_games').update(patch).eq('id', XO_GAME.id);
  XO_BUSY = false;
  if(r.error){
    sayError('مش قدرت أسجّل النقلة — جرّب تاني', r.error);
    await xoLoad();
  }
}

async function xoLoad(){
  var r = await sb.from('xo_games').select('*').order('updated_at', { ascending:false }).limit(1);
  if(r.error){
    $('xoTurn').textContent = 'مش قادر أجيب اللعبة: ' + r.error.message;
    return;
  }
  var rows = r.data || [];
  if(!rows.length){ await xoNewGame(); return; }
  XO_GAME = rows[0];
  renderXo();
}

async function xoNewGame(){
  var row = { x_player: ME_ID, o_player: HER_ID, board: '.........', turn: 'x', status: 'active', winner: null, win_line: null, moves: 0 };
  if(XO_GAME){
    row.wins_x = XO_GAME.wins_x || 0;
    row.wins_o = XO_GAME.wins_o || 0;
    var u = await sb.from('xo_games').update(row).eq('id', XO_GAME.id);
    if(!u.error){ XO_GAME = Object.assign({}, XO_GAME, row); renderXo(); return; }
  }
  var r = await sb.from('xo_games').insert(row).select().maybeSingle();
  if(r.error){
    $('xoTurn').textContent = 'مش قدرت أبدأ: ' + r.error.message;
    return;
  }
  XO_GAME = r.data;
  renderXo();
}

document.addEventListener('click', function(e){
  var c = e.target.closest('[data-xo]');
  if(c){ xoPlay(Number(c.getAttribute('data-xo'))); return; }
});

$('tabXo').addEventListener('click', function(){
  chatOpen = false;
  document.querySelectorAll('.tab').forEach(function(t){ t.classList.remove('on'); });
  $('tabXo').classList.add('on');
  $('feedPanel').style.display = 'none';
  $('chatPanel').style.display = 'none';
  $('chessPanel').style.display = 'none';
  $('xoPanel').style.display = 'block';
  $('c4Panel').style.display = 'none';
  if(!XO_GAME){ xoLoad(); } else { renderXo(); }
  paintXoBadge(); paintC4Badge();
});
$('xoNew').addEventListener('click', function(){
  askConfirm('نبدأ لعبة إكس أو جديدة؟', function(){ xoNewGame(); }, 'ابدأ');
});

/* ---------- الأربعة (Connect Four) ---------- */
var C4 = null, C4_BUSY = false;
var C4_ROWS = 6, C4_COLS = 7;
var C4_DIRS = [[0,1],[1,0],[1,1],[1,-1]];
function c4Empty(){ var out=''; for(var i=0;i<42;i++){ out += '.'; } return out; }
var C4_PANELS = ['feedPanel','chatPanel','gamesPanel','chessPanel','xoPanel','c4Panel','dmPanel','domPanel','bgPanel','otPanel'];
/* كل ضغطة على تاب تخفي كل البانلات الأول، وكل هاندلر بيوري بتاعه */
document.addEventListener('click', function(e){
  var t = e.target.closest ? e.target.closest('.tab') : null;
  if(!t) return;
  C4_PANELS.forEach(function(id){ var el = $(id); if(el) el.style.display = 'none'; });
  document.body.classList.toggle('chat-mode', t.id === 'tabChat');
}, true);

/* حركة دخول المحتوى لما تفتح تاب */
var TAB_PANEL = {tabFeed:'feedPanel',tabChat:'chatPanel',tabGames:'gamesPanel',tabChess:'chessPanel',tabXo:'xoPanel',tabC4:'c4Panel',tabDm:'dmPanel',tabDom:'domPanel',tabBg:'bgPanel',tabOt:'otPanel'};
function playIn(el){
  if(!el || !el.classList) return;
  /* ١٨٧: تبديل سريع كان بيخلي أكتر من بانل بيتحرك في نفس الوقت */
  document.querySelectorAll('section.anim-in').forEach(function(x){ if(x !== el) x.classList.remove('anim-in'); });
  el.classList.remove('anim-in');
  void el.offsetWidth;
  el.classList.add('anim-in');
  setTimeout(function(){
    document.querySelectorAll('section.anim-in').forEach(function(x){ x.classList.remove('anim-in'); });
  }, 1100);
}
document.addEventListener('click', function(e){
  var t = e.target.closest ? e.target.closest('.tab') : null;
  if(!t) return;
  var p = $(TAB_PANEL[t.id] || 'feedPanel');
  if(p) playIn(p);
}, false);

/* شريط التابات: يزحف على التاب المفتوح ويبان إن فيه تابات كمان */
(function(){
  var rail = document.querySelector('.tabs');
  if(!rail) return;
  rail.addEventListener('click', function(e){
    var t = e.target.closest ? e.target.closest('.tab') : null;
    if(!t) return;
    var r = t.getBoundingClientRect(), rr = rail.getBoundingClientRect(), d = 0;
    if(r.left < rr.left + 14) d = r.left - rr.left - 16;
    else if(r.right > rr.right - 14) d = r.right - rr.right + 16;
    if(d && rail.scrollBy) rail.scrollBy({ left: d, behavior: 'smooth' });
  });
  var active = rail.querySelector('.tab.on');
  if(active){
    var ar = active.getBoundingClientRect(), rr2 = rail.getBoundingClientRect();
    var d2 = 0;
    if(ar.left < rr2.left + 14) d2 = ar.left - rr2.left - 16;
    else if(ar.right > rr2.right - 14) d2 = ar.right - rr2.right + 16;
    if(d2 && rail.scrollBy) rail.scrollBy({ left: d2 });
  }
})();

function c4MySlot(){ return me === C4.p1 ? 1 : 2; }
function c4NameOfSlot(slot){ return nameOf(slot === 1 ? C4.p1 : C4.p2); }
function c4At(board, i){ return board.charAt(i) || '.'; }

function c4DropRow(board, col){
  for(var r = C4_ROWS - 1; r >= 0; r--){
    if(c4At(board, r * C4_COLS + col) === '.') return r;
  }
  return -1;
}

function c4WinFrom(board, idx, slot){
  var mark = String(slot);
  var col = idx % C4_COLS, row = Math.floor(idx / C4_COLS);
  for(var d = 0; d < C4_DIRS.length; d++){
    var dr = C4_DIRS[d][0], dc = C4_DIRS[d][1];
    var neg = [], pos = [];
    var r = row - dr, c = col - dc;
    while(r >= 0 && r < C4_ROWS && c >= 0 && c < C4_COLS && c4At(board, r*C4_COLS + c) === mark){
      neg.unshift(r*C4_COLS + c); r -= dr; c -= dc;
    }
    r = row + dr; c = col + dc;
    while(r >= 0 && r < C4_ROWS && c >= 0 && c < C4_COLS && c4At(board, r*C4_COLS + c) === mark){
      pos.push(r*C4_COLS + c); r += dr; c += dc;
    }
    var line = neg.concat([idx]).concat(pos);
    if(line.length >= 4) return line.slice(0, 4);
  }
  return null;
}

function paintC4Line(wl){
  var el = $('c4Line');
  if(!el) return;
  if(!wl || wl.length !== 4){ el.classList.remove('on'); return; }
  var cells = $('c4Board').querySelectorAll('[data-c4]');
  if(cells.length !== 42) return;
  var a = cells[wl[0]], c = cells[wl[3]];
  var ax = a.offsetLeft + a.offsetWidth/2, ay = a.offsetTop + a.offsetHeight/2;
  var cx = c.offsetLeft + c.offsetWidth/2, cy = c.offsetTop + c.offsetHeight/2;
  var dx = cx - ax, dy = cy - ay, len = Math.sqrt(dx*dx + dy*dy);
  if(!len) return;
  el.style.left = ax + 'px';
  el.style.top = (ay - 3) + 'px';
  el.style.width = len + 'px';
  el.style.transform = 'rotate(' + (Math.atan2(dy, dx) * 180 / Math.PI) + 'deg)';
  el.classList.add('on');
}

function renderC4(){
  if(!C4) return;
  var board = C4.board || c4Empty();
  var mySlot = c4MySlot();
  var wl = (C4.win_line && C4.win_line.length === 4) ? C4.win_line : null;
  var html = '';
  for(var i = 0; i < 42; i++){
    var v = c4At(board, i);
    var cls = 'c4-cell' + (v === '1' ? ' p1' : (v === '2' ? ' p2' : '')) + (wl && wl.indexOf(i) >= 0 ? ' win' : '');
    html += '<button class="' + cls + '" type="button" data-c4="' + (i % C4_COLS) + '" aria-label="' + (v === '.' ? 'فاضي' : (v === '1' ? 'واحد' : 'اتنين')) + '"></button>';
  }
  html += '<div class="c4-line" id="c4Line"></div>';
  $('c4Board').innerHTML = html;
  $('c4Board').classList.toggle('locked', C4.status === 'active' && !!me &&
    (me === C4.p1 || me === C4.p2) &&
    (C4.turn === 1 || C4.turn === 2) && C4.turn !== mySlot);
  $('c4NameP1').textContent = c4NameOfSlot(1);
  $('c4NameP2').textContent = c4NameOfSlot(2);
  $('c4ScoreP1').textContent = arNum(C4.wins_p1 || 0);
  $('c4ScoreP2').textContent = arNum(C4.wins_p2 || 0);

  var line, cls2 = 'c4-turn';
  if(C4.status === 'win'){
    line = (C4.winner === me) ? 'كسبت! 🎉' : (nameOf(C4.winner) + ' كسب');
    if(C4.winner === me) cls2 += ' you';
  } else if(C4.status === 'draw'){
    line = 'تعادل — الشبكة اتملت';
  } else if(C4.turn === mySlot){
    line = 'دورك';
    cls2 += ' you';
  } else {
    line = 'دور ' + c4NameOfSlot(C4.turn);
  }
  $('c4Turn').textContent = line;
  $('c4Turn').className = cls2;
  $('c4Over').hidden = C4.status === 'active';
  $('c4Over').textContent = C4.status === 'active' ? '' : 'اضغط على لعبة جديدة تلعب تاني';
  paintC4Line(wl);
  paintC4Badge();
}

function markTurnTab(tabId, show){
  var t = $(tabId);
  if(!t) return;
  if(show) t.classList.add('turn-dot'); else t.classList.remove('turn-dot');
}
function paintC4Badge(){
  var open = $('c4Panel') && $('c4Panel').style.display !== 'none';
  var show = !!(C4 && C4.status === 'active' && me && C4.turn === c4MySlot() && !open);
  markTurnTab('tabC4', show);
}

async function c4Play(col){
  if(!C4 || C4.status !== 'active' || C4_BUSY || !me) return;
  var slot = c4MySlot();
  if(C4.turn !== slot) return;
  var board = C4.board || c4Empty();
  var row = c4DropRow(board, col);
  if(row < 0) return;
  var idx = row * C4_COLS + col;
  var arr = board.split('');
  arr[idx] = String(slot);
  var nb = arr.join('');
  var win = c4WinFrom(nb, idx, slot);
  var patch = { board: nb, updated_at: new Date().toISOString(), moves: (C4.moves || 0) + 1 };
  if(win){
    patch.status = 'win';
    patch.winner = me;
    patch.win_line = win;
    if(slot === 1) patch.wins_p1 = (C4.wins_p1 || 0) + 1; else patch.wins_p2 = (C4.wins_p2 || 0) + 1;
  } else if(nb.indexOf('.') < 0){
    patch.status = 'draw';
    patch.win_line = null;
  } else {
    patch.turn = slot === 1 ? 2 : 1;
  }
  C4_BUSY = true;
  Object.assign(C4, patch);
  renderC4();
  var r = await sb.from('c4_games').update(patch).eq('id', C4.id);
  C4_BUSY = false;
  if(r.error){
    sayError('مش قدرت أنزل القطعة — جرّب تاني', r.error);
    await c4Load();
  }
}

async function c4Load(){
  var r = await sb.from('c4_games').select('*').order('updated_at', { ascending:false }).limit(1);
  if(r.error){ $('c4Turn').textContent = 'مش قادر أجيب اللعبة: ' + r.error.message; return; }
  var rows = r.data || [];
  if(!rows.length){ await c4NewGame(); return; }
  C4 = rows[0];
  renderC4();
}

async function c4NewGame(){
  var row = { p1: ME_ID, p2: HER_ID, board: c4Empty(), turn: 1, status: 'active', winner: null, win_line: null, moves: 0 };
  if(C4){
    row.wins_p1 = C4.wins_p1 || 0;
    row.wins_p2 = C4.wins_p2 || 0;
    var u = await sb.from('c4_games').update(row).eq('id', C4.id);
    if(!u.error){ C4 = Object.assign({}, C4, row); renderC4(); return; }
  }
  var r = await sb.from('c4_games').insert(row).select().maybeSingle();
  if(r.error){ $('c4Turn').textContent = 'مش قدرت أبدأ: ' + r.error.message; return; }
  C4 = r.data;
  renderC4();
}

document.addEventListener('click', function(e){
  var c = e.target.closest ? e.target.closest('[data-c4]') : null;
  if(c){ c4Play(Number(c.getAttribute('data-c4'))); }
});

$('tabC4').addEventListener('click', function(){
  chatOpen = false;
  document.querySelectorAll('.tab').forEach(function(t){ t.classList.remove('on'); });
  $('tabC4').classList.add('on');
  $('c4Panel').style.display = 'block';
  if(!C4){ c4Load(); } else { renderC4(); }
  paintC4Badge();
});
$('c4New').addEventListener('click', function(){
  askConfirm('نبدأ لعبة «الأربعة» جديدة؟', function(){ c4NewGame(); }, 'ابدأ');
});

/* خلي التاب اللي اتضغط يبان وسط الشريط على الموبايل */
document.querySelectorAll('.tab').forEach(function(t){
  t.addEventListener('click', function(){
    try{ t.scrollIntoView({ inline:'center', block:'nearest' }); }catch(e){}
  });
});

/* ---------- الداما ---------- */
var D = null, D_BUSY = false;
var D_SEL = -1, D_LEGAL = [], D_WORK = null, D_CHAIN = false;
var D_PANELS = ['feedPanel','chatPanel','chessPanel','xoPanel','c4Panel','dmPanel'];

function dEmpty(){
  var out = '';
  for(var r = 0; r < 8; r++){
    for(var c = 0; c < 8; c++){
      var dark = ((r + c) % 2) === 1;
      var ch = '.';
      if(dark){
        if(r <= 2) ch = '2';
        else if(r >= 5) ch = '1';
      }
      out += ch;
    }
  }
  return out;
}
function dSlotOf(ch){ return (ch === '1' || ch === '3') ? 1 : ((ch === '2' || ch === '4') ? 2 : 0); }
function dIsKing(ch){ return ch === '3' || ch === '4'; }
function dEnemy(slot){ return slot === 1 ? 2 : 1; }
function dMySlot(){ return me === D.p1 ? 1 : 2; }
function dNameOfSlot(slot){ return nameOf(slot === 1 ? D.p1 : D.p2); }
function dBoardNow(){ return D_WORK || D.board || dEmpty(); }

function dMovesFrom(board, idx){
  var ch = board.charAt(idx), slot = dSlotOf(ch);
  var res = { steps:[], jumps:[] };
  if(!slot) return res;
  var r = Math.floor(idx / 8), c = idx % 8;
  var dirs = dIsKing(ch) ? [-1, 1] : (slot === 1 ? [-1] : [1]);
  for(var k = 0; k < dirs.length; k++){
    var dr = dirs[k];
    for(var sgn = -1; sgn <= 1; sgn += 2){
      var r1 = r + dr, c1 = c + sgn;
      if(r1 < 0 || r1 > 7 || c1 < 0 || c1 > 7) continue;
      var i1 = r1 * 8 + c1, ch1 = board.charAt(i1);
      if(ch1 === '.'){ res.steps.push(i1); continue; }
      if(dSlotOf(ch1) !== dEnemy(slot)) continue;
      var r2 = r1 + dr, c2 = c1 + sgn;
      if(r2 < 0 || r2 > 7 || c2 < 0 || c2 > 7) continue;
      var i2 = r2 * 8 + c2;
      if(board.charAt(i2) === '.') res.jumps.push({ to:i2, over:i1 });
    }
  }
  return res;
}

function dAllMoves(board, slot){
  var steps = [], jumps = [];
  for(var i = 0; i < 64; i++){
    if(dSlotOf(board.charAt(i)) !== slot) continue;
    var m = dMovesFrom(board, i);
    for(var a = 0; a < m.jumps.length; a++) jumps.push({ from:i, to:m.jumps[a].to, over:m.jumps[a].over });
    for(var b = 0; b < m.steps.length; b++) steps.push({ from:i, to:m.steps[b], over:-1 });
  }
  return { steps:steps, jumps:jumps };
}

function dApply(board, from, to, over, slot){
  var arr = board.split('');
  var ch = arr[from];
  arr[from] = '.';
  if(over >= 0) arr[over] = '.';
  var r = Math.floor(to / 8), promoted = false;
  if(!dIsKing(ch)){
    if(slot === 1 && r === 0){ ch = '3'; promoted = true; }
    if(slot === 2 && r === 7){ ch = '4'; promoted = true; }
  }
  arr[to] = ch;
  return { board: arr.join(''), promoted: promoted };
}

function dCount(board, slot){
  var n = 0;
  for(var i = 0; i < 64; i++){ if(dSlotOf(board.charAt(i)) === slot) n++; }
  return n;
}

function renderDm(){
  if(!D) return;
  var board = dBoardNow();
  var mySlot = dMySlot();
  var active = D.status === 'active';
  var canPlay = active && D.turn === mySlot && !D_BUSY;
  var html = '';
  for(var i = 0; i < 64; i++){
    var r = Math.floor(i / 8), c = i % 8;
    var dark = ((r + c) % 2) === 1;
    var ch = board.charAt(i);
    var slot = dSlotOf(ch);
    var cls = 'dm-sq' + (dark ? ' dk' : '');
    if(i === D_SEL) cls += ' sel';
    if(canPlay && D_LEGAL.some(function(m){ return m.to === i; })) cls += ' can' + (ch !== '.' ? ' has' : '');
    var piece = '';
    if(slot){
      piece = '<span class="dm-pc p' + slot + (dIsKing(ch) ? ' king' : '') + '">' + (dIsKing(ch) ? '♛' : '') + '</span>';
    }
    html += '<button class="' + cls + '" type="button" data-dm="' + i + '">' + piece + '</button>';
  }
  $('dmBoard').innerHTML = html;
  $('dmBoard').classList.toggle('locked', active && !!me &&
    (me === D.p1 || me === D.p2) && (D.turn === 1 || D.turn === 2) && D.turn !== mySlot);
  $('dmNameP1').textContent = dNameOfSlot(1);
  $('dmNameP2').textContent = dNameOfSlot(2);
  $('dmScoreP1').textContent = arNum(D.wins_p1 || 0);
  $('dmScoreP2').textContent = arNum(D.wins_p2 || 0);

  var line, cls2 = 'dm-turn';
  if(D.status === 'win'){
    line = (D.winner === me) ? 'كسبت! 🎉' : (nameOf(D.winner) + ' كسب');
    if(D.winner === me) cls2 += ' you';
  } else if(D.turn === mySlot){
    line = D_CHAIN ? 'كمّل الأكل' : 'دورك';
    cls2 += ' you';
  } else {
    line = 'دور ' + dNameOfSlot(D.turn);
  }
  $('dmTurn').textContent = line;
  $('dmTurn').className = cls2;
  $('dmOver').hidden = D.status === 'active';
  $('dmOver').textContent = D.status === 'active' ? '' : 'اضغط على لعبة جديدة تلعب تاني';
  paintDmBadge();
}

function markTurnTab(tabId, show){
  var t = $(tabId);
  if(!t) return;
  if(show) t.classList.add('turn-dot'); else t.classList.remove('turn-dot');
}
function paintDmBadge(){
  var open = $('dmPanel') && $('dmPanel').style.display !== 'none';
  var show = !!(D && D.status === 'active' && me && D.turn === dMySlot() && !open);
  markTurnTab('tabDm', show);
}

function dSelect(i){
  if(!D || D.status !== 'active' || D_BUSY || !me) return;
  var mySlot = dMySlot();
  if(D.turn !== mySlot) return;
  var board = dBoardNow();
  var ch = board.charAt(i);

  if(D_SEL >= 0){
    var mv = D_LEGAL.filter(function(m){ return m.to === i; })[0];
    if(mv){ dPlay(mv); return; }
  }
  if(dSlotOf(ch) !== mySlot){ D_SEL = -1; D_LEGAL = []; renderDm(); return; }
  if(D_CHAIN){ return; }

  var all = dAllMoves(board, mySlot);
  var opts = all.jumps.length
    ? all.jumps.filter(function(m){ return m.from === i; })
    : all.steps.filter(function(m){ return m.from === i; });
  D_SEL = i;
  D_LEGAL = opts;
  renderDm();
}

async function dPlay(mv){
  var mySlot = dMySlot();
  var board = dBoardNow();
  var res = dApply(board, mv.from, mv.to, mv.over, mySlot);
  var more = [];
  if(mv.over >= 0 && !res.promoted){
    var m = dMovesFrom(res.board, mv.to);
    more = m.jumps.map(function(j){ return { from:mv.to, to:j.to, over:j.over }; });
  }
  if(more.length){
    D_WORK = res.board;
    D_CHAIN = true;
    D_SEL = mv.to;
    D_LEGAL = more;
    renderDm();
    return;
  }

  var next = res.board;
  var opp = dEnemy(mySlot);
  var oppPieces = dCount(next, opp);
  var oppMoves = dAllMoves(next, opp);
  var patch = { board: next, updated_at: new Date().toISOString(), moves: (D.moves || 0) + 1 };
  var oppStuck = (oppPieces === 0) || (oppMoves.jumps.length === 0 && oppMoves.steps.length === 0);
  if(oppStuck){
    patch.status = 'win';
    patch.winner = me;
    if(mySlot === 1) patch.wins_p1 = (D.wins_p1 || 0) + 1; else patch.wins_p2 = (D.wins_p2 || 0) + 1;
  } else {
    patch.turn = opp;
  }
  D_BUSY = true;
  Object.assign(D, patch);
  D_WORK = null; D_CHAIN = false; D_SEL = -1; D_LEGAL = [];
  renderDm();
  var r = await sb.from('dama_games').update(patch).eq('id', D.id);
  D_BUSY = false;
  if(r.error){
    sayError('مش قدرت أنقل — جرّب تاني', r.error);
    await dmLoad();
  }
}

async function dmLoad(){
  var r = await sb.from('dama_games').select('*').order('updated_at', { ascending:false }).limit(1);
  if(r.error){ $('dmTurn').textContent = 'مش قادر أجيب اللعبة: ' + r.error.message; return; }
  var rows = r.data || [];
  if(!rows.length){ await dmNewGame(); return; }
  D = rows[0];
  D_SEL = -1; D_LEGAL = []; D_WORK = null; D_CHAIN = false;
  renderDm();
}

async function dmNewGame(){
  var row = { p1: ME_ID, p2: HER_ID, board: dEmpty(), turn: 1, status: 'active', winner: null, moves: 0 };
  if(D){
    row.wins_p1 = D.wins_p1 || 0;
    row.wins_p2 = D.wins_p2 || 0;
    var u = await sb.from('dama_games').update(row).eq('id', D.id);
    if(!u.error){ D = Object.assign({}, D, row); D_SEL = -1; D_LEGAL = []; D_WORK = null; D_CHAIN = false; renderDm(); return; }
  }
  var r = await sb.from('dama_games').insert(row).select().maybeSingle();
  if(r.error){ $('dmTurn').textContent = 'مش قدرت أبدأ: ' + r.error.message; return; }
  D = r.data;
  D_SEL = -1; D_LEGAL = []; D_WORK = null; D_CHAIN = false;
  renderDm();
}

document.addEventListener('click', function(e){
  var c = e.target.closest ? e.target.closest('[data-dm]') : null;
  if(c){ dSelect(Number(c.getAttribute('data-dm'))); }
});

$('tabDm').addEventListener('click', function(){
  chatOpen = false;
  document.querySelectorAll('.tab').forEach(function(t){ t.classList.remove('on'); });
  $('tabDm').classList.add('on');
  $('dmPanel').style.display = 'block';
  if(!D){ dmLoad(); } else { renderDm(); }
  paintDmBadge();
});
$('dmNew').addEventListener('click', function(){
  askConfirm('نبدأ لعبة داما جديدة؟', function(){ dmNewGame(); }, 'ابدأ');
});

/* ---------- الدومنة ---------- */
var DOM = null, DOM_BUSY = false;

function domPips(n){
  var map = { 0:[], 1:[4], 2:[0,8], 3:[0,4,8], 4:[0,2,6,8], 5:[0,2,4,6,8], 6:[0,2,3,5,6,8] };
  var on = map[n] || [];
  var out = '';
  for(var i = 0; i < 9; i++) out += '<i class="' + (on.indexOf(i) >= 0 ? 'on' : '') + '"></i>';
  return out;
}
function domHalf(n){ return '<span class="dh">' + domPips(n) + '</span>'; }
function domTileHtml(a, b, attrs, cls){
  return '<button class="dom-t ' + (cls || '') + '" type="button" ' + (attrs || '') + '>' + domHalf(a) + domHalf(b) + '</button>';
}
function domSet(str){ return (str || '').trim() ? str.trim().split(/\s+/) : []; }
function domFullSet(){
  var out = [];
  for(var a = 0; a <= 6; a++) for(var b = a; b <= 6; b++) out.push('' + a + b);
  return out;
}
function domShuffle(arr){
  for(var i = arr.length - 1; i > 0; i--){
    var j = Math.floor(Math.random() * (i + 1));
    var t = arr[i]; arr[i] = arr[j]; arr[j] = t;
  }
  return arr;
}
function domMySlot(){ return me === DOM.p1 ? 1 : 2; }
function domMyHand(){ return domSet(domMySlot() === 1 ? DOM.hand1 : DOM.hand2); }
function domHandKey(){ return domMySlot() === 1 ? 'hand1' : 'hand2'; }
function domOtherHand(){ return domSet(domMySlot() === 1 ? DOM.hand2 : DOM.hand1); }
function domNameOfSlot(slot){ return nameOf(slot === 1 ? DOM.p1 : DOM.p2); }
function domPipsOf(tile){ return Number(tile.charAt(0)) + Number(tile.charAt(1)); }
function domHandPips(hand){ var n = 0; for(var i = 0; i < hand.length; i++) n += domPipsOf(hand[i]); return n; }
function domChainList(){ return domSet(DOM.chain); }
function domCanPlayWith(tile){
  var a = Number(tile.charAt(0)), b = Number(tile.charAt(1));
  var chain = domChainList();
  if(!chain.length) return true;
  return a === DOM.open_left || b === DOM.open_left || a === DOM.open_right || b === DOM.open_right;
}
function domPlayableIdx(hand){
  var out = [];
  for(var i = 0; i < hand.length; i++) if(domCanPlayWith(hand[i])) out.push(i);
  return out;
}

function domOpenMode(){
  try{ return localStorage.getItem('m_dom_open') === '1'; }catch(e){ return false; }
}
function domTile(a, b, attrs, cls){ return domTileHtml(a, b, attrs, cls); }
function domTilesFrom(list){ return list.map(function(t){ return domTile(t.charAt(0), t.charAt(1)); }).join(''); }
function domDealAnim(){
  var hosts = [$('domHand'), $('domOtherHand')];
  hosts.forEach(function(h){
    if(!h) return;
    Array.prototype.forEach.call(h.querySelectorAll('.dom-t'), function(el, i){
      el.classList.add('deal');
      el.style.animationDelay = (i * 40) + 'ms';
    });
  });
  setTimeout(function(){
    document.querySelectorAll('.dom-t.deal').forEach(function(el){ el.classList.remove('deal'); el.style.animationDelay = ''; });
  }, 1100);
}
function renderDom(opts){
  if(!DOM) return;
  opts = opts || {};
  var mySlot = domMySlot();
  var hand = domMyHand();
  var active = DOM.status === 'active';
  var myTurn = active && DOM.turn === mySlot && !DOM_BUSY;
  var playable = myTurn ? domPlayableIdx(hand) : [];

  $('domNameP1').textContent = domNameOfSlot(1);
  $('domNameP2').textContent = domNameOfSlot(2);
  $('domScoreP1').textContent = arNum(DOM.wins_p1 || 0);
  $('domScoreP2').textContent = arNum(DOM.wins_p2 || 0);
  $('domStock').textContent = 'في السحب: ' + arNum(domSet(DOM.stock).length);
  $('domOther').textContent = 'مع ' + domNameOfSlot(mySlot === 1 ? 2 : 1) + ': ' + arNum(domOtherHand().length) + ' بلاطة';

  var otherSlot = mySlot === 1 ? 2 : 1;
  $('domOpp').innerHTML = '<span class="dom-av' + (DOM.status === 'active' && DOM.turn === otherSlot ? ' turn' : '') + '">' +
    esc(nameOf(otherSlot === 1 ? DOM.p1 : DOM.p2).charAt(0)) + '</span><b>' +
    esc(nameOf(otherSlot === 1 ? DOM.p1 : DOM.p2)) + '</b>';
  var openMode = domOpenMode();
  $('domEye').classList.toggle('on', openMode);
  $('domEye').textContent = openMode ? '👁 الوضع المفتوح شغال' : '👁 وضع مفتوح';
  var oh = $('domOtherHand');
  oh.hidden = !openMode;
  if(openMode) oh.innerHTML = domOtherHand().length ? domTilesFrom(domOtherHand()) : '<span class="dom-empty">إيدها فاضية</span>';
  var sr = $('domStockRow');
  sr.hidden = !openMode;
  if(openMode){
    var stockList = domSet(DOM.stock);
    sr.innerHTML = stockList.length ? domTilesFrom(stockList) : '<span class="dom-empty">السحب فاضي</span>';
  }

  var chain = domChainList();
  $('domChain').innerHTML = chain.length
    ? chain.map(function(t){ var p = t.split('-'); return domTileHtml(p[0], p[1], '', opts.put && t === chain[chain.length - 1] ? 'put' : ''); }).join('')
    : '<span class="dom-empty">لسه مفيش بلاطة على الطاولة</span>';

  $('domHand').innerHTML = hand.length
    ? hand.map(function(t, i){
        var a = Number(t.charAt(0)), b = Number(t.charAt(1));
        var cls = playable.indexOf(i) >= 0 ? 'play' : '';
        return domTileHtml(a, b, 'data-dom="' + i + '"', cls);
      }).join('')
    : '<span class="dom-empty">إيدك فاضية</span>';

  $('domHand').classList.toggle('locked', active && !!me &&
    (me === DOM.p1 || me === DOM.p2) &&
    (DOM.turn === 1 || DOM.turn === 2) && DOM.turn !== mySlot);

  var line, cls2 = 'dom-turn';
  if(DOM.status === 'win'){
    line = (DOM.winner === me) ? 'كسبت! 🎉' : (nameOf(DOM.winner) + ' كسب');
    if(DOM.winner === me) cls2 += ' you';
  } else if(DOM.turn === mySlot){
    line = 'دورك';
    cls2 += ' you';
  } else {
    line = 'دور ' + domNameOfSlot(DOM.turn);
  }
  $('domTurn').textContent = line;
  $('domTurn').className = cls2;

  var noMove = myTurn && playable.length === 0;
  var stockLeft = domSet(DOM.stock).length;
  $('domDraw').hidden = !(noMove && stockLeft > 0);
  $('domPass').hidden = !(noMove && stockLeft === 0);
  $('domNew').hidden = active;
  $('domOver').hidden = active;
  $('domOver').textContent = active ? '' : 'اضغط على لعبة جديدة تلعب تاني';
  paintDomBadge();
  if(opts.deal) domDealAnim();
  if(opts.draw){
    var hh = $('domHand');
    var lastTile = hh ? hh.querySelector('.dom-t:last-child') : null;
    if(lastTile) lastTile.classList.add('deal');
  }
}

function markTurnTab(tabId, show){
  var t = $(tabId);
  if(!t) return;
  if(show) t.classList.add('turn-dot'); else t.classList.remove('turn-dot');
}
function paintDomBadge(){
  var open = $('domPanel') && $('domPanel').style.display !== 'none';
  var show = !!(DOM && DOM.status === 'active' && me && DOM.turn === domMySlot() && !open);
  markTurnTab('tabDom', show);
}

async function domPlay(idx){
  if(!DOM || DOM.status !== 'active' || DOM_BUSY || !me) return;
  if(DOM.turn !== domMySlot()) return;
  var hand = domMyHand();
  var tile = hand[idx];
  if(!tile || !domCanPlayWith(tile)) return;
  var a = Number(tile.charAt(0)), b = Number(tile.charAt(1));
  var chain = domChainList();
  var patch = {};
  var newHand = hand.slice();
  newHand.splice(idx, 1);

  if(!chain.length){
    patch.chain = a + '-' + b;
    patch.open_left = a;
    patch.open_right = b;
  } else {
    var L = DOM.open_left, R = DOM.open_right;
    var placed = false;
    if(a === R || b === R){
      var right = (a === R) ? (a + '-' + b) : (b + '-' + a);
      chain.push(right);
      patch.open_right = (a === R) ? b : a;
      placed = true;
    } else if(a === L || b === L){
      var left = (b === L) ? (a + '-' + b) : (b + '-' + a);
      chain.unshift(left);
      patch.open_left = (b === L) ? a : b;
      placed = true;
    }
    if(!placed) return;
    patch.chain = chain.join(' ');
  }

  var mySlot = domMySlot();
  patch[domHandKey()] = newHand.join(' ');
  patch.updated_at = new Date().toISOString();
  patch.moves = (DOM.moves || 0) + 1;
  patch.passes = 0;

  if(!newHand.length){
    patch.status = 'win';
    patch.winner = me;
    if(mySlot === 1) patch.wins_p1 = (DOM.wins_p1 || 0) + 1; else patch.wins_p2 = (DOM.wins_p2 || 0) + 1;
  } else {
    patch.turn = mySlot === 1 ? 2 : 1;
  }

  DOM_BUSY = true;
  Object.assign(DOM, patch);
  renderDom({ put: true });
  var r = await sb.from('dom_games').update(patch).eq('id', DOM.id);
  DOM_BUSY = false;
  if(r.error){ sayError('مش قدرت ألعب البلاطة — جرّب تاني', r.error); await domLoad(); }
}

async function domDraw(){
  if(!DOM || DOM.status !== 'active' || DOM_BUSY || !me) return;
  if(DOM.turn !== domMySlot()) return;
  var stock = domSet(DOM.stock);
  if(!stock.length) return;
  var tile = stock.shift();
  var hand = domMyHand().concat([tile]);
  var patch = { stock: stock.join(' '), updated_at: new Date().toISOString() };
  patch[domHandKey()] = hand.join(' ');
  DOM_BUSY = true;
  Object.assign(DOM, patch);
  renderDom({ draw: true });
  var r = await sb.from('dom_games').update(patch).eq('id', DOM.id);
  DOM_BUSY = false;
  if(r.error){ sayError('مش قدرت أسحب — جرّب تاني', r.error); await domLoad(); }
}

async function domPass(){
  if(!DOM || DOM.status !== 'active' || DOM_BUSY || !me) return;
  if(DOM.turn !== domMySlot()) return;
  if(domSet(DOM.stock).length) return;
  var mySlot = domMySlot();
  var passes = (DOM.passes || 0) + 1;
  var patch = { turn: mySlot === 1 ? 2 : 1, passes: passes, updated_at: new Date().toISOString() };
  if(passes >= 2){
    var mine = domHandPips(domMyHand());
    var theirs = domHandPips(domOtherHand());
    patch.status = 'win';
    patch.winner = (mine <= theirs) ? me : (mySlot === 1 ? DOM.p2 : DOM.p1);
    if(patch.winner === DOM.p1) patch.wins_p1 = (DOM.wins_p1 || 0) + 1; else patch.wins_p2 = (DOM.wins_p2 || 0) + 1;
  }
  DOM_BUSY = true;
  Object.assign(DOM, patch);
  renderDom();
  var r = await sb.from('dom_games').update(patch).eq('id', DOM.id);
  DOM_BUSY = false;
  if(r.error){ sayError('مش قدرت أدوّر — جرّب تاني', r.error); await domLoad(); }
}

async function domLoad(){
  var r = await sb.from('dom_games').select('*').order('updated_at', { ascending:false }).limit(1);
  if(r.error){ $('domTurn').textContent = 'مش قادر أجيب اللعبة: ' + r.error.message; return; }
  var rows = r.data || [];
  if(!rows.length){ await domNewGame(); return; }
  DOM = rows[0];
  renderDom();
}

async function domNewGame(){
  var set = domShuffle(domFullSet());
  var h1 = set.slice(0, 7), h2 = set.slice(7, 14), stock = set.slice(14);
  var row = {
    p1: ME_ID, p2: HER_ID,
    hand1: h1.join(' '), hand2: h2.join(' '), stock: stock.join(' '),
    chain: '', open_left: -1, open_right: -1,
    turn: 1, status: 'active', winner: null, moves: 0, passes: 0
  };
  if(DOM){
    row.wins_p1 = DOM.wins_p1 || 0;
    row.wins_p2 = DOM.wins_p2 || 0;
    var u = await sb.from('dom_games').update(row).eq('id', DOM.id);
    if(!u.error){ DOM = Object.assign({}, DOM, row); renderDom({deal:true}); return; }
  }
  var r = await sb.from('dom_games').insert(row).select().maybeSingle();
  if(r.error){ $('domTurn').textContent = 'مش قدرت أبدأ: ' + r.error.message; return; }
  DOM = r.data;
  renderDom({deal:true});
}

document.addEventListener('click', function(e){
  var c = e.target.closest ? e.target.closest('[data-dom]') : null;
  if(c){ domPlay(Number(c.getAttribute('data-dom'))); }
});

$('tabDom').addEventListener('click', function(){
  chatOpen = false;
  document.querySelectorAll('.tab').forEach(function(t){ t.classList.remove('on'); });
  $('tabDom').classList.add('on');
  $('domPanel').style.display = 'block';
  if(!DOM){ domLoad(); } else { renderDom(); }
  paintDomBadge();
});
$('domNew').addEventListener('click', function(){
  askConfirm('نبدأ لعبة دومنة جديدة؟', function(){ domNewGame(); }, 'ابدأ');
});
$('domDraw').addEventListener('click', domDraw);
$('domPass').addEventListener('click', domPass);
$('domEye').addEventListener('click', function(){
  try{ localStorage.setItem('m_dom_open', domOpenMode() ? '0' : '1'); }catch(e){}
  renderDom();
});

/* ---------- الطاولة (باكجامون) ---------- */
var BG = null, BG_BUSY = false, BG_SEL = -1;

function bgList(s){ return (s || '').trim() ? s.trim().split(/\s+/) : []; }
function bgPts(){
  var a = bgList(BG && BG.pts || ''), out = [];
  for(var i = 0; i < 24; i++) out.push(Number(a[i] || 0));
  return out;
}
function bgMoves(){ return bgList(BG.moves).map(Number); }
function bgMySlot(){ return me === BG.p1 ? 1 : 2; }
function bgOtherSlot(s){ return s === 1 ? 2 : 1; }
function bgNameOfSlot(s){ return nameOf(s === 1 ? BG.p1 : BG.p2); }
function bgBar(p){ return p === 1 ? (BG.bar1 || 0) : (BG.bar2 || 0); }
function bgOff(p){ return p === 1 ? (BG.off1 || 0) : (BG.off2 || 0); }
function bgStartPts(){
  var pts = [];
  for(var i = 0; i < 24; i++) pts.push(0);
  pts[23] = 2; pts[12] = 5; pts[7] = 3; pts[5] = 5;
  pts[0] = -2; pts[11] = -5; pts[16] = -3; pts[18] = -5;
  return pts;
}
function bgAllHome(p, pts){
  pts = pts || bgPts();
  if(bgBar(p) > 0) return false;
  for(var i = 1; i <= 24; i++){
    var v = pts[i - 1];
    if(p === 1){ if(v > 0 && i > 6) return false; }
    else if(v < 0 && i < 19) return false;
  }
  return true;
}
function bgDest(p, f, die, pts){
  pts = pts || bgPts();
  var s = p === 1 ? 1 : -1;
  if(f === 0){
    var e = p === 1 ? 25 - die : die;
    if(e < 1 || e > 24) return null;
    if(pts[e - 1] * s < -1) return null;
    return e;
  }
  if(pts[f - 1] * s <= 0) return null;
  var dir = p === 1 ? -1 : 1;
  var to = f + dir * die;
  if(to >= 1 && to <= 24){
    if(pts[to - 1] * s < -1) return null;
    return to;
  }
  if(!bgAllHome(p, pts)) return null;
  if(p === 1){
    if(f === die) return 'off';
    if(f < die){
      for(var i = 1; i < f; i++) if(pts[i - 1] > 0) return null;
      return 'off';
    }
    return null;
  }
  var need = 25 - f;
  if(need === die) return 'off';
  if(need < die){
    for(var j = f + 1; j <= 24; j++) if(pts[j - 1] < 0) return null;
    return 'off';
  }
  return null;
}
function bgSources(p, pts){
  if(bgBar(p) > 0) return [0];
  var out = [];
  for(var i = 1; i <= 24; i++){
    var v = pts[i - 1];
    if(p === 1 ? v > 0 : v < 0) out.push(i);
  }
  return out;
}
function bgLegal(p, moves, pts){
  pts = pts || bgPts();
  var out = [], src = bgSources(p, pts);
  for(var k = 0; k < src.length; k++)
    for(var m = 0; m < moves.length; m++){
      var t = bgDest(p, src[k], moves[m], pts);
      if(t !== null) out.push({ f: src[k], die: moves[m], t: t });
    }
  return out;
}
function bgTargets(){
  if(!BG || BG_SEL === -1 || BG.status !== 'active') return [];
  if(BG.turn !== bgMySlot()) return [];
  var moves = bgMoves(), out = [];
  for(var i = 0; i < moves.length; i++){
    var t = bgDest(bgMySlot(), BG_SEL, moves[i]);
    if(t !== null && out.indexOf(t) < 0) out.push(t);
  }
  return out;
}
function bgDieFor(target){
  var moves = bgMoves(), p = bgMySlot(), best = null;
  for(var i = 0; i < moves.length; i++){
    var t = bgDest(p, BG_SEL, moves[i]);
    if(t === null) continue;
    if(target === 'off'){
      if(t === 'off' && (best === null || moves[i] < best)) best = moves[i];
    } else if(t === target) return moves[i];
  }
  return best;
}
function bgDieHtml(n){ return '<span class="bg-die">' + domPips(n) + '</span>'; }

function bgPointHtml(p, row, col){
  var pts = bgPts(), v = pts[p - 1], n = Math.abs(v), owner = v > 0 ? 1 : 2;
  var top = row === 1;
  var alt = ((p + row) % 2) ? 'alt' : '';
  var cls = 'bg-pt ' + (top ? 'top' : 'bot') + ' ' + alt;
  if(BG_SEL === p) cls += ' sel';
  if(bgTargets().indexOf(p) >= 0) cls += ' tgt';
  var html = '<button class="' + cls + '" type="button" data-bg="p' + p + '" style="grid-area:' + row + ' / ' + col + ' / ' + (row + 1) + ' / ' + (col + 1) + '"><span class="tri"></span>';
  var step = n <= 5 ? 21 : Math.max(9, Math.floor((150 - 21) / (n - 1)));
  for(var k = 0; k < n; k++){
    var m = k ? -(21 - step) : 0;
    html += '<i class="ck ' + (owner === 1 ? 'a' : 'b') + '" style="margin-' + (top ? 'top' : 'bottom') + ':' + m + 'px"></i>';
  }
  if(n >= 6) html += '<span class="cnt">' + arNum(n) + '</span>';
  return html + '</button>';
}
function bgBarHtml(p, row){
  var n = bgBar(p), top = row === 1, cls = 'bg-bar' + (top ? '' : ' botbar');
  if(BG_SEL === 0 && bgMySlot() === p) cls += ' sel';
  var html = '<div class="' + cls + '" data-bg="bar" style="grid-area:' + row + ' / 8 / ' + (row + 1) + ' / 9">';
  for(var k = 0; k < n; k++) html += '<i class="ck ' + (p === 1 ? 'a' : 'b') + '"></i>';
  if(n >= 4) html += '<span class="cnt" style="position:static;transform:none;margin-top:2px">' + arNum(n) + '</span>';
  return html + '</div>';
}

function renderBg(){
  if(!BG) return;
  var mySlot = bgMySlot(), active = BG.status === 'active';
  var myTurn = active && BG.turn === mySlot && !BG_BUSY;

  $('bgNameP1').textContent = bgNameOfSlot(1);
  $('bgNameP2').textContent = bgNameOfSlot(2);
  $('bgScoreP1').textContent = arNum(BG.wins_p1 || 0);
  $('bgScoreP2').textContent = arNum(BG.wins_p2 || 0);

  var board = $('bgBoard');
  board.className = 'bg-board' + (mySlot === 2 ? ' flip' : '');
  board.classList.toggle('locked', active && !!me && (me === BG.p1 || me === BG.p2) &&
    (BG.turn === 1 || BG.turn === 2) && BG.turn !== mySlot);

  var tg = bgTargets();
  var html = '';
  html += '<div class="bg-tray left' + (tg.indexOf('off') >= 0 && mySlot === 2 ? ' tgt' : '') + '" data-bg="off" style="grid-area:1 / 1 / 3 / 2"><b>' + arNum(bgOff(2)) + '</b></div>';
  html += '<div class="bg-tray right' + (tg.indexOf('off') >= 0 && mySlot === 1 ? ' tgt' : '') + '" data-bg="off" style="grid-area:1 / 15 / 3 / 16"><b>' + arNum(bgOff(1)) + '</b></div>';
  var topOrder = [[24,2],[23,3],[22,4],[21,5],[20,6],[19,7],[18,9],[17,10],[16,11],[15,12],[14,13],[13,14]];
  var botOrder = [[12,2],[11,3],[10,4],[9,5],[8,6],[7,7],[6,9],[5,10],[4,11],[3,12],[2,13],[1,14]];
  for(var i = 0; i < 12; i++) html += bgPointHtml(topOrder[i][0], 1, topOrder[i][1]);
  for(var j = 0; j < 12; j++) html += bgPointHtml(botOrder[j][0], 2, botOrder[j][1]);
  html += bgBarHtml(2, 1);
  html += bgBarHtml(1, 2);
  board.innerHTML = html;

  var moves = bgMoves();
  $('bgRollChips').innerHTML = moves.length ? moves.map(bgDieHtml).join('') : '';

  var line, cls2 = 'bg-turn';
  if(BG.status === 'win'){
    line = (BG.winner === me) ? 'كسبت! 🎉' : (nameOf(BG.winner) + ' كسب');
    if(BG.winner === me) cls2 += ' you';
  } else if(BG.turn === mySlot){
    line = moves.length ? 'دورك — العب' : 'دورك — ارمي الزهر';
    cls2 += ' you';
  } else {
    line = 'دور ' + bgNameOfSlot(BG.turn);
  }
  $('bgTurn').textContent = line;
  $('bgTurn').className = cls2;

  var noMove = myTurn && moves.length > 0 && !bgLegal(mySlot, moves).length;
  $('bgRoll').hidden = !(myTurn && !moves.length);
  $('bgPass').hidden = !noMove;
  $('bgNew').hidden = active;
  $('bgOver').hidden = active;
  $('bgOver').textContent = active ? '' : 'اضغط على لعبة جديدة تلعب تاني';
  paintBgBadge();
}

function markTurnTab(tabId, show){
  var t = $(tabId);
  if(!t) return;
  if(show) t.classList.add('turn-dot'); else t.classList.remove('turn-dot');
}
function paintBgBadge(){
  if(!BG) return;
  var open = $('bgPanel') && $('bgPanel').style.display !== 'none';
  var show = !!(BG.status === 'active' && me && BG.turn === bgMySlot() && !open);
  markTurnTab('tabBg', show);
}

async function bgRoll(){
  if(!BG || BG.status !== 'active' || BG_BUSY || !me) return;
  var p = bgMySlot();
  if(BG.turn !== p || bgMoves().length) return;
  var d1 = 1 + Math.floor(Math.random() * 6), d2 = 1 + Math.floor(Math.random() * 6);
  var mv = (d1 === d2) ? [d1, d1, d1, d1] : [d1, d2];
  var patch = { dice: d1 + ' ' + d2, moves: mv.join(' '), updated_at: new Date().toISOString() };
  BG_SEL = -1;
  BG_BUSY = true;
  Object.assign(BG, patch);
  renderBg();
  var r = await sb.from('bg_games').update(patch).eq('id', BG.id);
  BG_BUSY = false;
  if(r.error){ sayError('مش قدرت أرمي الزهر — جرّب تاني', r.error); await bgLoad(); }
}

async function bgPass(){
  if(!BG || BG.status !== 'active' || BG_BUSY || !me) return;
  var p = bgMySlot();
  if(BG.turn !== p) return;
  if(!bgMoves().length) return;
  if(bgLegal(p, bgMoves()).length) return;
  var patch = { dice: '', moves: '', turn: bgOtherSlot(p), updated_at: new Date().toISOString() };
  BG_SEL = -1;
  BG_BUSY = true;
  Object.assign(BG, patch);
  renderBg();
  var r = await sb.from('bg_games').update(patch).eq('id', BG.id);
  BG_BUSY = false;
  if(r.error){ sayError('مش قدرت أعدّي — جرّب تاني', r.error); await bgLoad(); }
}

async function bgPlay(f, die, t){
  var p = bgMySlot();
  var pts = bgPts(), s = p === 1 ? 1 : -1, patch = {};
  if(f === 0){
    if(p === 1) patch.bar1 = (BG.bar1 || 0) - 1; else patch.bar2 = (BG.bar2 || 0) - 1;
  } else {
    pts[f - 1] -= s;
  }
  if(t === 'off'){
    if(p === 1) patch.off1 = (BG.off1 || 0) + 1; else patch.off2 = (BG.off2 || 0) + 1;
  } else {
    if(pts[t - 1] * s === -1){
      if(p === 1) patch.bar2 = (BG.bar2 || 0) + 1; else patch.bar1 = (BG.bar1 || 0) + 1;
      pts[t - 1] = 0;
    }
    pts[t - 1] += s;
  }
  patch.pts = pts.join(' ');
  var moves = bgMoves(), idx = moves.indexOf(die);
  if(idx >= 0) moves.splice(idx, 1);
  patch.moves = moves.join(' ');
  patch.updated_at = new Date().toISOString();

  var offCount = p === 1 ? (patch.off1 !== undefined ? patch.off1 : (BG.off1 || 0)) : (patch.off2 !== undefined ? patch.off2 : (BG.off2 || 0));
  if(offCount >= 15){
    patch.status = 'win';
    patch.winner = me;
    if(p === 1) patch.wins_p1 = (BG.wins_p1 || 0) + 1; else patch.wins_p2 = (BG.wins_p2 || 0) + 1;
  } else if(!moves.length){
    patch.turn = bgOtherSlot(p);
  }

  BG_SEL = -1;
  BG_BUSY = true;
  Object.assign(BG, patch);
  renderBg();
  var r = await sb.from('bg_games').update(patch).eq('id', BG.id);
  BG_BUSY = false;
  if(r.error){ sayError('مش قدرت ألعب — جرّب تاني', r.error); await bgLoad(); }
}

function bgTap(kind, val){
  if(!BG || BG.status !== 'active' || BG_BUSY || !me) return;
  var mySlot = bgMySlot();
  if(BG.turn !== mySlot) return;
  if(!bgMoves().length) return;
  if(kind === 'off'){
    if(BG_SEL === -1) return;
    var d = bgDieFor('off');
    if(d) bgPlay(BG_SEL, d, 'off');
    return;
  }
  if(kind === 'bar'){
    if(bgBar(mySlot) > 0){ BG_SEL = (BG_SEL === 0 ? -1 : 0); renderBg(); }
    return;
  }
  var pts = bgPts(), v = pts[val - 1];
  var mine = mySlot === 1 ? v > 0 : v < 0;
  if(BG_SEL !== -1 && BG_SEL !== val){
    var d2 = bgDieFor(val);
    if(d2 !== null){ bgPlay(BG_SEL, d2, val); return; }
  }
  if(mine && bgBar(mySlot) === 0){ BG_SEL = (BG_SEL === val ? -1 : val); }
  else { BG_SEL = -1; }
  renderBg();
}

async function bgLoad(){
  var r = await sb.from('bg_games').select('*').order('updated_at', { ascending: false }).limit(1);
  if(r.error){ $('bgTurn').textContent = 'مش قادر أجيب اللعبة: ' + r.error.message; return; }
  var rows = r.data || [];
  if(!rows.length){ await bgNewGame(); return; }
  BG = rows[0];
  BG_SEL = -1;
  renderBg();
}

async function bgNewGame(){
  var row = {
    p1: ME_ID, p2: HER_ID, pts: bgStartPts().join(' '),
    bar1: 0, bar2: 0, off1: 0, off2: 0,
    dice: '', moves: '', turn: 1, status: 'active', winner: null
  };
  if(BG){
    row.wins_p1 = BG.wins_p1 || 0;
    row.wins_p2 = BG.wins_p2 || 0;
    var u = await sb.from('bg_games').update(row).eq('id', BG.id);
    if(!u.error){ BG = Object.assign({}, BG, row); BG_SEL = -1; renderBg(); return; }
  }
  var r = await sb.from('bg_games').insert(row).select().maybeSingle();
  if(r.error){ $('bgTurn').textContent = 'مش قدرت أبدأ: ' + r.error.message; return; }
  BG = r.data;
  BG_SEL = -1;
  renderBg();
}

document.addEventListener('click', function(e){
  var c = e.target.closest ? e.target.closest('[data-bg]') : null;
  if(!c) return;
  var v = c.getAttribute('data-bg');
  if(v === 'bar') bgTap('bar');
  else if(v === 'off') bgTap('off');
  else bgTap('point', Number(v.slice(1)));
});

$('tabBg').addEventListener('click', function(){
  chatOpen = false;
  document.querySelectorAll('.tab').forEach(function(t){ t.classList.remove('on'); });
  $('tabBg').classList.add('on');
  $('bgPanel').style.display = 'block';
  if(!BG){ bgLoad(); } else { renderBg(); }
  paintBgBadge();
});
$('bgNew').addEventListener('click', function(){
  askConfirm('نبدأ لعبة طاولة جديدة؟', function(){ bgNewGame(); }, 'ابدأ');
});
$('bgRoll').addEventListener('click', bgRoll);
$('bgPass').addEventListener('click', bgPass);

/* ---------- أوتيلو ---------- */
var OT = null, OT_BUSY = false;
var OT_DIRS = [[-1,-1],[-1,0],[-1,1],[0,-1],[0,1],[1,-1],[1,0],[1,1]];

function otCells(){ return (OT && OT.board || '').split(''); }
function otOpp(p){ return p === 'b' ? 'w' : 'b'; }
function otMySlot(){ return me === OT.p1 ? 1 : 2; }
function otMyColor(){ return otMySlot() === 1 ? 'b' : 'w'; }
function otColorOfSlot(s){ return s === 1 ? 'b' : 'w'; }
function otNameOfSlot(s){ return nameOf(s === 1 ? OT.p1 : OT.p2); }
function otStartBoard(){
  var b = [];
  for(var i = 0; i < 64; i++) b.push('.');
  b[27] = 'w'; b[28] = 'b'; b[35] = 'b'; b[36] = 'w';
  return b;
}
function otFlips(b, i, p){
  if(b[i] !== '.') return [];
  var r = Math.floor(i / 8), c = i % 8, out = [];
  for(var d = 0; d < 8; d++){
    var dr = OT_DIRS[d][0], dc = OT_DIRS[d][1];
    var rr = r + dr, cc = c + dc, line = [];
    while(rr >= 0 && rr < 8 && cc >= 0 && cc < 8){
      var v = b[rr * 8 + cc];
      if(v === otOpp(p)){ line.push(rr * 8 + cc); rr += dr; cc += dc; continue; }
      if(v === p && line.length) out = out.concat(line);
      break;
    }
  }
  return out;
}
function otLegal(b, p){
  var out = [];
  for(var i = 0; i < 64; i++) if(otFlips(b, i, p).length) out.push(i);
  return out;
}
function otCount(b, p){
  var n = 0;
  for(var i = 0; i < 64; i++) if(b[i] === p) n++;
  return n;
}

function renderOt(){
  if(!OT) return;
  var mySlot = otMySlot(), myColor = otMyColor();
  var active = OT.status === 'active';
  var myTurn = active && OT.turn === myColor && !OT_BUSY;
  var b = otCells();
  var legal = myTurn ? otLegal(b, myColor) : [];

  $('otNameP1').textContent = otNameOfSlot(1);
  $('otNameP2').textContent = otNameOfSlot(2);
  $('otScoreP1').textContent = arNum(otCount(b, 'b'));
  $('otScoreP2').textContent = arNum(otCount(b, 'w'));

  var html = '';
  for(var i = 0; i < 64; i++){
    var cls = 'ot-sq';
    if(OT.last === i) cls += ' last';
    html += '<button class="' + cls + '" type="button" data-ot="' + i + '">';
    if(b[i] === 'b') html += '<i class="ot-disc b"></i>';
    else if(b[i] === 'w') html += '<i class="ot-disc w"></i>';
    else if(legal.indexOf(i) >= 0) html += '<i class="hint"></i>';
    html += '</button>';
  }
  $('otBoard').innerHTML = html;
  $('otBoard').classList.toggle('locked', active && !!me && (me === OT.p1 || me === OT.p2) &&
    (OT.turn === 'b' || OT.turn === 'w') && OT.turn !== myColor);

  var line, cls2 = 'ot-turn';
  if(OT.status === 'done'){
    var cb = otCount(b, 'b'), cw = otCount(b, 'w');
    if(cb === cw) line = 'تعادل';
    else {
      var winnerColor = cb > cw ? 'b' : 'w';
      line = winnerColor === myColor ? 'كسبت!' : otNameOfSlot(winnerColor === 'b' ? 1 : 2) + ' كسب';
      if(winnerColor === myColor) cls2 += ' you';
    }
    line += '\n' + otNameOfSlot(1) + ': ' + arNum(cb) + '\n' + otNameOfSlot(2) + ': ' + arNum(cw);
    cls2 += ' result';
  } else if(OT.turn === myColor){
    line = 'دورك — حط قرص';
    cls2 += ' you';
  } else {
    line = 'دور ' + otNameOfSlot(OT.turn === 'b' ? 1 : 2);
  }
  $('otTurn').textContent = line;
  $('otTurn').className = cls2;

  $('otNew').hidden = active;
  $('otOver').hidden = active;
  $('otOver').textContent = active ? '' : 'اضغط على لعبة جديدة تلعب تاني';
  paintOtBadge();
}

function markTurnTab(tabId, show){
  var t = $(tabId);
  if(!t) return;
  if(show) t.classList.add('turn-dot'); else t.classList.remove('turn-dot');
}
function paintOtBadge(){
  if(!OT) return;
  var open = $('otPanel') && $('otPanel').style.display !== 'none';
  var show = !!(OT.status === 'active' && me && OT.turn === otMyColor() && !open);
  markTurnTab('tabOt', show);
}

async function otPlay(i){
  if(!OT || OT.status !== 'active' || OT_BUSY || !me) return;
  var p = otMyColor();
  if(OT.turn !== p) return;
  var b = otCells();
  var flips = otFlips(b, i, p);
  if(!flips.length) return;
  b[i] = p;
  for(var k = 0; k < flips.length; k++) b[flips[k]] = p;
  var next = otOpp(p);
  var patch = { board: b.join(''), last: i, updated_at: new Date().toISOString() };
  if(!otLegal(b, next).length){
    if(!otLegal(b, p).length){
      patch.status = 'done';
      patch.turn = next;
      var cb = otCount(b, 'b'), cw = otCount(b, 'w');
      if(cb > cw){ patch.winner = OT.p1; patch.wins_p1 = (OT.wins_p1 || 0) + 1; }
      else if(cw > cb){ patch.winner = OT.p2; patch.wins_p2 = (OT.wins_p2 || 0) + 1; }
      else patch.winner = null;
    } else {
      patch.turn = p;
    }
  } else {
    patch.turn = next;
  }
  OT_BUSY = true;
  Object.assign(OT, patch);
  renderOt();
  var r = await sb.from('ot_games').update(patch).eq('id', OT.id);
  OT_BUSY = false;
  if(r.error){ sayError('مش قدرت ألعب — جرّب تاني', r.error); await otLoad(); }
}

async function otLoad(){
  var r = await sb.from('ot_games').select('*').order('updated_at', { ascending: false }).limit(1);
  if(r.error){ $('otTurn').textContent = 'مش قادر أجيب اللعبة: ' + r.error.message; return; }
  var rows = r.data || [];
  if(!rows.length){ await otNewGame(); return; }
  OT = rows[0];
  renderOt();
}

async function otNewGame(){
  var row = {
    p1: ME_ID, p2: HER_ID, board: otStartBoard().join(''),
    turn: 'b', status: 'active', winner: null, last: -1
  };
  if(OT){
    row.wins_p1 = OT.wins_p1 || 0;
    row.wins_p2 = OT.wins_p2 || 0;
    var u = await sb.from('ot_games').update(row).eq('id', OT.id);
    if(!u.error){ OT = Object.assign({}, OT, row); renderOt(); return; }
  }
  var r = await sb.from('ot_games').insert(row).select().maybeSingle();
  if(r.error){ $('otTurn').textContent = 'مش قدرت أبدأ: ' + r.error.message; return; }
  OT = r.data;
  renderOt();
}

document.addEventListener('click', function(e){
  var c = e.target.closest ? e.target.closest('[data-ot]') : null;
  if(c) otPlay(Number(c.getAttribute('data-ot')));
});

$('tabOt').addEventListener('click', function(){
  chatOpen = false;
  document.querySelectorAll('.tab').forEach(function(t){ t.classList.remove('on'); });
  $('tabOt').classList.add('on');
  $('otPanel').style.display = 'block';
  if(!OT){ otLoad(); } else { renderOt(); }
  paintOtBadge();
});
$('otNew').addEventListener('click', function(){
  askConfirm('نبدأ لعبة أوتيلو جديدة؟', function(){ otNewGame(); }, 'ابدأ');
});





/* ---------- إيموجي الواتس (صور) ---------- */
var EMOJI_MAP = {"😀": "1f600", "😃": "1f603", "😄": "1f604", "😁": "1f601", "😆": "1f606", "😅": "1f605", "😂": "1f602", "🤣": "1f923", "😊": "1f60a", "😇": "1f607", "🙂": "1f642", "🙃": "1f643", "😉": "1f609", "😌": "1f60c", "😍": "1f60d", "🥰": "1f970", "😘": "1f618", "😗": "1f617", "😙": "1f619", "😚": "1f61a", "😋": "1f60b", "😛": "1f61b", "😝": "1f61d", "😜": "1f61c", "🤪": "1f92a", "🤨": "1f928", "🧐": "1f9d0", "🤓": "1f913", "😎": "1f60e", "🥳": "1f973", "😏": "1f60f", "😒": "1f612", "😞": "1f61e", "😔": "1f614", "😟": "1f61f", "😕": "1f615", "🙁": "1f641", "☹️": "2639-fe0f", "😣": "1f623", "😖": "1f616", "😫": "1f62b", "😩": "1f629", "🥺": "1f97a", "😢": "1f622", "😭": "1f62d", "😤": "1f624", "😠": "1f620", "😡": "1f621", "🤬": "1f92c", "🤯": "1f92f", "😳": "1f633", "🥵": "1f975", "🥶": "1f976", "😱": "1f631", "😨": "1f628", "😰": "1f630", "😥": "1f625", "😓": "1f613", "🤗": "1f917", "🤔": "1f914", "🤭": "1f92d", "🤫": "1f92b", "🤥": "1f925", "😶": "1f636", "😐": "1f610", "😑": "1f611", "😬": "1f62c", "🙄": "1f644", "😯": "1f62f", "😦": "1f626", "😧": "1f627", "😮": "1f62e", "😲": "1f632", "🥱": "1f971", "😴": "1f634", "🤤": "1f924", "😪": "1f62a", "😵": "1f635", "🤐": "1f910", "🥴": "1f974", "🤢": "1f922", "🤮": "1f92e", "🤧": "1f927", "😷": "1f637", "🤒": "1f912", "🤕": "1f915", "🤑": "1f911", "🤠": "1f920", "😈": "1f608", "👿": "1f47f", "🤡": "1f921", "💩": "1f4a9", "👻": "1f47b", "💀": "1f480", "👽": "1f47d", "👾": "1f47e", "🤖": "1f916", "🎃": "1f383", "😺": "1f63a", "😸": "1f638", "😹": "1f639", "😻": "1f63b", "😼": "1f63c", "😽": "1f63d", "🙀": "1f640", "😿": "1f63f", "😾": "1f63e", "👋": "1f44b", "🤚": "1f91a", "🖐": "1f590", "✋": "270b", "🖖": "1f596", "👌": "1f44c", "🤏": "1f90f", "✌️": "270c-fe0f", "🤞": "1f91e", "🤟": "1f91f", "🤘": "1f918", "🤙": "1f919", "👈": "1f448", "👉": "1f449", "👆": "1f446", "👇": "1f447", "☝️": "261d-fe0f", "👍": "1f44d", "👎": "1f44e", "✊": "270a", "👊": "1f44a", "🤛": "1f91b", "🤜": "1f91c", "👏": "1f44f", "🙌": "1f64c", "👐": "1f450", "🤲": "1f932", "🤝": "1f91d", "🙏": "1f64f", "✍️": "270d-fe0f", "💅": "1f485", "🤳": "1f933", "💪": "1f4aa", "👂": "1f442", "👃": "1f443", "🧠": "1f9e0", "🦷": "1f9b7", "👀": "1f440", "👅": "1f445", "👄": "1f444", "👶": "1f476", "🧒": "1f9d2", "👦": "1f466", "👧": "1f467", "🧑": "1f9d1", "👨": "1f468", "🧔": "1f9d4", "👩": "1f469", "🧓": "1f9d3", "👴": "1f474", "👵": "1f475", "🙍": "1f64d", "🙎": "1f64e", "🙅": "1f645", "🙆": "1f646", "💁": "1f481", "🙋": "1f64b", "🙇": "1f647", "🤦": "1f926", "🤷": "1f937", "👮": "1f46e", "🕵": "1f575", "💂": "1f482", "👷": "1f477", "🤴": "1f934", "👸": "1f478", "👳": "1f473", "👲": "1f472", "🧕": "1f9d5", "🤵": "1f935", "👰": "1f470", "🤰": "1f930", "🤱": "1f931", "👼": "1f47c", "🎅": "1f385", "🤶": "1f936", "🦸": "1f9b8", "🦹": "1f9b9", "🧙": "1f9d9", "🧚": "1f9da", "🧛": "1f9db", "🧜": "1f9dc", "🧝": "1f9dd", "💆": "1f486", "💇": "1f487", "🚶": "1f6b6", "🧍": "1f9cd", "🧎": "1f9ce", "🏃": "1f3c3", "💃": "1f483", "🕺": "1f57a", "👯": "1f46f", "🧖": "1f9d6", "🧗": "1f9d7", "🤺": "1f93a", "🏇": "1f3c7", "🏂": "1f3c2", "🏌": "1f3cc", "🏄": "1f3c4", "🚣": "1f6a3", "🏊": "1f3ca", "⛹": "26f9", "🏋": "1f3cb", "🚴": "1f6b4", "🚵": "1f6b5", "🤸": "1f938", "🤼": "1f93c", "🤽": "1f93d", "🤾": "1f93e", "🤹": "1f939", "🧘": "1f9d8", "🛀": "1f6c0", "🛌": "1f6cc", "👭": "1f46d", "👫": "1f46b", "👬": "1f46c", "💏": "1f48f", "💑": "1f491", "👪": "1f46a", "❤️": "2764-fe0f", "🧡": "1f9e1", "💛": "1f49b", "💚": "1f49a", "💙": "1f499", "💜": "1f49c", "🖤": "1f5a4", "🤍": "1f90d", "🤎": "1f90e", "💔": "1f494", "❣️": "2763-fe0f", "💕": "1f495", "💞": "1f49e", "💓": "1f493", "💗": "1f497", "💖": "1f496", "💘": "1f498", "💝": "1f49d", "💟": "1f49f", "💌": "1f48c", "💋": "1f48b", "🌹": "1f339", "💐": "1f490", "🐶": "1f436", "🐱": "1f431", "🐭": "1f42d", "🐹": "1f439", "🐰": "1f430", "🦊": "1f98a", "🐻": "1f43b", "🐼": "1f43c", "🐨": "1f428", "🐯": "1f42f", "🦁": "1f981", "🐮": "1f42e", "🐷": "1f437", "🐸": "1f438", "🐵": "1f435", "🙈": "1f648", "🙉": "1f649", "🙊": "1f64a", "🐒": "1f412", "🐔": "1f414", "🐧": "1f427", "🐦": "1f426", "🐤": "1f424", "🐣": "1f423", "🐥": "1f425", "🦆": "1f986", "🦅": "1f985", "🦉": "1f989", "🦇": "1f987", "🐺": "1f43a", "🐗": "1f417", "🐴": "1f434", "🦄": "1f984", "🐝": "1f41d", "🐛": "1f41b", "🦋": "1f98b", "🐌": "1f40c", "🐞": "1f41e", "🐜": "1f41c", "🦟": "1f99f", "🕷": "1f577", "🕸": "1f578", "🦂": "1f982", "🐢": "1f422", "🐍": "1f40d", "🦎": "1f98e", "🦖": "1f996", "🦕": "1f995", "🐙": "1f419", "🦑": "1f991", "🦐": "1f990", "🦞": "1f99e", "🦀": "1f980", "🐡": "1f421", "🐠": "1f420", "🐟": "1f41f", "🐬": "1f42c", "🐳": "1f433", "🐋": "1f40b", "🦈": "1f988", "🐊": "1f40a", "🐅": "1f405", "🐆": "1f406", "🦓": "1f993", "🦍": "1f98d", "🐘": "1f418", "🦛": "1f99b", "🦏": "1f98f", "🐪": "1f42a", "🐫": "1f42b", "🦒": "1f992", "🦘": "1f998", "🐃": "1f403", "🐂": "1f402", "🐄": "1f404", "🐎": "1f40e", "🐖": "1f416", "🐏": "1f40f", "🐑": "1f411", "🦙": "1f999", "🐐": "1f410", "🦌": "1f98c", "🐕": "1f415", "🐩": "1f429", "🐈": "1f408", "🐓": "1f413", "🦃": "1f983", "🦚": "1f99a", "🦜": "1f99c", "🦢": "1f9a2", "🦩": "1f9a9", "🕊": "1f54a", "🐇": "1f407", "🦝": "1f99d", "🦔": "1f994", "🐾": "1f43e", "🐉": "1f409", "🌵": "1f335", "🎄": "1f384", "🌲": "1f332", "🌳": "1f333", "🌴": "1f334", "🌱": "1f331", "🌿": "1f33f", "☘️": "2618-fe0f", "🍀": "1f340", "🍃": "1f343", "🍂": "1f342", "🍁": "1f341", "🍄": "1f344", "🌾": "1f33e", "🌷": "1f337", "🥀": "1f940", "🌺": "1f33a", "🌸": "1f338", "🌼": "1f33c", "🌻": "1f33b", "🌞": "1f31e", "🌝": "1f31d", "🌚": "1f31a", "🌙": "1f319", "⭐": "2b50", "🌟": "1f31f", "✨": "2728", "⚡": "26a1", "🔥": "1f525", "💥": "1f4a5", "☄️": "2604-fe0f", "🌈": "1f308", "☀️": "2600-fe0f", "🌤": "1f324", "⛅": "26c5", "☁️": "2601-fe0f", "🌧": "1f327", "⛈": "26c8", "❄️": "2744-fe0f", "☃️": "2603-fe0f", "⛄": "26c4", "💧": "1f4a7", "💦": "1f4a6", "☔": "2614", "🌊": "1f30a", "🍏": "1f34f", "🍎": "1f34e", "🍐": "1f350", "🍊": "1f34a", "🍋": "1f34b", "🍌": "1f34c", "🍉": "1f349", "🍇": "1f347", "🍓": "1f353", "🍈": "1f348", "🍒": "1f352", "🍑": "1f351", "🥭": "1f96d", "🍍": "1f34d", "🥥": "1f965", "🥝": "1f95d", "🍅": "1f345", "🍆": "1f346", "🥑": "1f951", "🥦": "1f966", "🥬": "1f96c", "🥒": "1f952", "🌶": "1f336", "🌽": "1f33d", "🥕": "1f955", "🧄": "1f9c4", "🧅": "1f9c5", "🥔": "1f954", "🍠": "1f360", "🥐": "1f950", "🥯": "1f96f", "🍞": "1f35e", "🥖": "1f956", "🥨": "1f968", "🧀": "1f9c0", "🥚": "1f95a", "🍳": "1f373", "🧈": "1f9c8", "🥞": "1f95e", "🧇": "1f9c7", "🥓": "1f953", "🥩": "1f969", "🍗": "1f357", "🍖": "1f356", "🌭": "1f32d", "🍔": "1f354", "🍟": "1f35f", "🍕": "1f355", "🥪": "1f96a", "🥙": "1f959", "🌮": "1f32e", "🌯": "1f32f", "🥗": "1f957", "🥘": "1f958", "🍝": "1f35d", "🍜": "1f35c", "🍲": "1f372", "🍛": "1f35b", "🍣": "1f363", "🍱": "1f371", "🥟": "1f95f", "🍤": "1f364", "🍙": "1f359", "🍚": "1f35a", "🍘": "1f358", "🍥": "1f365", "🥮": "1f96e", "🍢": "1f362", "🍡": "1f361", "🍧": "1f367", "🍨": "1f368", "🍦": "1f366", "🥧": "1f967", "🧁": "1f9c1", "🍰": "1f370", "🎂": "1f382", "🍮": "1f36e", "🍭": "1f36d", "🍬": "1f36c", "🍫": "1f36b", "🍿": "1f37f", "🍩": "1f369", "🍪": "1f36a", "🌰": "1f330", "🥜": "1f95c", "🍯": "1f36f", "🥛": "1f95b", "🍼": "1f37c", "☕": "2615", "🍵": "1f375", "🧃": "1f9c3", "🥤": "1f964", "🍶": "1f376", "🍺": "1f37a", "🍻": "1f37b", "🥂": "1f942", "🍷": "1f377", "🥃": "1f943", "🍸": "1f378", "🍹": "1f379", "🧉": "1f9c9", "🍾": "1f37e", "🧊": "1f9ca", "☮️": "262e-fe0f", "✝️": "271d-fe0f", "☪️": "262a-fe0f", "🕉": "1f549", "☸️": "2638-fe0f", "✡️": "2721-fe0f", "🔯": "1f52f", "🕎": "1f54e", "☯️": "262f-fe0f", "☦️": "2626-fe0f", "🛐": "1f6d0", "⛎": "26ce", "♈": "2648", "♉": "2649", "♊": "264a", "♋": "264b", "♌": "264c", "♍": "264d", "♎": "264e", "♏": "264f", "♐": "2650", "♑": "2651", "♒": "2652", "♓": "2653", "⚛️": "269b-fe0f", "☢️": "2622-fe0f", "☣️": "2623-fe0f", "❌": "274c", "⭕": "2b55", "🛑": "1f6d1", "⛔": "26d4", "📛": "1f4db", "🚫": "1f6ab", "💯": "1f4af", "💢": "1f4a2", "♨️": "2668-fe0f", "🔞": "1f51e", "📵": "1f4f5", "🚭": "1f6ad", "❗": "2757", "❕": "2755", "❓": "2753", "❔": "2754", "‼️": "203c-fe0f", "⁉️": "2049-fe0f", "⚠️": "26a0-fe0f", "♻️": "267b-fe0f", "✅": "2705", "❎": "274e", "✳️": "2733-fe0f", "❇️": "2747-fe0f", "➕": "2795", "➖": "2796", "➗": "2797", "✖️": "2716-fe0f", "♾️": "267e-fe0f", "💲": "1f4b2", "💱": "1f4b1", "™️": "2122-fe0f", "": "a9-fe0f", "": "ae-fe0f", "🔴": "1f534", "🟠": "1f7e0", "🟡": "1f7e1", "🟢": "1f7e2", "🔵": "1f535", "🟣": "1f7e3", "⚫": "26ab", "⚪": "26aa", "🟤": "1f7e4", "🔺": "1f53a", "🔻": "1f53b", "🔸": "1f538", "🔹": "1f539", "🔶": "1f536", "🔷": "1f537", "🔈": "1f508", "🔉": "1f509", "🔊": "1f50a", "🔔": "1f514", "🔕": "1f515", "📣": "1f4e3", "📢": "1f4e2", "💬": "1f4ac", "💭": "1f4ad", "♠️": "2660-fe0f", "♣️": "2663-fe0f", "♥️": "2665-fe0f", "♦️": "2666-fe0f", "🎵": "1f3b5", "🎶": "1f3b6", "🎉": "1f389", "🎊": "1f38a", "🎁": "1f381", "🏆": "1f3c6", "🥇": "1f947", "⏰": "23f0", "⌛": "231b", "🎈": "1f388", "🎀": "1f380"};
var EMOJI_BASE = 'https://lnujoonifbclwmbozpra.supabase.co/storage/v1/object/public/emoji/';
var EMOJI_RE = /(?:\p{RI}\p{RI}|\p{Extended_Pictographic}(?:\uFE0F|\u200D\p{Extended_Pictographic}|[\u{1F3FB}-\u{1F3FF}])*)/gu;
function emojiImgTag(ch){
  var f = EMOJI_MAP[ch];
  if(!f) return ch;
  return '<img class="e" loading="lazy" decoding="async" alt="' + ch + '" src="' + EMOJI_BASE + f + '.webp" onerror="this.style.visibility=&#39;hidden&#39;">';
}
function emoText(t){
  return String(t == null ? '' : t).replace(EMOJI_RE, function(m){ return emojiImgTag(m); });
}
function emoEsc(t){ return emoText(esc(t)); }

/* ---------- لوحة الإيموجي ---------- */
var EMOJI_DATA = {"recents": "", "smileys": "😀 😃 😄 😁 😆 😅 😂 🤣 😊 😇 🙂 🙃 😉 😌 😍 🥰 😘 😗 😙 😚 😋 😛 😝 😜 🤪 🤨 🧐 🤓 😎 🥳 😏 😒 😞 😔 😟 😕 🙁 ☹️ 😣 😖 😫 😩 🥺 😢 😭 😤 😠 😡 🤬 🤯 😳 🥵 🥶 😱 😨 😰 😥 😓 🤗 🤔 🤭 🤫 🤥 😶 😐 😑 😬 🙄 😯 😦 😧 😮 😲 🥱 😴 🤤 😪 😵 🤐 🥴 🤢 🤮 🤧 😷 🤒 🤕 🤑 🤠 😈 👿 🤡 💩 👻 💀 👽 👾 🤖 🎃 😺 😸 😹 😻 😼 😽 🙀 😿 😾", "hands": "👋 🤚 🖐 ✋ 🖖 👌 🤏 ✌️ 🤞 🤟 🤘 🤙 👈 👉 👆 👇 ☝️ 👍 👎 ✊ 👊 🤛 🤜 👏 🙌 👐 🤲 🤝 🙏 ✍️ 💅 🤳 💪 👂 👃 🧠 🦷 👀 👅 👄 👶 🧒 👦 👧 🧑 👨 🧔 👩 🧓 👴 👵 🙍 🙎 🙅 🙆 💁 🙋 🙇 🤦 🤷 👮 🕵 💂 👷 🤴 👸 👳 👲 🧕 🤵 👰 🤰 🤱 👼 🎅 🤶 🦸 🦹 🧙 🧚 🧛 🧜 🧝 💆 💇 🚶 🧍 🧎 🏃 💃 🕺 👯 🧖 🧗 🤺 🏇 🏂 🏌 🏄 🚣 🏊 ⛹ 🏋 🚴 🚵 🤸 🤼 🤽 🤾 🤹 🧘 🛀 🛌 👭 👫 👬 💏 💑 👪", "hearts": "❤️ 🧡 💛 💚 💙 💜 🖤 🤍 🤎 💔 ❣️ 💕 💞 💓 💗 💖 💘 💝 💟 💌 💋 🥰 😍 😘 🌹 💐", "animals": "🐶 🐱 🐭 🐹 🐰 🦊 🐻 🐼 🐨 🐯 🦁 🐮 🐷 🐸 🐵 🙈 🙉 🙊 🐒 🐔 🐧 🐦 🐤 🐣 🐥 🦆 🦅 🦉 🦇 🐺 🐗 🐴 🦄 🐝 🐛 🦋 🐌 🐞 🐜 🦟 🕷 🕸 🦂 🐢 🐍 🦎 🦖 🦕 🐙 🦑 🦐 🦞 🦀 🐡 🐠 🐟 🐬 🐳 🐋 🦈 🐊 🐅 🐆 🦓 🦍 🐘 🦛 🦏 🐪 🐫 🦒 🦘 🐃 🐂 🐄 🐎 🐖 🐏 🐑 🦙 🐐 🦌 🐕 🐩 🐈 🐓 🦃 🦚 🦜 🦢 🦩 🕊 🐇 🦝 🦔 🐾 🐉 🌵 🎄 🌲 🌳 🌴 🌱 🌿 ☘️ 🍀 🍃 🍂 🍁 🍄 🌾 💐 🌷 🌹 🥀 🌺 🌸 🌼 🌻 🌞 🌝 🌚 🌙 ⭐ 🌟 ✨ ⚡ 🔥 💥 ☄️ 🌈 ☀️ 🌤 ⛅ ☁️ 🌧 ⛈ ❄️ ☃️ ⛄ 💧 💦 ☔ 🌊", "food": "🍏 🍎 🍐 🍊 🍋 🍌 🍉 🍇 🍓 🍈 🍒 🍑 🥭 🍍 🥥 🥝 🍅 🍆 🥑 🥦 🥬 🥒 🌶 🌽 🥕 🧄 🧅 🥔 🍠 🥐 🥯 🍞 🥖 🥨 🧀 🥚 🍳 🧈 🥞 🧇 🥓 🥩 🍗 🍖 🌭 🍔 🍟 🍕 🥪 🥙 🌮 🌯 🥗 🥘 🍝 🍜 🍲 🍛 🍣 🍱 🥟 🍤 🍙 🍚 🍘 🍥 🥮 🍢 🍡 🍧 🍨 🍦 🥧 🧁 🍰 🎂 🍮 🍭 🍬 🍫 🍿 🍩 🍪 🌰 🥜 🍯 🥛 🍼 ☕ 🍵 🧃 🥤 🍶 🍺 🍻 🥂 🍷 🥃 🍸 🍹 🧉 🍾 🧊", "symbols": "☮️ ✝️ ☪️ 🕉 ☸️ ✡️ 🔯 🕎 ☯️ ☦️ 🛐 ⛎ ♈ ♉ ♊ ♋ ♌ ♍ ♎ ♏ ♐ ♑ ♒ ♓ ⚛️ ☢️ ☣️ ❌ ⭕ 🛑 ⛔ 📛 🚫 💯 💢 ♨️ 🔞 📵 🚭 ❗ ❕ ❓ ❔ ‼️ ⁉️ ⚠️ ♻️ ✅ ❎ ✳️ ❇️ ➕ ➖ ➗ ✖️ ♾️ 💲 💱 ™️   🔴 🟠 🟡 🟢 🔵 🟣 ⚫ ⚪ 🟤 🔺 🔻 🔸 🔹 🔶 🔷 🔈 🔉 🔊 🔔 🔕 📣 📢 💬 💭 ♠️ ♣️ ♥️ ♦️ 🎵 🎶 ⭐ 🌟 ✨ ⚡ 🔥 💥 🌈 ☀️ 🌙 ⛄ 🌊 🎉 🎊 🎁 🎂 🏆 🥇 ⏰ ⌛ 🎈 🎀"};
var EMOJI_CATS = [["recents", "🕘", "الأخيرة"], ["smileys", "😀", "وشوش"], ["hands", "👋", "إيدين"], ["hearts", "❤️", "قلوب"], ["animals", "🐻", "حيوانات"], ["food", "🍔", "أكل"], ["symbols", "✴️", "رموز"]];
var EMOJI_TARGET = null, EMOJI_RECENT_KEY = 'm.emoji.recent';

function emojiRecents(){
  try{ var v = JSON.parse(localStorage.getItem(EMOJI_RECENT_KEY) || '[]'); return Array.isArray(v) ? v : []; }catch(e){ return []; }
}
function emojiPushRecent(ch){
  if(!ch) return;
  var r = emojiRecents().filter(function(x){ return x !== ch; });
  r.unshift(ch);
  r = r.slice(0, 24);
  try{ localStorage.setItem(EMOJI_RECENT_KEY, JSON.stringify(r)); }catch(e){}
}
function emojiGridHtml(){
  var html = '';
  for(var c = 0; c < EMOJI_CATS.length; c++){
    var key = EMOJI_CATS[c][0], label = EMOJI_CATS[c][2];
    var list = key === 'recents' ? emojiRecents() : (EMOJI_DATA[key] || '').trim().split(/\s+/);
    html += '<div class="emoji-sec" data-cat="' + key + '"><h4>' + label + '</h4>';
    if(!list.length) html += '<div class="emoji-empty">لسه ماستخدمتش إيموجي</div>';
    else html += '<div class="emoji-row">' + list.map(function(e){ return '<button type="button" data-emo="' + e + '">' + emojiImgTag(e) + '</button>'; }).join('') + '</div>';
    html += '</div>';
  }
  return html;
}
function emojiOpen(target){
  EMOJI_TARGET = target;
  var p = $('emojiPanel');
  p.hidden = false;
  $('emojiGrid').innerHTML = emojiGridHtml();
  $('emojiGrid').scrollTop = 0;
  emojiMarkCat('recents');
}
function emojiClose(){
  var p = $('emojiPanel');
  if(p) p.hidden = true;
  EMOJI_TARGET = null;
}
function emojiMarkCat(key){
  var btns = $('emojiCats').querySelectorAll('button');
  for(var i = 0; i < btns.length; i++) btns[i].classList.toggle('on', btns[i].getAttribute('data-cat') === key);
}
function emojiInsert(ch){
  var el = EMOJI_TARGET;
  if(!el) return;
  var s = (el.selectionStart === null || el.selectionStart === undefined) ? el.value.length : el.selectionStart;
  var e2 = (el.selectionEnd === null || el.selectionEnd === undefined) ? el.value.length : el.selectionEnd;
  el.value = el.value.slice(0, s) + ch + el.value.slice(e2);
  var pos = s + ch.length;
  el.focus();
  try{ el.setSelectionRange(pos, pos); }catch(e){}
  el.dispatchEvent(new Event('input', { bubbles: true }));
  emojiPushRecent(ch);
}

$('emojiCats').innerHTML = EMOJI_CATS.map(function(c){
  return '<button type="button" data-cat="' + c[0] + '" aria-label="' + c[2] + '">' + c[1] + '</button>';
}).join('');

$('emojiCats').addEventListener('click', function(e){
  var b = e.target.closest ? e.target.closest('button[data-cat]') : null;
  if(!b) return;
  var key = b.getAttribute('data-cat');
  emojiMarkCat(key);
  if(key === 'recents'){ $('emojiGrid').innerHTML = emojiGridHtml(); $('emojiGrid').scrollTop = 0; return; }
  var sec = $('emojiGrid').querySelector('[data-cat="' + key + '"]');
  if(sec) $('emojiGrid').scrollTop = sec.offsetTop - 4;
});

$('emojiGrid').addEventListener('click', function(e){
  var b = e.target.closest ? e.target.closest('button[data-emo]') : null;
  if(!b) return;
  emojiInsert(b.getAttribute('data-emo'));
});

$('chatEmoji').addEventListener('click', function(){
  var p = $('emojiPanel');
  if(p.hidden){ emojiOpen($('chatInput')); } else { emojiClose(); }
});

document.addEventListener('click', function(e){
  var p = $('emojiPanel');
  if(!p || p.hidden) return;
  if(e.target.closest && (e.target.closest('#emojiPanel') || e.target.closest('#chatEmoji'))) return;
  emojiClose();
});

$('chatInput').addEventListener('input', function(){
  var v = $('chatInput').value;
  var m = v.match(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{1F1E6}-\u{1F1FF}\u{2B00}-\u{2BFF}]/gu);
  if(m) emojiPushRecent(m[m.length - 1]);
});


/* ---------- إشعارات الموقع ---------- */
var VAPID_PUBLIC = 'BKnHRTBO6Lcar2eJIR7uVVNyOyxAOjT9HZnRKSDeWjTSJe20eSWCN_kLJV_Jrz69u887hpbbSRk9LhOK3oySAsg';
function urlB64ToUint8Array(base64String){
  var padding = '='.repeat((4 - base64String.length % 4) % 4);
  var base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  var raw = atob(base64);
  var out = new Uint8Array(raw.length);
  for(var i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}



/* ================= شاشة النشر الكاملة ================= */
var VFILTERS = [
  ['none','بدون',''],
  ['warm','دافئ','saturate(1.15) sepia(.18) contrast(1.05)'],
  ['cool','بارد','saturate(.95) hue-rotate(-8deg) brightness(1.03)'],
  ['bw','أبيض وأسود','grayscale(1) contrast(1.08)'],
  ['vivid','حيوي','saturate(1.45) contrast(1.12)'],
  ['soft','هادي','saturate(.8) brightness(1.06) contrast(.95)'],
  ['vintage','قديم','sepia(.35) contrast(1.1) saturate(.9)']
];
var cmpMedia = [], edItem = null;

function vfilterCss(id){ for(var i=0;i<VFILTERS.length;i++){ if(VFILTERS[i][0]===id) return VFILTERS[i][2]; } return ''; }
function imgFilterCss(it){
  var a = it.adj || {};
  return 'brightness(' + (a.b||1) + ') contrast(' + (a.c||1) + ') saturate(' + (a.s||1) + ') sepia(' + (a.w||0) + ')';
}
function parsePath(pth){
  var s = pth || '', i = s.indexOf('#');
  if(i < 0) return { key:s, meta:{} };
  var meta = {};
  s.slice(i+1).split('&').forEach(function(kv){
    var j = kv.indexOf('='); if(j > 0) meta[decodeURIComponent(kv.slice(0,j))] = decodeURIComponent(kv.slice(j+1));
  });
  return { key:s.slice(0,i), meta:meta };
}
function isVidPath(k){ return /\.(mp4|m4v|webm|mov|3gp|mkv|ogv)$/i.test(k || ''); }
function metaSuffix(it){
  var q = [];
  if(it.kind === 'video'){
    if(it.filter && it.filter !== 'none') q.push('f=' + encodeURIComponent(it.filter));
    if(it.trim && it.trim.s > 0.05) q.push('s=' + it.trim.s.toFixed(2));
    if(it.trim && it.trim.e > 0.05) q.push('e=' + it.trim.e.toFixed(2));
  } else {
    if(it.filter && it.filter !== 'none') q.push('f=' + encodeURIComponent(it.filter));   /* ٨٣: الفلتر جزء من الصورة */
    if(it.crop && it.crop.a && it.crop.a !== 'orig') q.push('a=' + encodeURIComponent(it.crop.a));
    var a = it.adj || {};
    if(a.b && Math.abs(a.b-1) > 0.01) q.push('b=' + a.b.toFixed(2));
    if(a.c && Math.abs(a.c-1) > 0.01) q.push('c=' + a.c.toFixed(2));
    if(a.s && Math.abs(a.s-1) > 0.01) q.push('s=' + a.s.toFixed(2));
    if(a.w && a.w > 0.01) q.push('w=' + a.w.toFixed(2));
  }
  return q.length ? '#' + q.join('&') : '';
}
function extOf(f){
  var e = ((f && f.name || '').split('.').pop() || '').toLowerCase();
  return /^(mp4|m4v|webm|mov|3gp|mkv|ogv)$/.test(e) ? e : 'mp4';
}
function putBlob(url, blob, ct, onPct){
  return new Promise(function(res, rej){
    var x = new XMLHttpRequest();
    x.open('PUT', url, true);
    try{ x.setRequestHeader('Content-Type', ct || 'application/octet-stream'); }catch(e){}
    x.upload.onprogress = function(ev){
      if(ev.lengthComputable && onPct) onPct(Math.round(ev.loaded / ev.total * 100));
    };
    x.onload = function(){ (x.status >= 200 && x.status < 300) ? res() : rej(new Error('upload ' + x.status)); };
    x.onerror = function(){ rej(new Error('الشبكة قطعت — جرّب تاني')); };
    x.send(blob);
  });
}
function ensureUplBar(){
  var st = $('cmpState');
  if(!st) return null;
  var bar = $('uplBar');
  if(!bar){
    bar = document.createElement('div');
    bar.className = 'upl-bar';
    bar.id = 'uplBar';
    bar.innerHTML = '<i></i>';
    st.parentNode.insertBefore(bar, st.nextSibling);
  }
  return bar.firstChild;
}
/* ٦١: صورة مصغّرة تتحمّل الأول — ٣٢٠px JPEG */
async function makeThumb(blob, maxDim){
  maxDim = maxDim || 320;
  var bmp;
  try{ bmp = await createImageBitmap(blob); }catch(e){ return null; }
  var w = bmp.width, h = bmp.height;
  if(w <= maxDim && h <= maxDim){ try{ bmp.close && bmp.close(); }catch(e){} return null; }
  var k = Math.min(maxDim / w, maxDim / h);
  var cw = Math.max(1, Math.round(w * k)), ch = Math.max(1, Math.round(h * k));
  var cv = document.createElement('canvas'); cv.width = cw; cv.height = ch;
  cv.getContext('2d').drawImage(bmp, 0, 0, cw, ch);
  try{ bmp.close && bmp.close(); }catch(e){}
  return await new Promise(function(res){ cv.toBlob(res, 'image/jpeg', 0.72); });
}
window.makeThumb = makeThumb;

async function uploadBlob(blob, ext, ct){
  var key = 'm/' + crypto.randomUUID() + '.' + ext;
  /* ٦١: لو صورة، ارفع معاها نسخة مصغّرة وحدّدها في المسار */
  var thumbKey = null;
  if(ct && String(ct).indexOf('image/') === 0){
    try{
      var tb = await makeThumb(blob, 320);
      if(tb && tb.size && tb.size < blob.size){
        thumbKey = key.replace(/\.[^.]+$/, '-t.jpg');
        var tu = await signUrl('put', thumbKey);
        await putBlob(tu, tb, 'image/jpeg');
      }
    }catch(e){ thumbKey = null; }
  }
  var url = await signUrl('put', key);
  var fill = ensureUplBar();
  await putBlob(url, blob, ct, function(p){
    var st = $('cmpState');
    if(st) st.textContent = 'برفع… ' + arNum(p) + '٪';
    if(fill) fill.style.width = p + '%';
  });
  if(fill) fill.style.width = '100%';
  signedCache[key] = URL.createObjectURL(blob);
  return thumbKey ? (key + '#t=' + thumbKey) : key;
}
function aspectVal(a, w, h){
  if(a === '1:1') return 1;
  if(a === '4:5') return 4/5;
  if(a === '16:9') return 16/9;
  return w / h;
}
function cropRect(w, h, A, z, ox, oy){
  var cw, ch;
  if(w / h > A){ ch = h; cw = h * A; } else { cw = w; ch = w / A; }
  z = Math.max(1, z || 1);
  cw = cw / z; ch = ch / z;
  var cx = (w - cw) / 2 + (ox || 0) * (w - cw) / 2;
  var cy = (h - ch) / 2 + (oy || 0) * (h - ch) / 2;
  cx = Math.max(0, Math.min(w - cw, cx));
  cy = Math.max(0, Math.min(h - ch, cy));
  return { x:cx, y:cy, w:cw, h:ch };
}
async function imageBlob(it){
  var img = new Image();
  img.src = it.url;
  await img.decode();
  var A = aspectVal((it.crop && it.crop.a) || 'orig', img.naturalWidth, img.naturalHeight);
  var r = cropRect(img.naturalWidth, img.naturalHeight, A, (it.crop && it.crop.z) || 1, (it.crop && it.crop.x) || 0, (it.crop && it.crop.y) || 0);
  var k = Math.min(1, 1600 / Math.max(r.w, r.h));
  var c = document.createElement('canvas');
  c.width = Math.round(r.w * k); c.height = Math.round(r.h * k);
  var ctx = c.getContext('2d');
  ctx.filter = imgFilterCss(it);
  ctx.drawImage(img, r.x, r.y, r.w, r.h, 0, 0, c.width, c.height);
  return await new Promise(function(res){ c.toBlob(res, 'image/jpeg', 0.85); });
}

function openCompose(){
  cmpMedia = []; $('cmpText').value = ''; $('cmpState').textContent = '';
  renderCmpGrid(); paintCmpBtn();
  $('composePanel').hidden = false;
}
function closeCompose(){
  var p = $('composePanel');
  if(!p) return;
  var reduce = false;
  try{ reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches; }catch(e){}
  if(reduce || p.hidden){ p.hidden = true; return; }
  p.classList.add('closing');
  setTimeout(function(){ p.classList.remove('closing'); p.hidden = true; }, 150);
}
function paintCmpBtn(){
  var allUploaded = cmpMedia.every(function(it){ return !!it.path; });
  var has = $('cmpText').value.trim() || cmpMedia.length;
  $('cmpPublish').disabled = !has || !allUploaded;
  $('cmpUpload').disabled = !cmpMedia.some(function(it){ return !it.path; });
}
function renderCmpGrid(){
  var box = $('cmpGrid');
  box.innerHTML = cmpMedia.map(function(it, i){
    var media;
    if(it.kind === 'video'){
      var f = it.filter && it.filter !== 'none' ? ' style="filter:' + vfilterCss(it.filter) + '"' : '';
      media = '<video muted playsinline preload="metadata" src="' + esc(it.url) + '"' + f + '></video>';
    } else {
      media = '<img src="' + esc(it.url) + '" alt="" style="filter:' + imgFilterCss(it) + '">';
    }
    var tag = it.kind === 'video' ? 'فيديو' : 'صورة';
    return '<div class="cmp-item">' + media +
      '<span class="tag">' + tag + (it.path ? ' ✓' : '') + '</span>' +
      '<button class="x" type="button" data-rm="' + i + '">✕</button>' +
      '<button class="edit" type="button" data-ed="' + i + '">تعديل</button></div>';
  }).join('');
  paintCmpBtn();
}
function addCmpFiles(files, kind){
  for(var i=0;i<files.length;i++){
    var f = files[i];
    if(!f) continue;
    if(kind === 'video' && !/^video\//.test(f.type || '') && !isVidPath(f.name)) continue;
    cmpMedia.push({ file:f, kind:kind, url:URL.createObjectURL(f), filter:'none',
      trim:{ s:0, e:0 }, adj:{ b:1, c:1, s:1, w:0 }, crop:{ a:'orig', z:1, x:0, y:0 }, path:null });
  }
  renderCmpGrid();
}

/* ---------- شاشة التعديل ---------- */
function openEditor(i){
  edItem = cmpMedia[i];
  if(!edItem) return;
  $('editPanel').hidden = false;
  $('edTitle').textContent = edItem.kind === 'video' ? 'تعديل الفيديو' : 'تعديل الصورة';
  if(edItem.kind === 'video') buildVideoEditor(); else buildImageEditor();
}
function closeEditor(){ $('editPanel').hidden = true; edItem = null; renderCmpGrid(); }

function buildImageEditor(){
  var it = edItem;
  $('edStage').innerHTML = '<div class="cropbox" id="cropBox"><img id="cropImg" src="' + esc(it.url) + '"></div>';
  var img = $('cropImg');
  function paint(){
    var box = $('cropBox');
    var A = aspectVal(it.crop.a, img.naturalWidth || 1, img.naturalHeight || 1);
    var bw = box.clientWidth || 320;
    var bh = bw / A;
    if(bh > window.innerHeight * 0.42){ bh = window.innerHeight * 0.42; bw = bh * A; }
    box.style.aspectRatio = String(A);
    box.style.width = '100%';
    box.style.maxHeight = '44vh';
    var base = Math.max(bw / (img.naturalWidth || 1), bh / (img.naturalHeight || 1));
    img.style.width = (img.naturalWidth * base) + 'px';
    img.style.height = (img.naturalHeight * base) + 'px';
    img.style.transform = 'translate(-50%,-50%) scale(' + it.crop.z + ') translate(' + (it.crop.x * 50 / it.crop.z) + '%,' + (it.crop.y * 50 / it.crop.z) + '%)';
    img.style.filter = imgFilterCss(it);
  }
  var chips = [['orig','الأصلي'],['1:1','١:١'],['4:5','٤:٥'],['16:9','١٦:٩']]
    .map(function(c){ return '<button type="button" data-aspect="' + c[0] + '" class="' + (it.crop.a === c[0] ? 'on' : '') + '">' + c[1] + '</button>'; }).join('');
  $('edControls').innerHTML =
    '<div class="chips" id="aspChips">' + chips + '</div>' +
    slider('z','زووم',1,3,0.05,it.crop.z) +
    slider('x','تحريك أفقي',-1,1,0.05,it.crop.x) +
    slider('y','تحريك رأسي',-1,1,0.05,it.crop.y) +
    slider('b','سطوع',0.5,1.6,0.02,it.adj.b) +
    slider('c','تباين',0.6,1.6,0.02,it.adj.c) +
    slider('s','تشبع',0,2,0.02,it.adj.s) +
    slider('w','دفء',0,0.6,0.02,it.adj.w);
  $('edControls').addEventListener('input', function(e){
    var k = e.target.getAttribute('data-k'); if(!k) return;
    var v = parseFloat(e.target.value);
    if(k === 'z' || k === 'x' || k === 'y') it.crop[k] = v; else it.adj[k] = v;
    var lab = e.target.parentNode.querySelector('.val'); if(lab) lab.textContent = v.toFixed(2);
    paint();
  });
  $('edControls').addEventListener('click', function(e){
    var a = e.target.getAttribute && e.target.getAttribute('data-aspect'); if(!a) return;
    it.crop.a = a;
    Array.prototype.forEach.call($('edControls').querySelectorAll('[data-aspect]'), function(b){ b.className = b.getAttribute('data-aspect') === a ? 'on' : ''; });
    paint();
  });
  if(img.complete) paint(); else img.onload = paint;
  setTimeout(paint, 60);
}

function slider(k, label, min, max, step, val){
  return '<div class="ed-row"><label>' + label + '</label><input type="range" data-k="' + k + '" min="' + min + '" max="' + max + '" step="' + step + '" value="' + val + '"><span class="val">' + Number(val).toFixed(2) + '</span></div>';
}

function buildVideoEditor(){
  var it = edItem;
  $('edStage').innerHTML = '<video id="edVid" controls playsinline preload="metadata" src="' + esc(it.url) + '"></video>';
  var v = $('edVid');
  var dur = 0;
  var chips = VFILTERS.map(function(f){ return '<button type="button" data-f="' + f[0] + '" class="' + (it.filter === f[0] ? 'on' : '') + '">' + f[1] + '</button>'; }).join('');
  $('edControls').innerHTML =
    '<div class="chips" id="filChips">' + chips + '</div>' +
    '<div class="ed-row"><label>البداية</label><input type="range" data-k="s" min="0" max="1" step="0.05" value="' + it.trim.s + '"><span class="val" id="sVal">' + it.trim.s.toFixed(2) + '</span></div>' +
    '<div class="ed-row"><label>النهاية</label><input type="range" data-k="e" min="0" max="1" step="0.05" value="' + it.trim.e + '"><span class="val" id="eVal">' + it.trim.e.toFixed(2) + '</span></div>' +
    '<div class="ed-row"><span style="color:var(--muted);font-size:12px">المعاينة بتشتغل بالمدة الحقيقية — اسحب البداية والنهاية وأنت شايف.</span></div>';
  function applyFilter(){ v.style.filter = vfilterCss(it.filter); }
  applyFilter();
  v.addEventListener('loadedmetadata', function(){
    dur = v.duration || 0;
    var s = $('edControls').querySelector('[data-k="s"]'), e = $('edControls').querySelector('[data-k="e"]');
    s.max = dur; e.max = dur;
    if(!it.trim.e) { it.trim.e = dur; e.value = dur; $('eVal').textContent = dur.toFixed(2); }
    e.min = 0;
  });
  v.addEventListener('timeupdate', function(){
    if(it.trim.e && v.currentTime >= it.trim.e){ v.pause(); }
  });
  v.addEventListener('play', function(){
    if(it.trim.s && v.currentTime < it.trim.s - 0.15) v.currentTime = it.trim.s;
  });
  $('edControls').addEventListener('input', function(e){
    var k = e.target.getAttribute('data-k'); if(!k) return;
    var val = parseFloat(e.target.value);
    it.trim[k] = val;
    if(k === 's' && it.trim.e && val > it.trim.e) { it.trim.e = val; $('edControls').querySelector('[data-k="e"]').value = val; }
    $('edControls').querySelector('#' + k + 'Val').textContent = val.toFixed(2);
    if(k === 's'){ v.currentTime = val; }
  });
  $('edControls').addEventListener('click', function(e){
    var f = e.target.getAttribute && e.target.getAttribute('data-f'); if(!f) return;
    it.filter = f;
    Array.prototype.forEach.call($('edControls').querySelectorAll('[data-f]'), function(b){ b.className = b.getAttribute('data-f') === f ? 'on' : ''; });
    applyFilter();
  });
}

/* ---------- الرفع والنشر ---------- */
async function cmpUploadAll(){
  var st = $('cmpState');
  try{
    for(var i=0;i<cmpMedia.length;i++){
      var it = cmpMedia[i];
      if(it.path) continue;
      st.textContent = 'برفع ' + arNum(i+1) + '/' + arNum(cmpMedia.length) + '…';
      if(it.kind === 'image'){
        var b = await imageBlob(it);
        it.path = await uploadBlob(b, 'jpg', 'image/jpeg');
      } else {
        it.path = await uploadBlob(it.file, extOf(it.file), it.file.type || 'video/mp4');
      }
      renderCmpGrid();
    }
    st.textContent = 'اترفع ✓ — عاين قبل ما تنشر';
  }catch(e){ st.textContent = uploadErrorText(e); }
  paintCmpBtn();
}
var cmpDraft = null;
function cmpNewDraftId(){
  try{ if(window.crypto && crypto.randomUUID) return crypto.randomUUID(); }catch(e){}
  return null;
}
function cmpDraftFor(body, rows){
  var sig = body + '|' + rows.map(function(r){ return r.path; }).join('|') + '|' + rows.length;
  if(cmpDraft && cmpDraft.sig === sig) return cmpDraft.id;
  cmpDraft = { id: cmpNewDraftId(), sig: sig };
  return cmpDraft.id;
}
async function cmpFetchPost(pid){
  var g = await sb.from('posts').select('*,post_images(*)').eq('id', pid).maybeSingle();
  if(g && !g.error && g.data) return g.data;
  return null;
}
async function cmpFinishPost(post, rows, existed){
  var imgs = (post.post_images || []).slice();
  if(imgs.length !== rows.length && post.id){
    var again = await cmpFetchPost(post.id);
    if(again){ post = again; imgs = (again.post_images || []).slice(); }
  }
  if(imgs.length !== rows.length) throw new Error('البوست اتحفظ من غير كل المرفقات');
  imgs.sort(function(a, b){ return (a.position || 0) - (b.position || 0); });
  delete post.post_images;
  for(var k = 0; k < imgs.length; k++) postImages.push(imgs[k]);
  var known = posts.some(function(x){ return x.id === post.id; });
  if(!known) posts.unshift(post);
  cmpDraft = null;
  closeCompose();
  renderFeed(); refreshTimes();
}
async function cmpPublishNow(){
  var st = $('cmpState');
  var body = $('cmpText').value.trim();
  if(!body && !cmpMedia.length) return;
  var rows = cmpMedia.map(function(it, j){ return { path:(it.path || '') + metaSuffix(it), position:j }; });
  var pid = cmpDraftFor(body, rows);
  var post = null;
  try{
    $('cmpPublish').disabled = true;
    st.textContent = 'بنشر…';
    var payload = { author:me, body:body };
    if(pid) payload.id = pid;
    var r = await sb.from('posts').insert(payload).select().maybeSingle();
    if(r.error){
      if(pid && String(r.error.code) === '23505'){
        var had = await cmpFetchPost(pid);
        if(had) return await cmpFinishPost(had, rows, true);
      }
      throw r.error;
    }
    post = r.data;
    if(!post || !post.id) throw new Error('مفيش رد من السيرفر');
    for(var j = 0; j < rows.length; j++){
      var pr = await sb.from('post_images').insert({ post_id:post.id, path:rows[j].path, position:j }).select().maybeSingle();
      if(pr.error) throw pr.error;
      if(!pr.data) throw new Error('مفيش رد من السيرفر');
    }
    await cmpFinishPost(post, rows, false);
  }catch(e){
    if(post && post.id){
      var d = await sb.from('posts').delete().eq('id', post.id);
      if(d && d.error){
        st.textContent = 'فشل النشر: ' + (e.message || e) + ' — البوست ممكن يكون موجود ناقص، افتح الحي واتأكد';
        paintCmpBtn(); return;
      }
    }
    st.textContent = 'فشل النشر: ' + (e.message || e) + ' — مفيش بوست اتنشر، جرّب تاني';
    paintCmpBtn();
  }
}
/* ---------- تشغيل القص في الحيط ---------- */
document.addEventListener('play', function(e){
  var v = e.target;
  if(!v || !v.dataset || !v.classList || !v.classList.contains('pvid')) return;
  var s = parseFloat(v.dataset.s || '0');
  if(s && v.currentTime < s - 0.15) v.currentTime = s;
}, true);
document.addEventListener('timeupdate', function(e){
  var v = e.target;
  if(!v || !v.dataset || !v.classList || !v.classList.contains('pvid')) return;
  var en = parseFloat(v.dataset.e || '0');
  if(en && v.currentTime >= en) v.pause();
}, true);

$('feedSortBtn').addEventListener('click', function(){
  feedOrder = (feedOrder === 'new') ? 'old' : 'new';
  try{ localStorage.setItem('m_feed_order_v1', feedOrder); }catch(e){}
  renderFeed();
});
function paintTabHint(){
  var box = document.querySelector('.tabs');
  if(!box) return;
  var more = box.scrollWidth - box.clientWidth - box.scrollLeft > 4;
  var start = box.scrollLeft > 4;
  if(more) box.classList.add('has-more'); else box.classList.remove('has-more');
  if(start) box.classList.add('has-more-start'); else box.classList.remove('has-more-start');
}
function syncFab(){
  var f = document.getElementById('fabCompose');
  if(!f) return;
  var onFeed = document.getElementById('tabFeed').classList.contains('on');
  var bnOn = document.querySelector('.bnav .bn.on');
  var bnFeedOn = !bnOn || bnOn.id === 'bnFeed';
  f.style.display = (onFeed && bnFeedOn && !window.__vidPlaying) ? 'flex' : 'none';
}
document.addEventListener('play', function(e){
  var v = e.target;
  if(!v || !v.tagName || v.tagName !== 'VIDEO') return;
  window.__vidPlaying = true; syncFab();
}, true);
document.addEventListener('pause', function(e){
  var v = e.target;
  if(!v || !v.tagName || v.tagName !== 'VIDEO') return;
  window.__vidPlaying = false; syncFab();
}, true);
document.addEventListener('ended', function(e){
  var v = e.target;
  if(!v || !v.tagName || v.tagName !== 'VIDEO') return;
  window.__vidPlaying = false; syncFab();
}, true);
function wireNewUI(){
  Array.prototype.forEach.call(document.querySelectorAll('.tab,.bn'), function(t){
    t.addEventListener('click', function(){ setTimeout(syncFab, 0); });
  });
  var tabsBox = document.querySelector('.tabs');
  if(tabsBox){
    tabsBox.addEventListener('scroll', paintTabHint);
    window.addEventListener('resize', paintTabHint);
    setTimeout(paintTabHint, 50);
  }
  syncFab();
$('forgotBtn').addEventListener('click', sendResetLink);
$('resetSave').addEventListener('click', saveNewPassword);
$('fabCompose').addEventListener('click', openCompose);
$('cmpClose').addEventListener('click', function(){ closeCompose(); });
$('cmpAddImage').addEventListener('click', function(){ $('cmpImages').click(); });
$('cmpAddVideo').addEventListener('click', function(){ $('cmpVideos').click(); });
$('cmpImages').addEventListener('change', function(){ addCmpFiles(this.files, 'image'); this.value = ''; });
$('cmpVideos').addEventListener('change', function(){ addCmpFiles(this.files, 'video'); this.value = ''; });
$('cmpText').addEventListener('input', paintCmpBtn);
$('cmpGrid').addEventListener('click', function(e){
  var rm = e.target.getAttribute && e.target.getAttribute('data-rm');
  if(rm !== null && rm !== undefined && rm !== ''){ cmpMedia.splice(Number(rm), 1); renderCmpGrid(); return; }
  var ed = e.target.getAttribute && e.target.getAttribute('data-ed');
  if(ed !== null && ed !== undefined && ed !== ''){ openEditor(Number(ed)); return; }
});
$('cmpUpload').addEventListener('click', cmpUploadAll);
$('cmpPublish').addEventListener('click', cmpPublishNow);
$('edBack').addEventListener('click', closeEditor);
$('edDone').addEventListener('click', closeEditor);
  $('signOutBtn').addEventListener('click', async function(){
    try{ await sb.auth.signOut(); }catch(e){}
    document.getElementById('profPanel').classList.remove('on');
    document.body.classList.add('gate-open');
    booted = false; session = null;
    var em = document.getElementById('loginEmail'); if(em) em.value = '';
  });
}
if(document.readyState === 'loading'){ document.addEventListener('DOMContentLoaded', wireNewUI); } else { wireNewUI(); }

/* ---------- تنظيف الـservice worker القديم ---------- */
if('serviceWorker' in navigator){
  navigator.serviceWorker.register('service-worker.js').catch(function(){});
}


/* ---------- تخصيص شكل الشات: ثيم + خلفية (مشترك بين الاتنين) ---------- */
var CHAT_LOOK_KEY = 'm_chat_look_v1';
var CTHEMES = [['auto','زي الموقع'],['light','فاتح'],['dark','دارك'],['rose','وردي'],['classic','كلاسيك']];
var CBGS = {
  '':      { label:'من غير', css:'', ink:'' },
  sand:    { label:'رملي',   css:'linear-gradient(160deg,#f9f3e7,#eee0ca)', ink:'#6d6157', txt:'#5c4f42' },
  rose:    { label:'ورد',    css:'linear-gradient(160deg,#fdeef2,#f6dbe4)', ink:'#8a6270', txt:'#7a4a5c' },
  mint:    { label:'نعناعي', css:'linear-gradient(160deg,#eaf6ef,#d7ecdf)', ink:'#4f6b5e', txt:'#3f5c4f' },
  sky:     { label:'سماوي',  css:'linear-gradient(160deg,#eaf2fb,#d8e6f6)', ink:'#4f5f78', txt:'#41526b' },
  night:   { label:'ليلي',   css:'linear-gradient(160deg,#1c1720,#2a2130)', ink:'#b6aab2', txt:'#efe6ec' },
  dots:    { label:'منقّط',  css:'radial-gradient(circle at 1px 1px, rgba(23,17,19,.10) 1px, transparent 0) 0 0/16px 16px, #f7f4f2', ink:'#6d666a', txt:'#5c5459' },
  lines:   { label:'خطوط',   css:'repeating-linear-gradient(45deg, rgba(23,17,19,.055) 0 2px, transparent 2px 12px), #f7f4f2', ink:'#6d666a', txt:'#5c5459' }
};
var chatLook = { theme:'auto', bg:'', img:null };
var chatLookRow = null;

function lookFromRow(row){
  var img = (row && row.background_type === 'image' && row.background_value) ? row.background_value : null;
  var bg = (!img && row && row.background_type === 'color') ? (row.background_value || '') : '';
  return { theme: (row && row.theme) || 'auto', bg: bg, img: img };
}
function lookToRow(st){
  return {
    theme: st.theme || 'auto',
    background_type: st.img ? 'image' : (st.bg ? 'color' : 'none'),
    background_value: st.img || st.bg || '',
    updated_by: me,
    updated_at: new Date().toISOString()
  };
}
function lookCacheSet(st){
  try{ localStorage.setItem(CHAT_LOOK_KEY, JSON.stringify(st)); }catch(e){}
}
function lookCacheGet(){
  var st = null;
  try{ st = JSON.parse(localStorage.getItem(CHAT_LOOK_KEY) || 'null'); }catch(e){ st = null; }
  return st || { theme:'auto', bg:'', img:null };
}
function applyLook(st){
  var box = document.querySelector('.chat-box'), body = $('chatBody');
  if(!box || !body) return;
  chatLook = { theme: st.theme || 'auto', bg: st.bg || '', img: st.img || null };
  var th = chatLook.theme, bg = chatLook.bg;
  box.setAttribute('data-ctheme', th);
  box.setAttribute('data-bg', bg);
  body.style.background = '';
  if(chatLook.img){ body.style.background = 'url("' + chatLook.img + '") center/cover no-repeat'; }
  else if(bg && CBGS[bg] && CBGS[bg].css){ body.style.background = CBGS[bg].css; }
  if(bg && CBGS[bg] && CBGS[bg].ink) box.style.setProperty('--c-muted', CBGS[bg].ink);
  else box.style.removeProperty('--c-muted');
  if(bg || chatLook.img) box.style.setProperty('--c-daysep', 'rgba(127,127,127,.18)');
  else box.style.removeProperty('--c-daysep');
  markChatChips();
}
async function loadChatLook(){
  applyLook(lookCacheGet());
  try{
    var r = await sb.from('chat_settings').select('*').limit(1).maybeSingle();
    if(!r.error && r.data){ chatLookRow = r.data; var st = lookFromRow(r.data); applyLook(st); lookCacheSet(st); }
  }catch(e){}
}
async function saveLook(patch){
  var st = { theme: chatLook.theme, bg: chatLook.bg, img: chatLook.img };
  for(var k in patch){ st[k] = patch[k]; }
  if(st.img) st.bg = '';
  applyLook(st);
  lookCacheSet(st);
  var row = lookToRow(st);
  var msg = $('csheetMsg');
  try{
    if(chatLookRow && chatLookRow.id){
      var u = await sb.from('chat_settings').update(row).eq('id', chatLookRow.id);
      if(u.error) throw u.error;
      chatLookRow = Object.assign({}, chatLookRow, row);
    } else {
      var ins = await sb.from('chat_settings').insert(row).select().maybeSingle();
      if(ins.error) throw ins.error;
      chatLookRow = ins.data;
    }
    if(msg) msg.textContent = 'اتحفظ — منة هتشوفه على طول';
  }catch(e){
    if(msg) msg.textContent = 'اتحفظ على الجهاز بس — النت أو الجدول مش متاح دلوقتي';
  }
}
function lookToast(uid){
  var el = $('lookToast');
  if(!el) return;
  el.textContent = nameOf(uid) + ' غيّر شكل الشات';
  el.hidden = false;
  el.classList.remove('on');
  void el.offsetWidth;
  el.classList.add('on');
  clearTimeout(lookToast._t);
  lookToast._t = setTimeout(function(){
    el.classList.remove('on');
    setTimeout(function(){ el.hidden = true; }, 280);
  }, 3200);
}
function markChatChips(){
  var t = $('cthemes'), b = $('cbgs');
  if(t) Array.prototype.forEach.call(t.querySelectorAll('[data-ctheme]'), function(el){
    el.classList.toggle('on', el.getAttribute('data-ctheme') === chatLook.theme);
  });
  if(b) Array.prototype.forEach.call(b.querySelectorAll('[data-bgid]'), function(el){
    el.classList.toggle('on', !chatLook.img && el.getAttribute('data-bgid') === chatLook.bg);
  });
}
function buildChatLookUI(){
  var t = $('cthemes'), b = $('cbgs');
  if(!t || !b) return;
  if(!t.innerHTML){
    t.innerHTML = CTHEMES.map(function(x){
      return '<button class="ctheme" type="button" data-ctheme="' + x[0] + '">' + x[1] + '</button>';
    }).join('');
  }
  if(!b.innerHTML){
    var out = '';
    for(var k in CBGS){
      if(k === ''){ out += '<button class="cbg plain" type="button" data-bgid="">من غير</button>'; }
      else { out += '<button class="cbg" type="button" data-bgid="' + k + '" style="background:' + CBGS[k].css + ';color:' + (CBGS[k].txt || '#fff') + ';text-shadow:none">' + CBGS[k].label + '</button>'; }
    }
    out += '<button class="cbg up" type="button" id="cbgPick">+ صورة</button>';
    b.innerHTML = out;
  }
  markChatChips();
}
function compressChatBg(file){
  return new Promise(function(resolve, reject){
    var img = new Image(), url = URL.createObjectURL(file);
    img.onload = function(){
      URL.revokeObjectURL(url);
      var w = img.naturalWidth || 1080, h = img.naturalHeight || 1080, maxW = 1080;
      if(w > maxW){ h = Math.round(h * maxW / w); w = maxW; }
      var c = document.createElement('canvas');
      c.width = w; c.height = h;
      c.getContext('2d').drawImage(img, 0, 0, w, h);
      var q = 0.86, out = c.toDataURL('image/jpeg', q);
      while(out.length > 400000 && q > 0.42){ q -= 0.1; out = c.toDataURL('image/jpeg', q); }
      if(out.length > 400000){
        var k2 = Math.sqrt(400000 / out.length) * 0.98;
        var c2 = document.createElement('canvas');
        c2.width = Math.max(1, Math.round(w * k2));
        c2.height = Math.max(1, Math.round(h * k2));
        c2.getContext('2d').drawImage(c, 0, 0, c2.width, c2.height);
        out = c2.toDataURL('image/jpeg', 0.78);
      }
      resolve(out);
    };
    img.onerror = function(){ URL.revokeObjectURL(url); reject(new Error('الصورة مش بتتقرا')); };
    img.src = url;
  });
}
if($('chatGear')) $('chatGear').addEventListener('click', function(){
  buildChatLookUI();
  var m = $('csheetMsg'); if(m) m.textContent = '';
  $('csheet').classList.add('on');
});
if($('csheetClose')) $('csheetClose').addEventListener('click', function(){ $('csheet').classList.remove('on'); });
/* ١١٢: تصدير المحادثة كملف نصي */
if($('chatExp')) $('chatExp').addEventListener('click', function(){
  var body = $('chatBody'); if(!body) return;
  var her = ($('herName') && $('herName').textContent.trim()) || 'منة';
  var out = ['ذكرياتنا — نسخة من المحادثة', 'اتصدّرت: ' + new Date().toLocaleString('ar-EG'), ''];
  Array.prototype.forEach.call(body.querySelectorAll('.daysep, .msg'), function(el){
    if(el.classList.contains('daysep')){ out.push('', '— ' + (el.textContent || '').replace(/\s+/g,' ').trim() + ' —'); return; }
    var at = el.getAttribute('data-at') || '', tm = '';
    if(at){ var d = new Date(at); if(!isNaN(d)) tm = ('0'+d.getHours()).slice(-2) + ':' + ('0'+d.getMinutes()).slice(-2); }
    var mine = el.classList.contains('mine');
    var c = el.cloneNode(true);
    Array.prototype.forEach.call(c.querySelectorAll('.meta,.re,.quote,.tick'), function(x){ x.remove(); });
    var hasImg = !!c.querySelector('img');
    Array.prototype.forEach.call(c.querySelectorAll('img'), function(x){ x.remove(); });
    var txt = (c.textContent || '').replace(/\s+/g, ' ').trim();
    if(hasImg) txt = (txt ? txt + ' ' : '') + '[صورة]';
    if(!txt) return;
    out.push('[' + tm + '] ' + (mine ? 'عبدالله' : her) + ': ' + txt);
  });
  if(out.length < 4){ var m0 = $('csheetMsg'); if(m0) m0.textContent = 'مفيش كلام للتصدير'; return; }
  var blob = new Blob(['\ufeff' + out.join('\n')], { type: 'text/plain;charset=utf-8' });
  var u = URL.createObjectURL(blob), a = document.createElement('a');
  a.href = u; a.download = 'chat-' + new Date().toISOString().slice(0,10) + '.txt';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(function(){ URL.revokeObjectURL(u); }, 4000);
  var m = $('csheetMsg'); if(m) m.textContent = 'اتصدّرت ✓';
});
if($('csheet')) $('csheet').addEventListener('click', function(e){ if(e.target === this) this.classList.remove('on'); });
if($('cthemes')) $('cthemes').addEventListener('click', function(e){
  var b = e.target.closest ? e.target.closest('[data-ctheme]') : null;
  if(!b) return;
  saveLook({ theme: b.getAttribute('data-ctheme') });
});
if($('cbgs')) $('cbgs').addEventListener('click', function(e){
  var up = e.target.closest ? e.target.closest('#cbgPick') : null;
  if(up){ $('cbgFile').click(); return; }
  var b = e.target.closest ? e.target.closest('[data-bgid]') : null;
  if(!b) return;
  saveLook({ bg: b.getAttribute('data-bgid'), img: null });
});
if($('cbgFile')) $('cbgFile').addEventListener('change', async function(){
  var f = this.files && this.files[0];
  this.value = '';
  if(!f) return;
  var msg = $('csheetMsg');
  if(msg) msg.textContent = 'بجهّز الصورة…';
  try{
    var data = await compressChatBg(f);
    var kb = Math.round((data.length * 0.75) / 1024);
    if(msg) msg.textContent = 'بترفع…';
    await saveLook({ img: data });
    if(msg && !msg.textContent.indexOf('اتحفظ') !== 0) msg.textContent = 'الخلفية اتحفظت (' + arNum(kb) + ' كيلو)';
  }catch(err){
    if(msg) msg.textContent = 'مش قدرت أستخدم الصورة دي';
  }
});
applyLook(lookCacheGet());

/* ---------- تحديث ذاتي: البيانات + نسخة الموقع ---------- */
(function(){
  var VKEY = 'm_ver_tag';
  var feedSig = null;
  function typing(){
    var a = document.activeElement;
    if(a && /^(INPUT|TEXTAREA)$/.test(a.tagName)) return true;
    if($('chatInput') && $('chatInput').value.trim()) return true;
    return false;
  }
  async function checkVersion(){
    if(document.hidden || typing()) return;
    try{
      var r = await fetch(location.pathname + '?v=' + Date.now(), { method:'HEAD', cache:'no-store' });
      var tag = r.headers.get('etag') || r.headers.get('last-modified') || '';
      if(!tag) return;
      var prev = sessionStorage.getItem(VKEY);
      if(!prev){ sessionStorage.setItem(VKEY, tag); return; }
      if(prev !== tag){ sessionStorage.setItem(VKEY, tag); location.reload(); }
    }catch(e){}
  }
  async function softRefresh(){
    if(document.hidden || !me) return;
    try{
      await Promise.all([loadMemories(), loadPosts(), loadLoves(), loadComments(), loadMessages(), loadPostImages()]);
      var sig = posts.length + '|' + memories.length + '|' + comments.length + '|' + loves.length + '|' + postImages.length;
      if(feedSig === null){ feedSig = sig; }
      else if(sig !== feedSig){ feedSig = sig; renderFeed(); }
      paintStats(); paintOnThisDay(); paintDailyQ(); refreshTimes();
      if(chatOpen) renderChat();
    }catch(e){}
  }
  setInterval(softRefresh, 45000);
  setInterval(checkVersion, 90000);
  document.addEventListener('visibilitychange', function(){
    if(document.hidden) return;
    setTimeout(softRefresh, 2500);
    setTimeout(checkVersion, 4000);
  });
})();

/* ---------- الرجوع لنفس المكان بعد تحديث الصفحة ---------- */
(function(){
  var TK = 'mem_tab', SK = 'mem_scroll';
  function saveScroll(){
    try{ if(session) localStorage.setItem(SK, String(Math.round(window.scrollY || 0))); }catch(e){}
  }
  var tmr = 0;
  window.addEventListener('scroll', function(){
    lastY = window.scrollY || 0;
    if(tmr) return;
    tmr = setTimeout(function(){ tmr = 0; saveScroll(); }, 200);
  }, { passive:true });
  window.addEventListener('pagehide', saveScroll);
  document.addEventListener('visibilitychange', function(){ if(document.visibilityState === 'hidden') saveScroll(); });
  document.addEventListener('click', function(e){
    var b = e.target && e.target.closest ? e.target.closest('.tab') : null;
    if(b && b.id){
      try{ if(typeof TAB_SCROLL === 'object' && CUR_TAB) TAB_SCROLL[CUR_TAB] = window.scrollY || 0; }catch(err){}
      try{ localStorage.setItem(TK, b.id); }catch(err){}
    }
  }, true);
  function restore(){
    var id = null, y = 0;
    try{ id = localStorage.getItem(TK); y = Number(localStorage.getItem(SK) || 0) || 0; }catch(e){}
    if(id){
      var el = document.getElementById(id);
      if(el && el.classList && !el.classList.contains('on')){ try{ el.click(); }catch(e){} }
    }
    if(y > 0){
      var tries = 0;
      var go = function(){
        var max = Math.max(0, (document.documentElement.scrollHeight || 0) - window.innerHeight);
        window.scrollTo(0, Math.min(y, max));
        tries++;
        if(Math.abs(window.scrollY - y) > 8 && tries < 8) setTimeout(go, 350);
      };
      go();
    }
  }
  function schedule(){ setTimeout(restore, 300); }
  if(document.readyState === 'complete') schedule(); else window.addEventListener('load', schedule);
  var brand = document.querySelector('.brand');
  if(brand){
    brand.style.cursor = 'pointer';
    brand.title = 'الرجوع للبداية';
    brand.addEventListener('click', function(){
      try{ localStorage.removeItem(SK); localStorage.removeItem(TK); }catch(e){}
      var f = document.getElementById('tabFeed'); if(f) f.click();
      window.scrollTo(0, 0);
    });
  }
})();

/* ---------- الإقلاع ---------- */
var booted = false;
async function startApp(s){
  if(booted) return;
  booted = true;
  session = s;
  document.body.classList.remove('gate-open');
  try{ await boot(); }catch(e){ booted = false; }
}
(async function(){
  var r = await sb.auth.getSession();
  if(r.data && r.data.session){
    if((location.hash || '').indexOf('type=recovery') >= 0 || (location.search || '').indexOf('type=recovery') >= 0){
      session = r.data.session; openResetBox(); return;
    }
    await startApp(r.data.session); return;
  }
  /* ممكن العميل لسه بيسترجع الجلسة من التخزين — نستنى لحظة قبل ما نعرض شاشة الدخول */
  var unsub = null;
  var sub = sb.auth.onAuthStateChange(function(ev, s){
    if(s){ if(unsub){ try{ unsub(); }catch(e){} } startApp(s); }
  });
  unsub = function(){ try{ sub.data.subscription.unsubscribe(); }catch(e){} };
  setTimeout(function(){ if(!booted) unsub(); }, 3000);
})();
sb.auth.onAuthStateChange(function(ev, s){
  if(ev === 'PASSWORD_RECOVERY'){ openResetBox(); return; }
  if(ev === 'TOKEN_REFRESHED' && s) session = s;
  if(ev === 'SIGNED_IN' && s && !booted) startApp(s);
  if(ev === 'SIGNED_OUT'){ session = null; booted = false; document.body.classList.add('gate-open'); }
});

/* ===== دفعة ٢: شكل وهوية + أساسيات الحيط ===== */
(function(){
  var VER = '٢ · ١٨ ديسمبر ٢٠٢٦';
  function $(id){ return document.getElementById(id); }

  /* ٢٤: شعار قلب صغير جنب الاسم */
  var brand = document.querySelector('.brand');
  if(brand && !brand.querySelector('svg')){
    brand.insertAdjacentHTML('afterbegin', '<svg class="brand-heart" viewBox="0 0 40 22" width="24" height="13" aria-hidden="true"><path d="M11 21.6C9 20 0 13.4 0 7.1 0 3.2 3.2 0 7.1 0c2 0 3.8.9 4.9 2.5C13.1.9 14.9 0 16.9 0 20.8 0 24 3.2 24 7.1c0 6.3-9 12.9-11 14.5z" fill="currentColor"/><path d="M28.4 20.3C26.9 19 20.2 13.6 20.2 8.4c0-3.3 2.5-6 5.9-6 1.6 0 3 .7 4 2 1-1.3 2.4-2 4-2 3.4 0 5.9 2.7 5.9 6 0 5.2-6.7 10.6-8.2 11.9z" fill="currentColor" opacity=".45"/></svg>');
  }

  /* ٢١: نسخة الموقع في البروفايل */
  var out = $('signOutBtn');
  if(out && !$('verLine')){
    var p = document.createElement('p');
    p.id = 'verLine'; p.className = 'prof-msg'; p.style.opacity = '.6'; p.style.fontSize = '11px';
    p.textContent = 'نسخة ' + VER;
    out.parentNode.insertBefore(p, out);
  }

  /* ١٧: شريط منة وحالتها في تاب الحيط */
  var feedPanel = $('feedPanel');
  if(feedPanel && !$('stripMe')){
    var strip = document.createElement('div');
    strip.className = 'strip-me'; strip.id = 'stripMe';
    var anchor = feedPanel.querySelector('.feed-sort');
    feedPanel.insertBefore(strip, anchor ? anchor.nextSibling : feedPanel.firstChild);
    window.paintStrip = function(){
      var her = (typeof isMe === 'function' && isMe(me)) ? HER_ID : ME_ID;
      var pr = (typeof profiles !== 'undefined' && profiles && profiles[her]) || {};
      var nm = (typeof nameOf === 'function') ? nameOf(her) : '';
      var st = pr.status || '';
      strip.innerHTML = avatarHtml(her, 'her small') + '<span class="st"><b>' + esc(nm) + '</b>' + (st ? ' · ' + esc(st) : '') + '</span>';
    };
    window.paintStrip();
  }

  /* ٦: سكيلتون لحد ما البيانات توصل */
  var feedBox = $('feed');
  if(feedBox && !feedBox.children.length){
    var one = '<div class="skel"><div class="sk" style="height:13px;width:36%;margin-bottom:10px"></div>' +
              '<div class="sk" style="height:11px;width:88%;margin-bottom:7px"></div>' +
              '<div class="sk" style="height:11px;width:70%;margin-bottom:12px"></div>' +
              '<div class="sk" style="height:170px"></div></div>';
    feedBox.innerHTML = one + one + one;
  }

  /* ٣ + ١٨: هيدر ينحف وياخد ظل مع السكرول */
  var hdr = document.querySelector('header.top');
  if(hdr){
    var onScroll = function(){
      var y = window.scrollY || 0;
      hdr.classList.toggle('scrolled', y > 4);
      hdr.classList.toggle('thin', y > 60);
    };
    window.addEventListener('scroll', onScroll, { passive:true });
    onScroll();
  }

  function toast(msg){
    var t = $('lookToast');
    if(!t) return;
    t.textContent = msg; t.hidden = false;
    t.classList.remove('on');
    void t.offsetWidth;
    t.classList.add('on');
    clearTimeout(t._t);
    t._t = setTimeout(function(){
      t.classList.remove('on');
      setTimeout(function(){ t.hidden = true; }, 280);
    }, 1800);
  }

  function burst(el){
    var r = el.getBoundingClientRect();
    var d = document.createElement('div');
    d.className = 'heartburst';
    d.textContent = '❤️';
    d.style.left = (r.left + r.width/2 - 31) + 'px';
    d.style.top = (r.top + r.height/2 - 34) + 'px';
    document.body.appendChild(d);
    setTimeout(function(){ d.remove(); }, 650);
  }

  function marks(){ try{ return JSON.parse(localStorage.getItem('mem_marks') || '[]'); }catch(e){ return []; } }
  function setMarks(a){ try{ localStorage.setItem('mem_marks', JSON.stringify(a)); }catch(e){} }

  /* ٣٧ + ٣٦ + ٣٤ + ٣٨: اقرا المزيد · جديد · مفضلة · مشاركة */
  var seenAt = 0;
  try{ seenAt = Number(localStorage.getItem('mem_seen_at') || 0) || 0; }catch(e){}
  window.decorateFeed = function(){
    var m = marks();
    document.querySelectorAll('.card[data-post]').forEach(function(card){
      var pid = card.getAttribute('data-post');
      var body = card.querySelector('.body');
      if(body && !body.dataset.done){
        body.dataset.done = '1';
        var txt = body.textContent || '';
        if(txt.length > 250){
          body.classList.add('clip');
          var b = document.createElement('button');
          b.type = 'button'; b.className = 'more-btn'; b.textContent = 'اقرا المزيد';
          b.addEventListener('click', function(){
            var clipped = body.classList.toggle('clip');
            b.textContent = clipped ? 'اقرا المزيد' : 'أقل';
          });
          body.parentNode.insertBefore(b, body.nextSibling);
        }
      }
      var when = card.querySelector('.post-head .when');
      if(when && seenAt && !when.querySelector('.chip-new')){
        var rel = when.querySelector('[data-rel]');
        var t0 = rel ? Date.parse(rel.getAttribute('data-rel')) : 0;
        if(t0 && t0 > seenAt) when.insertAdjacentHTML('beforeend', '<span class="chip-new">جديد</span>');
      }
      var bar = card.querySelector('.bar');
      if(bar && !bar.querySelector('[data-mark]')){
        var wrap = document.createElement('span');
        wrap.className = 'post-extra';
        var on = m.indexOf(pid) >= 0;
        wrap.innerHTML = '<button type="button" data-mark="' + esc(pid) + '" class="' + (on ? 'on' : '') + '" aria-label="حفظ">' + (on ? '★' : '☆') + '</button>' +
                         '<button type="button" data-share="' + esc(pid) + '" aria-label="مشاركة">🔗</button>';
        bar.appendChild(wrap);
      }
    });
  };
  if(typeof renderFeed === 'function'){
    var _rf = renderFeed;
    renderFeed = function(){
      var r = _rf.apply(null, arguments);
      try{ window.decorateFeed(); if(window.paintStrip) window.paintStrip(); }catch(e){}
      return r;
    };
  }
  window.decorateFeed();
  if(window.paintStrip) window.paintStrip();
  setTimeout(function(){ try{ localStorage.setItem('mem_seen_at', String(Date.now())); }catch(e){} }, 5000);

  document.addEventListener('click', function(e){
    var t = e.target;
    var mk = t.closest ? t.closest('[data-mark]') : null;
    if(mk){
      var pid = mk.getAttribute('data-mark');
      var arr = marks(), i = arr.indexOf(pid);
      if(i >= 0){ arr.splice(i,1); mk.classList.remove('on'); mk.textContent = '☆'; toast('اتشال من المفضلة'); }
      else { arr.push(pid); mk.classList.add('on'); mk.textContent = '★'; toast('اتحفظ في المفضلة'); }
      setMarks(arr);
      return;
    }
    var sh = t.closest ? t.closest('[data-share]') : null;
    if(sh){
      var link = location.origin + location.pathname + '#p=' + sh.getAttribute('data-share');
      if(navigator.clipboard && navigator.clipboard.writeText){
        navigator.clipboard.writeText(link).then(function(){ toast('اتنسخ لينك البوست'); }, function(){ toast(link); });
      } else { toast(link); }
      return;
    }
  }, false);

  /* ٢٧ + ٣٠: ضغطتين على الصورة = لاڤ · ضغطة = العارض */
  document.addEventListener('click', function(e){
    var im = e.target && e.target.closest ? e.target.closest('.imgs img') : null;
    if(!im || !im.src) return;
    var now = Date.now();
    if(im._tap && now - im._tap < 320){
      clearTimeout(im._view);
      im._tap = 0;
      var card = im.closest('.card[data-post]');
      if(card){
        var loved = card.querySelector('.act.loved');
        if(!loved && typeof toggleLove === 'function') toggleLove(card.getAttribute('data-post'));
        burst(im);
      }
      return;
    }
    im._tap = now;
    im._view = setTimeout(function(){ im._tap = 0; if(window.openImgViewer) window.openImgViewer(im.src); }, 300);
  }, false);

  /* ١٥: افتكرني — ذكرى عشوائية */
  var hdrAv = $('hdrAv');
  if(hdrAv && !$('memBtn')){
    var btn = document.createElement('button');
    btn.id = 'memBtn'; btn.type = 'button'; btn.className = 'hdr-mem';
    btn.setAttribute('aria-label', 'افتكرني');
    btn.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3.2l1.9 4.6 4.6 1.9-4.6 1.9L12 16.2l-1.9-4.6L5.5 9.7l4.6-1.9z"/><path d="M18.6 15.4l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z"/></svg>';
    btn.addEventListener('click', function(){
      var cards = document.querySelectorAll('#feed .card');
      if(!cards.length){ toast('لسه مفيش ذكريات'); return; }
      var pick = cards[Math.floor(Math.random() * cards.length)];
      pick.scrollIntoView({ behavior:'smooth', block:'center' });
      pick.classList.remove('flash');
      void pick.offsetWidth;
      pick.classList.add('flash');
      var im = pick.querySelector('.imgs img');
      if(im && window.openImgViewer) setTimeout(function(){ window.openImgViewer(im.src); }, 420);
    });
    if(hdrAv.parentNode) hdrAv.parentNode.insertBefore(btn, hdrAv.nextSibling);
  }

  /* ٣٣: بحث بالتاريخ (سنة أو شهر عربي) */
  var MONTHS = {'يناير':1,'فبراير':2,'مارس':3,'ابريل':4,'أبريل':4,'مايو':5,'يونيو':6,'يوليو':7,'اغسطس':8,'أغسطس':8,'سبتمبر':9,'اكتوبر':10,'أكتوبر':10,'نوفمبر':11,'ديسمبر':12};
  window.dateQuery = function(q){
    q = String(q || '').trim();
    if(!q) return null;
    var y = q.match(/^(20\d\d)$/);
    if(y) return { y:Number(y[1]) };
    var mo = MONTHS[q];
    if(mo) return { m:mo };
    return null;
  };

  /* لينك مباشر لبوست */
  (function(){
    var h = location.hash || '';
    if(h.indexOf('#p=') !== 0) return;
    var pid = h.slice(3);
    setTimeout(function(){
      var card = document.querySelector('.card[data-post="' + pid + '"]');
      if(card){ card.scrollIntoView({ block:'center' }); card.classList.add('flash'); }
    }, 1200);
  })();
})();

/* ===== دفعة ٣أ: شاشة النشر صفحة كاملة + عنوان التاب (١٨ ديسمبر) ===== */
(function(){
  function $(id){ return document.getElementById(id); }

  /* ---- عنوان الصفحة بيتغير مع التاب (بند ١٦٩) ---- */
  var TITLES = { wall:'ذكرياتنا', chat:'الشات · ذكرياتنا', games:'الألعاب · ذكرياتنا' };
  function paintTitle(){
    var h = (location.hash || '').replace('#','');
    var t = TITLES[h] || TITLES.wall;
    if(document.title !== t) document.title = t;
  }
  window.addEventListener('hashchange', paintTitle);
  window.addEventListener('popstate', function(){ setTimeout(paintTitle, 0); });
  document.addEventListener('click', function(e){
    if(e.target && e.target.closest && e.target.closest('.bn,.tab')) setTimeout(paintTitle, 30);
  }, true);
  setInterval(paintTitle, 2000);
  paintTitle();

  /* ---- شاشة النشر: تلميح + كاميرا + حجم الملف + سبينر النشر ---- */
  function setupCompose(){
  var panel = $('composePanel'), grid = $('cmpGrid'), text = $('cmpText');
  if(!panel || !grid) return;

  var drop = document.createElement('div');
  drop.id = 'cmpDrop';
  drop.innerHTML = '<b>اسحب صورة أو فيديو هنا</b>أو اختَر من الأزرار تحت — وتقدر تنشر كلام لوحده من غير أي صورة.';
  grid.parentNode.insertBefore(drop, grid);

  var camInput = document.createElement('input');
  camInput.type = 'file'; camInput.accept = 'image/*'; camInput.setAttribute('capture','environment');
  camInput.id = 'cmpCamInput'; camInput.hidden = true;
  panel.appendChild(camInput);

  var camBtn = document.createElement('button');
  camBtn.type = 'button'; camBtn.id = 'cmpCam';
  camBtn.textContent = '📷 كاميرا';
  var acts = panel.querySelector('.cmp-actions');
  if(acts) acts.appendChild(camBtn);

  camInput.addEventListener('change', function(){
    if(this.files && this.files.length && typeof addCmpFiles === 'function') addCmpFiles(this.files, 'image');
    this.value = '';
  });
  camBtn.addEventListener('click', function(){ camInput.click(); });

  function sizeText(b){
    if(!b) return '';
    if(b > 1048576) return (b/1048576).toFixed(1) + ' MB';
    return Math.max(1, Math.round(b/1024)) + ' KB';
  }
  function paintDrop(){
    var has = grid.children.length > 0;
    drop.hidden = has;
    grid.style.display = has ? '' : 'none';
  }
  function paintSizes(){
    Array.prototype.forEach.call(grid.querySelectorAll('.cmp-item'), function(el){
      if(el.querySelector('.cmp-size')) return;
      var x = el.querySelector('[data-rm]');
      var i = x ? Number(x.getAttribute('data-rm')) : -1;
      var it = (typeof cmpMedia !== 'undefined' && cmpMedia[i]) ? cmpMedia[i] : null;
      if(!it || !it.file) return;
      var s = document.createElement('span');
      s.className = 'cmp-size';
      s.textContent = sizeText(it.file.size);
      el.appendChild(s);
    });
  }
  var mo = new MutationObserver(function(){ paintDrop(); paintSizes(); });
  mo.observe(grid, { childList:true, subtree:true });
  paintDrop();

  /* السحب والإفلات */
  panel.addEventListener('dragover', function(e){
    e.preventDefault();
    if(grid.children.length === 0) drop.classList.add('on');
  });
  panel.addEventListener('dragleave', function(){ drop.classList.remove('on'); });
  panel.addEventListener('drop', function(e){
    e.preventDefault(); drop.classList.remove('on');
    if(!e.dataTransfer || !e.dataTransfer.files || !e.dataTransfer.files.length) return;
    if(typeof addCmpFiles !== 'function') return;
    var files = e.dataTransfer.files, imgs = [], vids = [];
    for(var i=0;i<files.length;i++){
      var f = files[i];
      if(/^video\//.test(f.type || '') || /\.(mp4|mov|webm|m4v)$/i.test(f.name || '')) vids.push(f); else imgs.push(f);
    }
    if(imgs.length) addCmpFiles(imgs, 'image');
    if(vids.length) addCmpFiles(vids, 'video');
  });

  /* سبينر على زر النشر + رسالة نجاح + الرجوع لأول الحيط بعد النشر (٥٩ · ٢٥٢ · ٦٠) */
  var st = $('cmpState'), pub = $('cmpPublish'), wasPublishing = false;
  if(st){
    new MutationObserver(function(){
      var t = (st.textContent || '');
      if(pub) pub.classList.toggle('busy', t.indexOf('بنشر') === 0 || t.indexOf('برفع') === 0);
      if(t.indexOf('بنشر') === 0) wasPublishing = true;
    }).observe(st, { childList:true, characterData:true, subtree:true });
  }
  new MutationObserver(function(){
    if(panel.hidden && wasPublishing){
      wasPublishing = false;
      try{
        var lt = document.getElementById('lookToast');
        if(lt){ lt.textContent = 'اتنشر ✓'; lt.hidden = false; setTimeout(function(){ lt.hidden = true; }, 2200); }
      }catch(e){}
      try{ window.scrollTo({ top:0, behavior:'smooth' }); }catch(e){ window.scrollTo(0,0); }
    }
  }).observe(panel, { attributes:true, attributeFilter:['hidden'] });

  /* الوضع الكامل: منع تمرير الخلفية والشاشة تبدأ من فوق */
  new MutationObserver(function(){
    document.body.style.overflow = panel.hidden ? '' : 'hidden';
    if(!panel.hidden){
      var b = panel.querySelector('.sheet-body'); if(b) b.scrollTop = 0;
    }
  }).observe(panel, { attributes:true, attributeFilter:['hidden'] });
  }
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', setupCompose);
  else setupCompose();
})();

/* ===== دفعة ٣ب: زر فوق + حيط فاضي + مفيش نت + رسالة خطأ (١٨ ديسمبر) ===== */
(function(){
  function $(id){ return document.getElementById(id); }
  function ready(fn){ if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fn); else fn(); }

  ready(function(){
    /* ١٧٠: زر «فوق» */
    var top = document.createElement('button');
    top.id = 'toTop'; top.type = 'button'; top.setAttribute('aria-label','فوق'); top.textContent = '↑';
    document.body.appendChild(top);
    top.addEventListener('click', function(){ window.scrollTo({ top:0, behavior:'smooth' }); });
    var onScroll = function(){ top.classList.toggle('on', (window.scrollY || 0) > 520); };
    window.addEventListener('scroll', onScroll, { passive:true });
    onScroll();

    /* ٢٤٣: حيط فاضي — شكل + زر «اكتب أول بوست» */
    var feed = $('feed');
    if(feed && feed.parentNode){
      var box = document.createElement('div');
      box.id = 'emptyWall';
      box.innerHTML = '<b>لسه مفيش حاجة هنا</b>أول بوست بينا يبقى بداية الحكاية — صورة، فيديو، أو كلمتين.' +
                      '<button type="button" id="emptyWallBtn">اكتب أول بوست</button>';
      feed.parentNode.insertBefore(box, feed);
      var b = $('emptyWallBtn');
      if(b) b.addEventListener('click', function(){ if(typeof openCompose === 'function') openCompose(); });
      var check = function(){
        var busy = feed.querySelector('.skel');
        /* ٢٤٣: renderFeed بيحط <div class="empty"> جوه الحيط، فكان الشرط عمره ما يتحقق */
        var kids = Array.prototype.filter.call(feed.children, function(x){ return !x.classList.contains('empty'); });
        box.classList.toggle('on', !busy && kids.length === 0);
      };
      new MutationObserver(check).observe(feed, { childList:true });
      setTimeout(check, 2500);
    }

    /* ٢٤٦: بانر «مفيش نت» + إعادة محاولة */
    var off = document.createElement('div');
    off.id = 'offBanner';
    off.innerHTML = 'مفيش نت — بتشوف آخر نسخة محفوظة · <span style="text-decoration:underline;cursor:pointer" id="offRetry">حاول تاني</span>';
    document.body.appendChild(off);
    function paintNet(){
      var offline = navigator.onLine === false;
      if(offline){
        var cached = document.querySelectorAll('#feed .card[data-post]').length;
        var msg = cached ? 'مفيش نت — بتشوف آخر نسخة محفوظة' : 'مفيش نت — الذكريات هتظهر لما النت يرجع';
        off.innerHTML = msg + ' · <span style="text-decoration:underline;cursor:pointer" id="offRetry">حاول تاني</span>';
        var rr = $('offRetry');
        if(rr) rr.addEventListener('click', function(){ location.reload(); });
      }
      off.classList.toggle('on', offline);
    }
    window.addEventListener('online', paintNet);
    window.addEventListener('offline', paintNet);
    paintNet();

    /* ٢٥٣: رسالة خطأ مفهومة بدل شاشة بيضا */
    var eb = document.createElement('div');
    eb.id = 'errBox';
    eb.innerHTML = '<b>حصلت مشكلة</b> — جرّب تحديث الصفحة.<span class="x" id="errX">✕</span>';
    document.body.appendChild(eb);
    var last = 0;
    function showErr(){
      var now = Date.now();
      if(now - last < 12000) return;
      last = now;
      eb.classList.add('on');
      setTimeout(function(){ eb.classList.remove('on'); }, 6000);
    }
    window.addEventListener('error', showErr);
    window.addEventListener('unhandledrejection', showErr);
    var x = $('errX');
    if(x) x.addEventListener('click', function(){ eb.classList.remove('on'); });
  });
})();

/* ===== دفعة ٣ج: تعليقات فاضية + شات فاضي (١٨ ديسمبر) ===== */
(function(){
  function ready(fn){ if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fn); else fn(); }
  ready(function(){
    /* ٢٥٠: سطر «كون أول واحد يعلّق» جوه أي بوست من غير تعليقات */
    var feed = document.getElementById('feed');
    if(feed){
      var decorate = function(){
        Array.prototype.forEach.call(feed.querySelectorAll('.cmts'), function(c){
          var has = c.querySelector('.cmt');
          var hint = c.querySelector('.cmt-none');
          if(!has && !hint){
            var d = document.createElement('div');
            d.className = 'cmt-none';
            d.textContent = 'كون أول واحد يعلّق — كلمة صغيرة بتفرق.';
            c.insertBefore(d, c.firstChild);
          } else if(has && hint){
            hint.remove();
          }
        });
      };
      var queued = false;
      new MutationObserver(function(){
        if(queued) return;
        queued = true;
        requestAnimationFrame(function(){ queued = false; decorate(); });
      }).observe(feed, { childList:true, subtree:true });
      setTimeout(decorate, 1500);
    }

    /* ٢٤٤: شات فاضي — رسالة ترحيب */
    var body = document.getElementById('chatBody');
    if(body){
      var box = document.createElement('div');
      box.id = 'chatEmpty';
      box.innerHTML = '<b>لسه مفيش كلام هنا</b>ابعت أول رسالة — «وحشتني» بتكفي.';
      body.parentNode.insertBefore(box, body);
      var check = function(){
        var n = body.querySelectorAll('.msg').length;
        box.classList.toggle('on', n === 0);
      };
      new MutationObserver(check).observe(body, { childList:true });
      setTimeout(check, 2000);
    }
  });
})();

/* ===== إصلاح: سطر إسناد قطع الشطرنج مكانه جوه تاب الشطرنج بس ===== */
(function(){
  function ready(fn){ if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fn); else fn(); }
  ready(function(){
    var c = document.querySelector('.credit');
    var chess = document.getElementById('chessPanel');
    if(c && chess){
      chess.appendChild(c);
      c.style.margin = '10px auto 4px';
      c.style.padding = '0 12px 6px';
    }
  });
})();

/* زر «فوق» يختفي وانت بتعلّق (مش يزاحم خانة التعليق) */
(function(){
  function ready(fn){ if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fn); else fn(); }
  ready(function(){
    document.addEventListener('focusin', function(e){
      if(e.target && e.target.matches && e.target.matches('[data-cinput]')){
        var t = document.getElementById('toTop'); if(t) t.classList.add('hide');
      }
    }, true);
    document.addEventListener('focusout', function(e){
      if(e.target && e.target.matches && e.target.matches('[data-cinput]')){
        var t = document.getElementById('toTop'); if(t) t.classList.remove('hide');
      }
    }, true);
  });
})();

/* ===== دفعة ٣د: الكيبورد ما يغطيش حقل الشات (٢٢٥) ===== */
(function(){
  function ready(fn){ if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fn); else fn(); }
  ready(function(){
    var chat = document.getElementById('chatInput');
    if(chat){
      chat.addEventListener('focus', function(){
        setTimeout(function(){
          try{ chat.scrollIntoView({ block:'center', behavior:'smooth' }); }catch(e){ chat.scrollIntoView(); }
        }, 300);
      });
    }
  });
})();

/* ===== دفعة ٣هـ: زر إرسال الشات يبان لما تكتب بس (١١٦) ===== */
(function(){
  function ready(fn){ if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fn); else fn(); }
  ready(function(){
    var inp = document.getElementById('chatInput');
    var box = inp ? inp.closest('.chat-in') : null;
    if(!inp || !box) return;
    function paint(){ box.classList.toggle('send-idle', !inp.value.trim()); }
    inp.addEventListener('input', paint);
    paint();
  });
})();

/* ===== دفعة ٣هـ/٢: بحث في الشات + نسخ بضغطة مطوّلة + فاصل «من سنة» ===== */
(function(){
  function ready(fn){ if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fn); else fn(); }
  ready(function(){
    var body = document.getElementById('chatBody');
    var head = document.querySelector('.chat-head');
    if(!body || !head) return;

    var btn = document.createElement('button');
    btn.id = 'chatSearchBtn'; btn.type = 'button'; btn.setAttribute('aria-label','بحث في الشات'); btn.textContent = '🔍';
    head.appendChild(btn);

    var bar = document.createElement('div');
    bar.id = 'chatSearchBar';
    bar.innerHTML = '<input id="chatSearchInput" placeholder="دوّر في الرسايل…" autocomplete="off"><span id="chatSearchCount"></span>';
    head.parentNode.insertBefore(bar, body);

    var input = bar.querySelector('#chatSearchInput');
    var count = bar.querySelector('#chatSearchCount');

    function applyFilter(){
      var q = (input.value || '').trim();
      var shown = 0;
      Array.prototype.forEach.call(body.querySelectorAll('.msg'), function(el){
        if(!q){ el.classList.remove('hide'); shown++; return; }
        var hit = (el.textContent || '').indexOf(q) >= 0;
        el.classList.toggle('hide', !hit);
        if(hit) shown++;
      });
      count.textContent = q ? (shown ? shown + ' نتيجة' : 'مفيش') : '';
      Array.prototype.forEach.call(body.querySelectorAll('.daysep,.yearsep'), function(s){ s.classList.toggle('hide', !!q); });
    }
    btn.addEventListener('click', function(){
      bar.classList.toggle('on');
      if(bar.classList.contains('on')) input.focus(); else { input.value = ''; applyFilter(); }
    });
    input.addEventListener('input', applyFilter);

    function toastMsg(t){
      var lt = document.getElementById('lookToast');
      if(lt){ lt.textContent = t; lt.hidden = false; clearTimeout(lt._t); lt._t = setTimeout(function(){ lt.hidden = true; }, 1600); }
    }
    function copyText(t){
      try{ if(navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(t); }catch(e){}
      try{
        var ta = document.createElement('textarea');
        ta.value = t; ta.style.position = 'fixed'; ta.style.opacity = '0';
        document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove();
      }catch(e){}
      return Promise.resolve();
    }
    var timer = null, target = null;
    function start(el){
      target = el;
      timer = setTimeout(function(){
        if(!target) return;
        var clone = target.cloneNode(true);
        var m = clone.querySelector('.meta'); if(m) m.remove();
        var q = clone.querySelector('.quote'); if(q) q.remove();
        copyText((clone.textContent || '').trim());
        target.classList.add('copied');
        var el = target;
        setTimeout(function(){ el.classList.remove('copied'); }, 700);
        toastMsg('اتنسخت الرسالة');
        try{ if(navigator.vibrate) navigator.vibrate(15); }catch(e){}
      }, 550);
    }
    function stop(){ clearTimeout(timer); }
    body.addEventListener('touchstart', function(e){
      var el = e.target && e.target.closest ? e.target.closest('.msg') : null;
      if(el) start(el); else stop();
    }, { passive:true });
    body.addEventListener('touchend', stop);
    body.addEventListener('touchmove', stop);
    body.addEventListener('mousedown', function(e){
      var el = e.target && e.target.closest ? e.target.closest('.msg') : null;
      if(el) start(el); else stop();
    });
    body.addEventListener('mouseup', stop);
    body.addEventListener('mouseleave', stop);

    function yearPass(){
      Array.prototype.forEach.call(body.querySelectorAll('.yearsep'), function(s){ s.remove(); });
      var prevYear = null;
      Array.prototype.forEach.call(body.querySelectorAll('.msg[data-msg]'), function(el){
        var id = el.getAttribute('data-msg');
        var m = (typeof msgById === 'function') ? msgById(id) : null;
        if(!m || !m.created_at) return;
        var y = new Date(m.created_at).getFullYear();
        if(prevYear !== null && y !== prevYear){
          var d = document.createElement('div');
          d.className = 'yearsep';
          d.textContent = 'من سنة ' + y;
          el.parentNode.insertBefore(d, el);
        }
        prevYear = y;
      });
    }
    var q2 = false;
    new MutationObserver(function(){
      if(q2) return; q2 = true;
      requestAnimationFrame(function(){ q2 = false; yearPass(); });
    }).observe(body, { childList:true });
    setTimeout(yearPass, 1500);
  });
})();

/* ===== دفعة ٣و: مين لاف + تنسيق بسيط (٤٤ · ٥١) ===== */
(function(){
  function ready(fn){ if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fn); else fn(); }
  ready(function(){
    var feed = document.getElementById('feed');
    if(!feed) return;

    /* ٥١: **عريض** و«- » كنقط، جوه نص البوست من غير ما نكسر الإيموجي */
    function fmtTextNode(node){
      var t = node.nodeValue;
      if(!t) return;
      if(t.indexOf('**') < 0 && t.indexOf('- ') < 0) return;
      var out = t.replace(/(^|\n)- /g, '$1• ');
      var parts = out.split(/(\*\*[^*\n]+\*\*)/g);
      if(parts.length < 2){ node.nodeValue = out; return; }
      var frag = document.createDocumentFragment();
      parts.forEach(function(p){
        if(/^\*\*[^*\n]+\*\*$/.test(p)){
          var b = document.createElement('b');
          b.textContent = p.slice(2, -2);
          frag.appendChild(b);
        } else if(p){
          frag.appendChild(document.createTextNode(p));
        }
      });
      node.parentNode.replaceChild(frag, node);
    }
    function fmtBodies(){
      Array.prototype.forEach.call(feed.querySelectorAll('.body'), function(b){
        if(b.dataset.fmt === '1') return;
        b.dataset.fmt = '1';
        var walker = document.createTreeWalker(b, NodeFilter.SHOW_TEXT, null);
        var nodes = [];
        while(walker.nextNode()) nodes.push(walker.currentNode);
        nodes.forEach(fmtTextNode);
      });
    }

    /* ٤٤: عدّاد اللاڤ يفتح ليستة مين لاف */
    var sheet = document.createElement('div');
    sheet.id = 'loveSheet';
    sheet.innerHTML = '<div class="ls-in"><h4>مين لاف</h4><div id="lsBody"></div></div>';
    document.body.appendChild(sheet);
    sheet.addEventListener('click', function(e){ if(e.target === sheet) sheet.classList.remove('on'); });

    function openLoves(pid){
      var ls = (typeof lovesFor === 'function') ? lovesFor(pid) : [];
      var box = sheet.querySelector('#lsBody');
      if(!ls.length){ box.innerHTML = '<div class="ls-row" style="color:var(--muted)">لسه محدش لاف</div>'; }
      else{
        box.innerHTML = ls.map(function(l){
          return '<div class="ls-row">' + avatarHtml(l.user_id, avClass(l.user_id) + ' small') +
                 '<span>' + esc(nameOf(l.user_id)) + '</span></div>';
        }).join('');
      }
      sheet.classList.add('on');
    }

    feed.addEventListener('click', function(e){
      var el = e.target && e.target.closest ? e.target.closest('[data-lovecount]') : null;
      if(!el) return;
      e.preventDefault();
      openLoves(el.getAttribute('data-lovecount'));
    }, true);

    function decorate(){
      fmtBodies();
      Array.prototype.forEach.call(feed.querySelectorAll('.card[data-post]'), function(card){
        var pid = card.getAttribute('data-post');
        var span = card.querySelector('.counts span');
        if(!span) return;
        var txt = (span.textContent || '');
        if(txt.indexOf('لاڤ') >= 0 && !span.hasAttribute('data-lovecount')){
          span.setAttribute('data-lovecount', pid);
          span.classList.add('lovelist');
          span.setAttribute('role','button');
        }
      });
    }
    var queued = false;
    new MutationObserver(function(){
      if(queued) return; queued = true;
      requestAnimationFrame(function(){ queued = false; decorate(); });
    }).observe(feed, { childList:true, subtree:true });
    setTimeout(decorate, 1200);
  });
})();

/* ===== إصلاح ٣٥: رجوع التاب يرجّع مكان السكرول (كان بيرجع لفوق) ===== */
(function(){
  function ready(fn){ if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fn); else fn(); }
  ready(function(){
    if(typeof window.afterTabChange !== 'function' || typeof TAB_SCROLL === 'undefined') return;
    var pendingY = null;
    /* مصدر واحد للحقيقة: نوقف آلية الصفحة القديمة (mem_scroll) اللي كانت بتزحلق لرقم قديم */
    try{ localStorage.setItem('mem_scroll', '0'); }catch(e){}
    var nav = document.getElementById('bnav');
    if(nav){
      nav.addEventListener('click', function(){
        pendingY = window.scrollY || 0;
        if(typeof CUR_TAB === 'string' && CUR_TAB) TAB_SCROLL[CUR_TAB] = pendingY;
        try{ localStorage.setItem('mem_scroll', '0'); }catch(e){}
      }, true);
    }
    var orig = window.afterTabChange;
    window.afterTabChange = function(id){
      var name = (typeof TAB_NAME !== 'undefined' && TAB_NAME[id]) ? TAB_NAME[id] : 'feed';
      /* نسجّل مكان التاب الحالي قبل ما الشاشة تتغيّر */
      var cur = (typeof CUR_TAB === 'string' && CUR_TAB) ? CUR_TAB : null;
      if(cur && cur !== name) TAB_SCROLL[cur] = window.scrollY || 0;
      var target = TAB_SCROLL[name] || 0;
      orig.apply(this, arguments);
      /* الكود الأصلي بيكتب صفر بعد ما الشاشة تتخبى — نرجّع القيمة اللي قسناها قبل التغيير */
      if(cur && cur !== name && pendingY !== null) TAB_SCROLL[cur] = pendingY;
      if(!target) return;
      [0, 120, 320, 650].forEach(function(d){
        setTimeout(function(){
          if(Math.abs((window.scrollY || 0) - target) > 60) window.scrollTo(0, target);
        }, d);
      });
    };
  });
})();

/* ===== بند ٤٩: كارت «ذكرى عشوائية» تحت سؤال النهاردة ===== */
(function(){
  function ready(fn){ if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fn); else fn(); }
  ready(function(){
    var feed = document.getElementById('feed');
    if(!feed || document.getElementById('rndCard')) return;
    var card = document.createElement('div');
    card.id = 'rndCard';
    card.innerHTML = '<b>ذكرى عشوائية</b><span>افتح حاجة من زمان</span><button type="button" id="rndBtn">افتح ذكرى</button>';
    feed.parentNode.insertBefore(card, feed);
    var b = card.querySelector('#rndBtn');
    b.addEventListener('click', function(){
      var btn = document.getElementById('memBtn');
      if(btn){ btn.click(); return; }
      var cards = document.querySelectorAll('#feed .card');
      if(!cards.length) return;
      var pick = cards[Math.floor(Math.random() * cards.length)];
      pick.scrollIntoView({ behavior:'smooth', block:'center' });
      pick.classList.remove('flash'); void pick.offsetWidth; pick.classList.add('flash');
    });
  });
})();

/* ===== دفعة ٣س: منع الحركة المزدوجة + ترتيب يد الدومنة (١٣٢ · ١٤٧) ===== */
(function(){
  function ready(fn){ if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fn); else fn(); }
  ready(function(){
    /* ١٣٢: ضغطتين سريعتين على نفس الخانة = حركة واحدة */
    var panels = ['chessPanel','xoPanel','dmPanel','domPanel','bgPanel','otPanel','c4Panel'];
    var lastEl = null, lastT = 0;
    panels.forEach(function(id){
      var p = document.getElementById(id);
      if(!p) return;
      p.addEventListener('click', function(e){
        var t = e.target;
        if(!t) return;
        var now = Date.now();
        if(t === lastEl && now - lastT < 350){
          e.stopPropagation();
          e.preventDefault();
          lastT = now;
          return;
        }
        lastEl = t; lastT = now;
      }, true);
    });

    /* ١٤٧: ترتيب يد الدومنة */
    var head = document.querySelector('.dom-head');
    if(head && !document.getElementById('domSort')){
      var b = document.createElement('button');
      b.id = 'domSort'; b.type = 'button'; b.textContent = 'ترتيب اليد';
      head.appendChild(b);
      b.addEventListener('click', function(){
        try{
          var key = domHandKey();
          var arr = domSet(DOM[key]);
          if(!arr.length) return;
          arr.sort(function(x, y){ return domPipsOf(y) - domPipsOf(x); });
          DOM[key] = arr.join(' ');
          renderDom();
        }catch(err){}
      });
    }
  });
})();

/* ===== بند ١٣١ (شطرنج): تعطيل اللوح لما مش دورك ===== */
(function(){
  function ready(fn){ if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fn); else fn(); }
  ready(function(){
    if(typeof window.renderChess !== 'function' || typeof window.chIsMyTurn !== 'function') return;
    var orig = window.renderChess;
    window.renderChess = function(){
      var out = orig.apply(this, arguments);
      var b = document.getElementById('chBoard');
      if(b){
        var my = true;
        try{ my = !!window.chIsMyTurn(); }catch(e){ my = true; }
        b.classList.toggle('locked', !my);
      }
      return out;
    };
  });
})();

/* ===== دفعة الشات: ١١٦ · ١٠٠ · ٩٢ · ٨٩ · ٩٥ · ١١٨ ===== */
(function(){
  var FS_KEY='m_chat_fs', MUTE_KEY='m_chat_muted', SEEN_KEY='m_chat_seen';
  var panel=document.getElementById('chatPanel');
  function applyFs(v){ if(panel) panel.style.setProperty('--chat-fs', v); }
  var box=document.getElementById('cfonts');
  var FS=[['صغير','14px'],['عادي','15px'],['كبير','17px']];
  function markFs(){ if(!box) return; var cur=localStorage.getItem(FS_KEY)||'15px';
    Array.prototype.forEach.call(box.children, function(b){ b.classList.toggle('on', b.dataset.fs===cur); }); }
  if(box){ FS.forEach(function(p){
      var b=document.createElement('button'); b.type='button'; b.textContent=p[0]; b.dataset.fs=p[1];
      b.addEventListener('click', function(){ localStorage.setItem(FS_KEY,p[1]); applyFs(p[1]); markFs(); });
      box.appendChild(b); }); }
  applyFs(localStorage.getItem(FS_KEY)||'15px'); markFs();

  var mb=document.getElementById('cmute');
  function paintMute(){ if(!mb) return; var on=localStorage.getItem(MUTE_KEY)==='1';
    mb.classList.toggle('on', on);
    mb.textContent = on ? 'الإشعارات مكتومة — اضغط للتشغيل' : 'كتم إشعارات الشات'; }
  if(mb){ mb.addEventListener('click', function(){ localStorage.setItem(MUTE_KEY, localStorage.getItem(MUTE_KEY)==='1'?'0':'1'); paintMute(); }); paintMute(); }

  function syncSends(){
    var ci=document.getElementById('chatInput'), cb=document.getElementById('chatBtn');
    if(ci&&cb) cb.classList.toggle('hide-send', !ci.value.trim());
    Array.prototype.forEach.call(document.querySelectorAll('.gchat-in input'), function(i){
      var b=i.parentElement.querySelector('.send'); if(b) b.classList.toggle('hide-send', !i.value.trim()); });
  }
  document.addEventListener('input', function(e){
    var t=e.target; if(!t) return;
    if(t.id==='chatInput'){ var b=document.getElementById('chatBtn'); if(b) b.classList.toggle('hide-send', !t.value.trim()); }
    else if(t.classList && t.classList.contains('gchat-in')===false && t.parentElement && t.parentElement.classList.contains('gchat-in')){
      var gb=t.parentElement.querySelector('.send'); if(gb) gb.classList.toggle('hide-send', !t.value.trim()); }
  }, true);

  var body=document.getElementById('chatBody');
  if(body && !document.getElementById('chatDown')){
    var down=document.createElement('button');
    down.id='chatDown'; down.className='chat-down'; down.type='button';
    down.setAttribute('aria-label','نزّل لآخر رسالة'); down.textContent='↓';
    document.body.appendChild(down);
    down.addEventListener('click', function(){ body.scrollTop=body.scrollHeight; });
    body.addEventListener('scroll', function(){
      var near = body.scrollHeight - body.clientHeight - body.scrollTop < 140;
      down.classList.toggle('on', !near);
    });
  }

  /* ٩٥ · رد بالسحب */
  var sw=null;
  document.addEventListener('pointerdown', function(e){
    var m=e.target && e.target.closest ? e.target.closest('.msg') : null;
    if(!m) return; sw={x:e.clientX, y:e.clientY, el:m};
  }, true);
  document.addEventListener('pointerup', function(e){
    if(!sw) return; var dx=e.clientX-sw.x, dy=e.clientY-sw.y, el=sw.el; sw=null;
    if(dx>60 && Math.abs(dy)<45){ var re=el.querySelector('.re'); if(re) re.click(); }
  }, true);

  /* ١١٨ · شارة العدد على تاب الشات */
  function seenAt(){ return +(localStorage.getItem(SEEN_KEY)||0); }
  function markSeen(){ localStorage.setItem(SEEN_KEY, String(Date.now())); paintBadge(); }
  function chatVisible(){
    var p=document.getElementById('chatPanel');
    return p && !p.hidden && p.offsetParent !== null;
  }
  paintBadge = function(){
    var btn=document.getElementById('bnChat'); if(!btn) return;
    if(typeof msgs==='undefined' || !msgs) return;
    if(chatVisible()){ localStorage.setItem(SEEN_KEY, String(Date.now())); }
    var seen=seenAt(), n=0;
    Array.prototype.forEach.call(document.querySelectorAll('#chatBody .msg.hers[data-at]'), function(e){
      var t=Date.parse(e.getAttribute('data-at') || '');
      if(t && t > seen) n++;
    });
    var el=btn.querySelector('.nbadge');
    if(!n){ if(el) el.remove(); return; }
    if(!el){ el=document.createElement('span'); el.className='nbadge'; btn.appendChild(el); }
    el.textContent = n>9 ? '٩+' : (typeof arNum==='function'? arNum(n) : String(n));
  };
  var bn=document.getElementById('bnChat');
  if(bn) bn.addEventListener('click', function(){ setTimeout(markSeen, 400); });
  syncSends();
  setTimeout(function(){ syncSends(); if(typeof paintBadge==='function') paintBadge(); }, 1500);
})();

/* ===== دفعة تانية: ١٦٢ · ١٠٨ · ٢٥٥ · ٢٤٩ · ٢٤٦ · ٢٥١ · ٢٥٣ · ٢٨٠ ===== */
(function(){
  var $=function(id){ return document.getElementById(id); };
  /* ١٦٢ أيقونات التابات */
  var ICONS={tabFeed:'M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z',tabChat:'M4 5h16v11H8l-4 4z',tabGames:'M7 8h10a4 4 0 0 1 4 4v1a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4v-1a4 4 0 0 1 4-4z'};
  Object.keys(ICONS).forEach(function(id){
    var t=$(id); if(!t || t.querySelector('svg')) return;
    var s=document.createElementNS('http://www.w3.org/2000/svg','svg');
    s.setAttribute('viewBox','0 0 24 24'); s.setAttribute('fill','none'); s.setAttribute('stroke','currentColor');
    s.setAttribute('stroke-width','1.8'); s.setAttribute('stroke-linecap','round'); s.setAttribute('stroke-linejoin','round');
    var p=document.createElementNS('http://www.w3.org/2000/svg','path'); p.setAttribute('d',ICONS[id]); s.appendChild(p);
    t.insertBefore(s,t.firstChild);
  });
  /* ١٠٨ مسودة الشات */
  var ci=$('chatInput');
  if(ci){
    var K='m_chat_draft';
    try{ var d=localStorage.getItem(K); if(d){ ci.value=d; ci.dispatchEvent(new Event('input',{bubbles:true})); } }catch(e){}
    ci.addEventListener('input', function(){ try{ localStorage.setItem(K, ci.value); }catch(e){} });
    var sb=$('chatBtn'); if(sb) sb.addEventListener('click', function(){ try{ localStorage.removeItem(K); }catch(e){} }, true);
  }
  /* ٢٤٦ مفيش نت */
  function bar(on){
    var b=$('offlineBar');
    if(!on){ if(b) b.remove(); return; }
    if(b) return;
    b=document.createElement('div'); b.id='offlineBar'; b.className='offline-bar';
    b.innerHTML='<span>مفيش نت — بنحاول تاني</span><button type="button" id="offlineRetry">حاول تاني</button>';
    document.body.appendChild(b);
    b.querySelector('#offlineRetry').addEventListener('click', function(){ if(navigator.onLine) bar(false); else location.reload(); });
  }
  window.addEventListener('offline', function(){ bar(true); });
  window.addEventListener('online', function(){ bar(false); });
  if(!navigator.onLine) bar(true);
  /* ٢٥٣ شاشة خطأ بدل شاشة بيضا */
  window.addEventListener('error', function(){
    if($('errCard')) return;
    var d=document.createElement('div'); d.id='errCard'; d.className='err-card';
    d.innerHTML='<div style="font-size:34px">🙈</div><div style="font-weight:600">حصلت مشكلة صغيرة</div>' +
      '<div style="color:var(--muted);font-size:13px">جرّب تحدّث الصفحة</div><button type="button">حدّث الصفحة</button>';
    d.querySelector('button').addEventListener('click', function(){ location.reload(); });
    document.body.appendChild(d);
  });
  /* ٢٥١ سبينر جوه الأزرار */
  window.btnLoading=function(btn,on){ if(!btn) return; btn.classList.toggle('btn-loading', !!on); btn.disabled=!!on; };
  /* ٢٥٥ مفيش نتايج في البحث */
  var fs=$('feedSearch');
  if(fs){
    var t=null;
    fs.addEventListener('input', function(){
      clearTimeout(t);
      t=setTimeout(function(){
        var q=(fs.value||'').trim();
        var old=$('searchEmpty'); if(old) old.remove();
        if(!q) return;
        var feed=$('feed'); if(!feed) return;
        var n=feed.querySelectorAll('.card').length;
        if(n===0){ var e=document.createElement('div'); e.id='searchEmpty'; e.className='search-empty';
          e.textContent='مفيش نتايج لـ«'+q+'» — جرّب كلمة تانية أو امسح البحث.';
          feed.parentNode.insertBefore(e, feed); }
      }, 260);
    });
  }
  /* ٢٨٠ نسخة جديدة */
  try{
    var src=(document.querySelector('script[src*="app.js?v="]')||{}).src||'';
    var mm=src.match(/app\.js\?v=([\w]+)/);
    if(mm && mm[1]){
      var VK='m_app_v', old=localStorage.getItem(VK);
      if(old && old!==mm[1]){
        var tt=document.createElement('div'); tt.className='upd-toast'; tt.textContent='فيه نسخة جديدة — اضغط للتحديث';
        tt.addEventListener('click', function(){ location.reload(); });
        document.body.appendChild(tt);
      }
      localStorage.setItem(VK, mm[1]);
    }
  }catch(e){}
})();

/* ===== دفعة تالتة: ٣٠ · ٦٨ · ٦٩ · ١٠١ عارض الصور · ١٤٣ إزاي نلعب · ١٥٠ لعبة عشوائية ===== */
(function(){
  var $=function(id){ return document.getElementById(id); };
  /* ---- عارض الصور ---- */
  var V=document.createElement('div');
  V.id='imgViewer';
  V.innerHTML='<button class="iv-close" type="button" aria-label="اقفل">✕</button>' +
    '<button class="iv-nav iv-prev" type="button" aria-label="اللي قبلها">‹</button>' +
    '<img class="iv-img" alt="">' +
    '<button class="iv-nav iv-next" type="button" aria-label="اللي بعدها">›</button>' +
    '<div class="iv-count"></div>';
  document.body.appendChild(V);
  var vImg=V.querySelector('.iv-img'), vCount=V.querySelector('.iv-count');
  var list=[], idx=0, zoomed=false;
  function paint(){
    if(!list.length) return;
    vImg.src=list[idx];
    vCount.textContent = list.length>1 ? ((idx+1) + ' / ' + list.length) : '';
    V.querySelector('.iv-prev').classList.toggle('on', list.length>1);
    V.querySelector('.iv-next').classList.toggle('on', list.length>1);
    zoomed=false; vImg.style.transform='scale(1)';
  }
  function open(urls, i){
    list=urls.filter(Boolean); idx=Math.max(0, Math.min(i||0, list.length-1));
    if(!list.length) return;
    paint(); V.classList.add('on');
  }
  function close(){ V.classList.remove('on'); vImg.removeAttribute('src'); list=[]; }
  V.querySelector('.iv-close').addEventListener('click', close);
  V.addEventListener('click', function(e){ if(e.target===V) close(); });
  V.querySelector('.iv-prev').addEventListener('click', function(){ idx=(idx-1+list.length)%list.length; paint(); });
  V.querySelector('.iv-next').addEventListener('click', function(){ idx=(idx+1)%list.length; paint(); });
  /* زوم بالضغط المزدوج + سحب بين الصور */
  vImg.addEventListener('dblclick', function(){ zoomed=!zoomed; vImg.style.transform='scale(' + (zoomed?2:1) + ')'; });
  var sx=null;
  vImg.addEventListener('pointerdown', function(e){ sx={x:e.clientX, y:e.clientY}; });
  vImg.addEventListener('pointerup', function(e){
    if(!sx) return; var dx=e.clientX-sx.x, dy=e.clientY-sx.y; sx=null;
    if(Math.abs(dx)>60 && Math.abs(dy)<50 && list.length>1){
      if(dx<0){ idx=(idx+1)%list.length; } else { idx=(idx-1+list.length)%list.length; }
      paint();
    }
  });
  document.addEventListener('keydown', function(e){ if(!V.classList.contains('on')) return;
    if(e.key==='Escape') close();
    if(e.key==='ArrowRight' && list.length>1){ idx=(idx+1)%list.length; paint(); }
    if(e.key==='ArrowLeft' && list.length>1){ idx=(idx-1+list.length)%list.length; paint(); } });
  /* فتح العارض من صور البوستات */
  document.addEventListener('click', function(e){
    var im=e.target;
    if(!im || im.tagName!=='IMG') return;
    var wrap=im.closest('.imgwrap');
    if(wrap){
      var box=wrap.closest('.imgs');
      var urls=box ? Array.prototype.map.call(box.querySelectorAll('img'), function(x){ return x.currentSrc||x.src; }) : [im.currentSrc||im.src];
      var at=Array.prototype.indexOf.call(box? box.querySelectorAll('img'):[im], im);
      open(urls, at); e.preventDefault(); return;
    }
    var msg=im.closest('.msg');
    if(msg){ open([im.currentSrc||im.src], 0); e.preventDefault(); }
  });
  window.openImageViewer=open;
  /* ---- ١٤٣ إزاي نلعب ---- */
  var RULES={
    chess:'كل لاعب بيحرّك قطعة واحدة في دوره. الهدف إنك تحاصر الملك. الوزير أقوى قطعة، والفيل بيتحرك قطريًا بس.',
    xo:'٣×٣ — اللي يعمل ٣ علامات في صف واحد يفوز. اضغط المربع الفاضي عشان تحط علامتك.',
    c4:'٧ أعمدة — اختار عمود ونزّل قرصك، والقرص بينزل لآخر خانة فاضية. اللي يعمل ٤ في صف يفوز.',
    dm:'الداما: القطعة بتمشي خطوة قدامية على المربعات الغامقة، والأكل بالقفز فوق قطعة الخصم. اللي ياكل كل قطع التاني يفوز.',
    dom:'الدومنة: كل واحد عنده بلاطات، وبتلعب بلاطة طرفها بيطابق رقم مكشوف على الطاولة. اللي يخلص بلاطاته الأول يكسب.',
    bg:'الطاولة (باكجامون): حرّك القطع حسب الزهر، والهدف تطلع كل قطعك بره اللوح قبل الخصم.',
    ot:'أوتيلو: حط قرصك بحيث تحاصر أقراص الخصم بينك وبين قرص من لونك، فيتقلبوا للونك. الأكتر أقراص في الآخر يكسب.'
  };
  var PANELS={chessPanel:'chess', xoPanel:'xo', c4Panel:'c4', dmPanel:'dm', domPanel:'dom', bgPanel:'bg', otPanel:'ot'};
  var sheet=document.createElement('div');
  sheet.className='rules-sheet'; sheet.id='rulesSheet';
  sheet.innerHTML='<div class="rules-card"><h3 id="rulesTitle">إزاي نلعب</h3><p id="rulesBody"></p><button type="button" id="rulesClose">تمام</button></div>';
  document.body.appendChild(sheet);
  sheet.addEventListener('click', function(e){ if(e.target===sheet) sheet.classList.remove('on'); });
  sheet.querySelector('#rulesClose').addEventListener('click', function(){ sheet.classList.remove('on'); });
  Object.keys(PANELS).forEach(function(pid){
    var p=$(pid); if(!p || p.querySelector('.rules-btn')) return;
    var k=PANELS[pid];
    var b=document.createElement('button');
    b.type='button'; b.className='rules-btn'; b.textContent='إزاي نلعب؟';
    b.addEventListener('click', function(){
      sheet.querySelector('#rulesTitle').textContent='إزاي نلعب';
      sheet.querySelector('#rulesBody').textContent=RULES[k] || 'قواعد اللعبة بسيطة: دوّرك، حرّك، وحاول تكسب.';
      sheet.classList.add('on');
    });
    p.appendChild(b);
  });
  /* ---- ١٥٠ لعبة عشوائية ---- */
  var games=$('gamesPanel');
  if(games && !games.querySelector('.random-game')){
    var rb=document.createElement('button');
    rb.type='button'; rb.className='random-game'; rb.textContent='🎲 لعبة عشوائية';
    rb.addEventListener('click', function(){
      var cards=Array.prototype.slice.call(document.querySelectorAll('.gcard'));
      if(!cards.length) return;
      cards[Math.floor(Math.random()*cards.length)].click();
    });
    games.appendChild(rb);
  }
})();

/* ===== دفعة رابعة: ٣٧ اقرا المزيد · ٥٢ وسوم · ٧٣ حجم الملف · ٥٣ تصدير الحيط ===== */
(function(){
  var $=function(id){ return document.getElementById(id); };
  /* ٥٢ وسوم + ٣٧ اقرا المزيد */
  function enhanceBodies(){
    Array.prototype.forEach.call(document.querySelectorAll('#feed .card .body'), function(b){
      if(b.dataset.enh) return; b.dataset.enh='1';
      /* وسوم */
      if(!b.querySelector('.htag') && /#[\u0600-\u06FFA-Za-z_0-9]{2,}/.test(b.textContent||'')){
        b.innerHTML = b.innerHTML.replace(/(#[\u0600-\u06FFA-Za-z_0-9]{2,})/g, '<span class="htag">$1</span>');
      }
      /* اقرا المزيد */
      if(b.scrollHeight > 320){
        /* ٣٧: كان فيه تنفيذين للقص — .clamp بيفضل قافل النص بعد ما الزرار التاني يشيل .clip، فالارتفاع ما بيتغيّرش */
        if(b.classList.contains('clip') || (b.parentNode && b.parentNode.querySelector('.more-btn'))) return;
        b.classList.add('clamp');
        var btn=document.createElement('button');
        btn.type='button'; btn.className='readmore'; btn.textContent='اقرا المزيد';
        btn.addEventListener('click', function(){ b.classList.remove('clamp'); btn.remove(); });
        b.parentNode.insertBefore(btn, b.nextSibling);
      }
    });
  }
  window.enhanceBodies=enhanceBodies;
  document.addEventListener('click', function(e){
    var t=e.target;
    if(t && t.classList && t.classList.contains('htag')){
      var fs=$('feedSearch');
      if(fs){ fs.value=t.textContent.trim(); fs.dispatchEvent(new Event('input',{bubbles:true}));
        var f=$('feed'); if(f && f.scrollIntoView) f.scrollIntoView({block:'start'}); }
      e.preventDefault();
    }
  });
  var mo=new MutationObserver(function(){ clearTimeout(mo._t); mo._t=setTimeout(enhanceBodies, 200); });
  function boot(){ var f=$('feed'); if(f) mo.observe(f, {childList:true, subtree:true}); enhanceBodies(); }
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded', boot); else boot();

  /* ٧٣ حجم الملف قبل الرفع */
  function human(n){ var mb=n/1048576; return mb>=1 ? (mb.toFixed(1)+' م.ب') : Math.max(1, Math.round(n/1024))+' ك.ب'; }
  document.addEventListener('change', function(e){
    var inp=e.target;
    if(!inp || (inp.id!=='cmpImages' && inp.id!=='cmpVideos')) return;
    var box=$('cmpSize');
    if(!box){ box=document.createElement('p'); box.id='cmpSize'; box.className='cmp-size';
      var host=inp.parentElement || document.body; host.appendChild(box); }
    var fs=inp.files||[], total=0;
    for(var i=0;i<fs.length;i++) total+=fs[i].size;
    box.textContent = fs.length ? (fs.length + ' ملف · ' + human(total)) : '';
  }, true);

  /* ٥٣ تصدير الحيط */
  function exportWall(){
    var lines=[];
    Array.prototype.forEach.call(document.querySelectorAll('#feed .card'), function(card){
      var who=(card.querySelector('.who')||{}).textContent||'';
      var tm=(card.querySelector('.tm')||{}).textContent||'';
      var body=(card.querySelector('.body')||{}).innerText||'';
      if(!body.trim() && !card.querySelector('img,video')) return;
      lines.push('— ' + who.trim() + ' · ' + tm.trim());
      if(body.trim()) lines.push(body.trim());
      if(card.querySelector('img,video')) lines.push('[صورة/فيديو]');
      lines.push('');
    });
    var text='ذكرياتنا — تصدير الحيط\n\n' + lines.join('\n');
    var blob=new Blob([text], {type:'text/plain;charset=utf-8'});
    var url=URL.createObjectURL(blob);
    var a=document.createElement('a'); a.href=url; a.download='ذكرياتنا-الحيط.txt';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function(){ URL.revokeObjectURL(url); }, 4000);
  }
  window.exportWall=exportWall;
  var sortBtn=$('feedSortBtn');
  if(sortBtn && sortBtn.parentElement && !document.querySelector('.export-wall')){
    var eb=document.createElement('button');
    eb.type='button'; eb.className='export-wall'; eb.textContent='⬇ تصدير';
    eb.addEventListener('click', exportWall);
    sortBtn.parentElement.insertBefore(eb, sortBtn.nextSibling);
  }
})();

/* ===== دفعة خامسة: ٢٨٢ · ١٠٩ · ٢٩٤ · ٢٩٥ · ٢٥٠ · ٢٨٣ ===== */
(function(){
  var $=function(id){ return document.getElementById(id); };
  /* ٢٨٢ كارت صباح الخير حسب الوقت */
  function greeting(){
    var h=new Date().getHours();
    if(h<5) return ['🌙','سهرانين؟ خد بالك من نفسك.'];
    if(h<12) return ['☀️','صباح الخير — يومك حلو.'];
    if(h<17) return ['🌤️','نهارك سعيد.'];
    if(h<21) return ['🌇','مساء الخير.'];
    return ['🌙','تصبحوا على خير.'];
  }
  function paintGreeting(){
    var feed=$('feed'); if(!feed) return;
    var g=greeting();
    var el=$('greetCard');
    if(!el){ el=document.createElement('div'); el.id='greetCard'; el.className='greet-card';
      feed.parentNode.insertBefore(el, feed); }
    el.innerHTML='<span class="gi">'+g[0]+'</span><span>'+g[1]+'</span>';
  }
  /* ٢٩٥ اقرا ليّ */
  function addReadAloud(){
    if(!('speechSynthesis' in window)) return;
    Array.prototype.forEach.call(document.querySelectorAll('#feed .card .body'), function(b){
      if(b.dataset.tts) return; b.dataset.tts='1';
      var btn=document.createElement('button');
      btn.type='button'; btn.className='read-aloud'; btn.textContent='🔊 اقرا ليّ';
      btn.addEventListener('click', function(){
        try{ speechSynthesis.cancel();
          var u=new SpeechSynthesisUtterance(b.textContent||'');
          u.lang='ar-EG'; speechSynthesis.speak(u);
        }catch(e){}
      });
      b.parentNode.insertBefore(btn, b.nextSibling);
    });
  }
  /* ٢٥٠ مفيش تعليقات */
  function paintEmptyComments(){
    Array.prototype.forEach.call(document.querySelectorAll('#feed .cmts'), function(c){
      if(c.dataset.ec) return; c.dataset.ec='1';
      if(!(c.textContent||'').trim()){
        var d=document.createElement('div'); d.className='no-cmts'; d.textContent='كون أول واحد يعلّق.';
        c.appendChild(d);
      }
    });
  }
  window.enhanceFeedExtras=function(){ paintGreeting(); addReadAloud(); paintEmptyComments(); };
  var mo=new MutationObserver(function(){ clearTimeout(mo._t); mo._t=setTimeout(function(){ addReadAloud(); paintEmptyComments(); }, 250); });
  function boot(){ var f=$('feed'); if(f) mo.observe(f,{childList:true,subtree:true}); paintGreeting(); addReadAloud(); paintEmptyComments(); }
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded', boot); else boot();

  /* ١٠٩ · ٢٩٤ ردود سريطة في الشات */
  var ci=$('chatInput');
  if(ci && !$('qReplies')){
    var bar=document.createElement('div'); bar.id='qReplies'; bar.className='qreplies';
    ['وحشتني ❤️','صباح الخير ☀️','بحبك 🥰','إنت فين؟'].forEach(function(t){
      var b=document.createElement('button'); b.type='button'; b.textContent=t;
      b.addEventListener('click', function(){ ci.value=t; ci.dispatchEvent(new Event('input',{bubbles:true})); ci.focus(); });
      bar.appendChild(b);
    });
    ci.parentNode.insertBefore(bar, ci);
  }
  /* ٢٨٣ آخر مرة اتكلمتوا */
  function paintLastTalk(){
    var head=document.querySelector('.chat-head .when');
    var body=$('chatBody'); if(!head || !body) return;
    var msgs=body.querySelectorAll('.msg[data-at]');
    if(!msgs.length) return;
    var last=msgs[msgs.length-1].getAttribute('data-at');
    var t=Date.parse(last||'');
    if(!t) return;
    var mins=Math.round((Date.now()-t)/60000);
    var txt = mins<60 ? ('آخر مرة اتكلمتوا من ' + Math.max(1,mins) + ' دقيقة')
      : mins<1440 ? ('آخر مرة اتكلمتوا من ' + Math.round(mins/60) + ' ساعة')
      : ('آخر مرة اتكلمتوا من ' + Math.round(mins/1440) + ' يوم');
    var el=$('lastTalk');
    if(!el){ el=document.createElement('div'); el.id='lastTalk'; el.className='last-talk'; head.parentNode.insertBefore(el, head.nextSibling); }
    el.textContent=txt;
  }
  window.paintLastTalk=paintLastTalk;
  document.getElementById('bnChat') && document.getElementById('bnChat').addEventListener('click', function(){ setTimeout(paintLastTalk, 900); });
  setTimeout(paintLastTalk, 2500);
})();

/* ===== دفعة سادسة: ٢٨٦ · ٢٦٤ · ٢٩٦ · ٢٨٩ · ٣٠٠ ===== */
(function(){
  var $=function(id){ return document.getElementById(id); };
  /* ٢٨٦ عدّاد الأيام */
  function paintDays(){
    var strip=$('statsStrip'); if(!strip) return;
    var m=(strip.textContent||'').match(/([٠-٩0-9]+)/);
    var el=$('daysCard');
    if(!el){ el=document.createElement('div'); el.id='daysCard'; el.className='days-card';
      strip.parentNode.insertBefore(el, strip.nextSibling); }
    var n = m ? m[1] : '—';
    el.innerHTML='<div><b>'+n+'</b> <span>يوم مع بعض</span></div><span>من غير خناق ❤</span>';
  }
  /* ٢٨٩ توقيع لون كل واحد */
  function paintSignatures(){
    Array.prototype.forEach.call(document.querySelectorAll('#feed .card .body'), function(b){
      if(b.dataset.sig) return; b.dataset.sig='1';
      var card=b.closest('.card'); if(!card) return;
      var who=(card.querySelector('.who')||{}).textContent||'';
      if(/منة/.test(who)) b.classList.add('sig-hers');
      else if(/عبدالله/.test(who)) b.classList.add('sig-mine');
    });
  }
  /* ٢٩٦ صورة عشوائية من الأرشيف كخلفية للهيدر */
  function paintHeaderBg(){
    var hdr=document.querySelector('header.top') || document.querySelector('.top');
    if(!hdr || hdr.dataset.bg) return;
    var imgs=Array.prototype.filter.call(document.querySelectorAll('#feed img'), function(i){ return i.naturalWidth>200; });
    if(!imgs.length) return;
    var pick=imgs[Math.floor(Math.random()*imgs.length)];
    hdr.dataset.bg='1';
    hdr.style.backgroundImage='linear-gradient(rgba(244,241,238,.88), rgba(244,241,238,.94)), url("'+(pick.currentSrc||pick.src)+'")';
    hdr.style.backgroundSize='cover';
    hdr.style.backgroundPosition='center';
  }
  window.paintFeed6=function(){ paintDays(); paintSignatures(); paintHeaderBg(); };
  var mo=new MutationObserver(function(){ clearTimeout(mo._t); mo._t=setTimeout(function(){ paintDays(); paintSignatures(); }, 300); });
  function boot(){ var f=$('feed'); if(f) mo.observe(f,{childList:true,subtree:true}); setTimeout(paintDays, 1200); setTimeout(paintSignatures, 1600); setTimeout(paintHeaderBg, 2400); }
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded', boot); else boot();

  /* ٢٦٤ إضافة للشاشة الرئيسية */
  var prof=document.querySelector('.prof .prof-close');
  if(prof && !document.getElementById('addHome')){
    var b=document.createElement('button');
    b.id='addHome'; b.type='button'; b.className='prof-link'; b.textContent='إضافة للشاشة الرئيسية';
    b.addEventListener('click', function(){
      var old=document.getElementById('addHomeCard'); if(old){ old.remove(); return; }
      var d=document.createElement('div'); d.id='addHomeCard'; d.className='addhome-card';
      d.textContent='من سفاري: زرار المشاركة ← «إضافة إلى الشاشة الرئيسية». من كروم: ⋮ ← «إضافة إلى الشاشة الرئيسية».';
      b.parentNode.insertBefore(d, b.nextSibling);
    });
    prof.parentNode.insertBefore(b, prof);
  }
  /* ٣٠٠ خد بريك */
  var sortBtn=$('feedSortBtn');
  if(sortBtn && sortBtn.parentElement && !document.querySelector('.break-btn')){
    var bb=document.createElement('button');
    bb.type='button'; bb.className='break-btn'; bb.textContent='☕ خد بريك';
    bb.addEventListener('click', function(){
      var cards=Array.prototype.slice.call(document.querySelectorAll('#feed .card'));
      var withMedia=cards.filter(function(c){ return c.querySelector('img,video'); });
      var pool=withMedia.length?withMedia:cards;
      if(!pool.length) return;
      var pick=pool[Math.floor(Math.random()*pool.length)];
      pick.scrollIntoView({behavior:'smooth', block:'center'});
      pick.classList.add('break-flash');
      setTimeout(function(){ pick.classList.remove('break-flash'); }, 1400);
    });
    sortBtn.parentElement.insertBefore(bb, sortBtn.nextSibling);
  }
})();

/* ===== دفعة سابعة: ٢٨٥ · ٢٨٨ · ٢٧٨ · ٢٦٨ ===== */
(function(){
  var $=function(id){ return document.getElementById(id); };
  /* ٢٨٥ قلب بينبض */
  function paintHearts(){
    Array.prototype.forEach.call(document.querySelectorAll('#chatBody .msg'), function(m){
      if(m.dataset.hb) return; m.dataset.hb='1';
      /* ٢٨٥: كان بيقرا نص الصف كله (الساعة + «رد») فمطابقة «رسالة قلب بس» مكانتش بتتحقق أبدًا */
      var rec=null; try{ rec=msgById(m.getAttribute('data-msg')); }catch(e){}
      var txt=((rec && rec.body) ? String(rec.body) : '').replace(/\s+/g,'');
      if(/^❤️?$|^♥️?$|^🩷$/.test(txt)){
        /* ٢٨٥: الإيموجي في الشات بيتحوّل لصورة <img> — فمكانش فيه نص يتلوّن؛ بنستبدل الصورة بقلب كبير بينبض */
        var im=m.querySelector('img.e');
        if(im){
          var sp=document.createElement('span'); sp.className='heart-big'; sp.textContent=String(rec.body).trim();
          im.parentNode.replaceChild(sp, im);
          return;
        }
        var walker=document.createTreeWalker(m, NodeFilter.SHOW_TEXT, null);
        var n; while((n=walker.nextNode())){
          if(n.parentNode && n.parentNode.closest && n.parentNode.closest('.meta,.rx,.tm')) continue;
          if(/❤|♥|🩷/.test(n.nodeValue)){
            var span=document.createElement('span'); span.className='heart-big'; span.textContent=n.nodeValue.trim();
            n.parentNode.replaceChild(span, n); break;
          }
        }
      }
    });
  }
  window.paintHearts=paintHearts;
  document.getElementById('bnChat') && document.getElementById('bnChat').addEventListener('click', function(){ setTimeout(paintHearts, 1200); });

  /* ٢٨٨ كارت مشاركة */
  function shareCard(card){
    var who=(card.querySelector('.who')||{}).textContent||'';
    var body=(card.querySelector('.body')||{}).innerText||'';
    var cv=document.createElement('canvas'); cv.width=800; cv.height=800;
    var g=cv.getContext('2d');
    g.fillStyle='#f7f3f1'; g.fillRect(0,0,800,800);
    g.fillStyle='#b0304d'; g.font='bold 34px system-ui, sans-serif'; g.textAlign='center';
    g.fillText('ذكرياتنا ❤', 400, 90);
    g.fillStyle='#221d1f'; g.font='26px system-ui, sans-serif'; g.textAlign='right';
    g.fillText((who||'').trim(), 740, 160);
    g.font='24px system-ui, sans-serif';
    var words=(body||'').split(/\s+/), line='', y=230;
    words.forEach(function(w){
      var test=line? line+' '+w : w;
      if(g.measureText(test).width>620){ g.fillText(line, 740, y); y+=44; line=w; } else { line=test; }
    });
    if(line) g.fillText(line, 740, y);
    cv.toBlob(function(blob){
      if(!blob) return;
      var url=URL.createObjectURL(blob);
      var a=document.createElement('a'); a.href=url; a.download='ذكرى.png';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function(){ URL.revokeObjectURL(url); }, 4000);
    }, 'image/png');
  }
  window.shareCard=shareCard;
  function addShareButtons(){
    Array.prototype.forEach.call(document.querySelectorAll('#feed .card .body'), function(b){
      if(b.dataset.share) return; b.dataset.share='1';
      var card=b.closest('.card'); if(!card) return;
      var btn=document.createElement('button');
      btn.type='button'; btn.className='share-card-btn'; btn.textContent='🖼 كارت';
      btn.addEventListener('click', function(){ shareCard(card); });
      b.parentNode.insertBefore(btn, b.nextSibling);
    });
  }
  var mo=new MutationObserver(function(){ clearTimeout(mo._t); mo._t=setTimeout(addShareButtons, 300); });
  function boot(){ var f=$('feed'); if(f) mo.observe(f,{childList:true,subtree:true}); addShareButtons(); }

  /* ٢٦٨ جولة تعريفية أول مرة */
  var TOUR_KEY='m_tour_done';
  var STEPS=[
    ['🏠','الحيط','هنا البوستات والذكريات. زرار + تحته بيفتح صفحة النشر.'],
    ['💬','الشات','كلامكم مع بعض — مسودات بتتحفظ، وبحث في الرسايل.'],
    ['🎮','الألعاب','٧ ألعاب بينكوا. جرب «لعبة عشوائية» لو مش عارف تبدأ بإيه.']
  ];
  function showTour(i){
    var old=$('tourBox'); if(old) old.remove();
    var t=STEPS[i]||STEPS[0];
    var d=document.createElement('div'); d.id='tourBox'; d.className='tour';
    d.innerHTML='<div class="tour-card"><div style="font-size:34px">'+t[0]+'</div><h3>'+t[1]+'</h3><p>'+t[2]+'</p>' +
      '<div class="trow"><button class="tskip" type="button">تخطّي</button>' +
      '<button class="tnext" type="button">'+(i<STEPS.length-1?'اللي بعده':'يلا نبدأ')+'</button></div></div>';
    document.body.appendChild(d);
    d.querySelector('.tskip').addEventListener('click', function(){ localStorage.setItem(TOUR_KEY,'1'); d.remove(); });
    d.querySelector('.tnext').addEventListener('click', function(){
      if(i<STEPS.length-1){ showTour(i+1); }
      else { localStorage.setItem(TOUR_KEY,'1'); d.remove(); }
    });
  }
  window.showTour=showTour;
  function maybeTour(){ try{ if(!localStorage.getItem(TOUR_KEY)) setTimeout(function(){ showTour(0); }, 1500); }catch(e){} }

  /* ٢٧٨ ابدأ من هنا */
  function maybeStartHere(){
    try{ if(localStorage.getItem('m_started')) return; }catch(e){}
    if($('startHere')) return;
    var b=document.createElement('button');
    b.id='startHere'; b.type='button'; b.className='start-here'; b.innerHTML='<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3.2l1.9 4.6 4.6 1.9-4.6 1.9L12 16.2l-1.9-4.6L5.5 9.7l4.6-1.9z"/></svg><span>ابدأ من هنا</span>';
    b.addEventListener('click', function(){
      try{ localStorage.setItem('m_started','1'); }catch(e){}
      b.remove();
      var fab=document.querySelector('.fab'); if(fab) fab.click();
    });
    var host=$('feedPanel'), anchor=$('feed');
    if(host && anchor) host.insertBefore(b, anchor); else document.body.appendChild(b);
  }
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded', boot); else boot();
  setTimeout(function(){ maybeTour(); maybeStartHere(); }, 1200);
})();

/* ===== دفعة تامنة: ٩٤ ردود إيموجي · ٩٩ تثبيت رسالة =====
   تحفّظ أمني: جدول msg_reactions عنده RLS بسياسة mr_all (authenticated, using true).
   مقبول لأن الموقع لشخصين بس. لو اتفتح التسجيل لأي حد تاني، السياسة دي بتبقى تسريب
   و لازم تتضيّق لـ(select/insert/delete where user_id = auth.uid()). */
(function(){
  var $=function(id){ return document.getElementById(id); };
  var EMOJIS=['❤️','😂','🥹','😮','👏'];   /* ٤٣: خمس أنواع تفاعل */
  var RX=[], PINNED=null;
  function sbClient(){ try{ return (typeof sb!=='undefined') ? sb : null; }catch(e){ return null; } }
  async function loadReactions(){
    var c=sbClient(); if(!c) return;
    try{
      var r=await c.from('msg_reactions').select('message_id,user_id,emoji').limit(1000);
      if(!r.error) RX = r.data || [];
    }catch(e){}
  }
  async function loadPinned(){
    var c=sbClient(); if(!c) return;
    try{
      var r=await c.from('messages').select('id,body,sender,pinned_at').not('pinned_at','is',null).order('pinned_at',{ascending:false}).limit(1);
      if(!r.error) PINNED = (r.data && r.data[0]) || null;
    }catch(e){}
  }
  function rxFor(id){ return RX.filter(function(x){ return x.message_id===id; }); }
  function paintReactions(){
    Array.prototype.forEach.call(document.querySelectorAll('#chatBody .msg'), function(m){
      var id=m.getAttribute('data-msg'); if(!id) return;
      var row=m.querySelector('.rx-row');
      if(!row){ row=document.createElement('div'); row.className='rx-row'; m.appendChild(row); }
      var mine=rxFor(id);
      row.innerHTML='';
      EMOJIS.forEach(function(em){
        var hits=mine.filter(function(x){ return x.emoji===em; });
        var b=document.createElement('button');
        b.type='button'; b.className='rx' + (hits.some(function(h){ return h.user_id===me; }) ? ' on' : '');
        b.textContent = em + (hits.length ? ' ' + arNum(hits.length) : '');
        b.addEventListener('click', function(){ toggle(id, em); });
        row.appendChild(b);
      });
    });
  }
  async function toggle(id, em){
    var c=sbClient(); if(!c) return;
    var existing=RX.filter(function(x){ return x.message_id===id && x.emoji===em && x.user_id===me; })[0];
    try{
      if(existing){
        RX=RX.filter(function(x){ return x!==existing; });
        paintReactions();
        await c.from('msg_reactions').delete().match({message_id:id, user_id:me});
      } else {
        RX.push({message_id:id, user_id:me, emoji:em});
        paintReactions();
        await c.from('msg_reactions').upsert({message_id:id, user_id:me, emoji:em});
      }
    }catch(e){}
  }
  function paintPin(){
    var body=$('chatBody'); if(!body) return;
    var bar=$('pinBar');
    if(!PINNED){ if(bar) bar.remove(); return; }
    if(!bar){ bar=document.createElement('div'); bar.id='pinBar'; bar.className='pin-bar';
      body.parentNode.insertBefore(bar, body); }
    bar.innerHTML='<span>📌</span><b></b><button type="button" class="pin-btn" id="pinClear">شيل التثبيت</button>';
    bar.querySelector('b').textContent=(PINNED.body||'').slice(0,60);
    bar.querySelector('#pinClear').addEventListener('click', async function(){
      var c=sbClient(); if(!c) return;
      try{ await c.from('messages').update({pinned_at:null}).eq('id', PINNED.id); PINNED=null; paintPin(); }catch(e){}
    });
  }
  async function pinMessage(id){
    var c=sbClient(); if(!c) return;
    try{ await c.from('messages').update({pinned_at:new Date().toISOString()}).eq('id', id); await loadPinned(); paintPin(); }catch(e){}
  }
  function addPinButtons(){
    Array.prototype.forEach.call(document.querySelectorAll('#chatBody .msg'), function(m){
      if(m.querySelector('.pin-btn')) return;
      var meta=m.querySelector('.meta'); if(!meta) return;
      var b=document.createElement('button');
      b.type='button'; b.className='pin-btn'; b.textContent='📌';
      b.setAttribute('aria-label','ثبّت الرسالة');
      b.addEventListener('click', function(){ pinMessage(m.getAttribute('data-msg')); });
      meta.appendChild(b);
    });
  }
  window.paintReactions=paintReactions;
  window.loadReactions=loadReactions;
  window.loadPinned=loadPinned;
  document.getElementById('bnChat') && document.getElementById('bnChat').addEventListener('click', async function(){
    await loadReactions(); await loadPinned(); setTimeout(function(){ paintReactions(); addPinButtons(); paintPin(); }, 1200);
  });
  setTimeout(async function(){
    if(document.getElementById('chatPanel') && !document.getElementById('chatPanel').hidden){
      await loadReactions(); await loadPinned(); paintReactions(); addPinButtons(); paintPin();
    }
  }, 3500);
})();

/* ===== دفعة تاسعة: ٢٥٩ · ٢٦٦ · ٢٧٧ ===== */
(function(){
  var $=function(id){ return document.getElementById(id); };
  /* ٢٥٩ صفحة ٤٠٤ */
  var KNOWN=['','#','#feed','#chat','#games'];
  function check404(){
    var h=location.hash||'';
    if(!h || KNOWN.indexOf(h)>=0){ var old=$('nfCard'); if(old) old.remove(); return; }
    if(h.indexOf('#/')!==0) return;
    if($('nfCard')) return;
    var d=document.createElement('div'); d.id='nfCard'; d.className='nf-card';
    d.innerHTML='<div style="font-size:38px">🧭</div><h2>الصفحة دي مش موجودة</h2>' +
      '<p>يمكن اللينك قديم أو مكتوب غلط — تعال نرجّعك للحيط.</p>' +
      '<button type="button" id="nfBack">رجّعني للحيط</button>';
    document.body.appendChild(d);
    d.querySelector('#nfBack').addEventListener('click', function(){ location.hash=''; d.remove();
      var f=$('bnFeed'); if(f) f.click(); });
  }
  window.check404=check404;
  window.addEventListener('hashchange', check404);
  setTimeout(check404, 1500);

  /* ٢٧٧ تذكير بصورة البروفايل */
  function maybePhotoHint(){
    var av=$('hdrAv'); if(!av) return;
    var hasPhoto=!!av.querySelector('img');
    if(hasPhoto) return;
    var prof=document.querySelector('.prof .prof-close'); if(!prof) return;
    if(document.getElementById('profHint')) return;
    var d=document.createElement('div'); d.id='profHint'; d.className='prof-hint';
    d.textContent='لسه من غير صورة — اضغط «تغيير الصورة» عشان البروفايل يبان أحلى.';
    prof.parentNode.insertBefore(d, prof.nextSibling);
  }
  window.maybePhotoHint=maybePhotoHint;
  var hdr=$('hdrAv');
  if(hdr) hdr.addEventListener('click', function(){ setTimeout(maybePhotoHint, 500); });
})();

/* ===== دفعة عاشرة: ٤٧ · ٧١ · ٨١ · ٢٩٣ أرشيف الذكريات · ٢٩٢ رسم في البروفايل ===== */
(function(){
  var $=function(id){ return document.getElementById(id); };
  function allMemories(){ try{ return (typeof memories!=='undefined' && memories) ? memories : []; }catch(e){ return []; } }
  function monthKey(m){ var d=new Date(m.taken_on || m.created_at); if(isNaN(d)) return null;
    return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0'); }
  function monthLabel(k){ var p=k.split('-'); return AR_MONTHS[(+p[1])-1] + ' ' + arNum(+p[0]); }
  function buildArchive(){
    var sheet=$('arcSheet');
    if(!sheet){
      sheet=document.createElement('div'); sheet.id='arcSheet'; sheet.className='arc-sheet';
      sheet.innerHTML='<div class="arc-card"><div class="arc-head"><h3>أرشيف الذكريات</h3>' +
        '<button type="button" id="arcClose">اقفل</button></div><div id="arcBody"></div></div>';
      document.body.appendChild(sheet);
      sheet.addEventListener('click', function(e){ if(e.target===sheet) sheet.classList.remove('on'); });
      sheet.querySelector('#arcClose').addEventListener('click', function(){ sheet.classList.remove('on'); });
    }
    var body=$('arcBody');
    var ms=allMemories().filter(function(m){ return monthKey(m); });
    if(!ms.length){ body.innerHTML='<p style="color:var(--muted);font-size:13px">لسه مفيش ذكريات.</p>'; return; }
    var groups={};
    ms.forEach(function(m){ var k=monthKey(m); (groups[k]=groups[k]||[]).push(m); });
    var keys=Object.keys(groups).sort().reverse();
    body.innerHTML=keys.map(function(k){
      var list=groups[k];
      var imgs=list.filter(function(m){ return m.storage_path; }).length;
      return '<div class="arc-month">'+monthLabel(k)+'<span>'+arNum(list.length)+' ذكرى · '+arNum(imgs)+' صورة</span></div>' +
        '<div class="arc-grid">'+list.map(function(m){ try{ return memoryCard(m); }catch(e){ return ''; } }).join('')+'</div>';
    }).join('');
  }
  window.buildArchive=buildArchive;
  function addArchiveBtn(){
    var host=$('feedSortBtn');
    if(!host || !host.parentElement || document.querySelector('.arc-btn')) return;
    var b=document.createElement('button');
    b.type='button'; b.className='arc-btn'; b.textContent='🗂 أرشيف';
    b.addEventListener('click', function(){ buildArchive(); $('arcSheet').classList.add('on'); });
    host.parentElement.insertBefore(b, host.nextSibling);
  }
  /* ٢٩٢ رسم عدد الذكريات في البروفايل */
  function addMemChart(){
    var prof=document.querySelector('.prof .prof-close'); if(!prof) return;
    if(document.getElementById('memChart')) return;
    var ms=allMemories().filter(function(m){ return monthKey(m); });
    if(!ms.length) return;
    var counts={}; ms.forEach(function(m){ var k=monthKey(m); counts[k]=(counts[k]||0)+1; });
    var keys=Object.keys(counts).sort().slice(-6);
    var max=Math.max.apply(null, keys.map(function(k){ return counts[k]; })) || 1;
    var box=document.createElement('div'); box.id='memChart';
    box.innerHTML='<div class="mem-chart">'+keys.map(function(k){
        var h=Math.round((counts[k]/max)*56)+3;
        return '<i style="height:'+h+'px" title="'+monthLabel(k)+': '+arNum(counts[k])+'"></i>';
      }).join('')+'</div><div class="mem-chart-lbl">ذكريات آخر ٦ شهور — '+arNum(ms.length)+' ذكرى</div>';
    prof.parentNode.insertBefore(box, prof);
  }
  window.addMemChart=addMemChart;
  var av=$('hdrAv'); if(av) av.addEventListener('click', function(){ setTimeout(addMemChart, 600); });
  setTimeout(addArchiveBtn, 2500);
})();

/* ===== دفعة حادية عشر: ٢٩٠ · ٢٩٨ · ١٤٦ · ١٤٥ ===== */
(function(){
  var $=function(id){ return document.getElementById(id); };
  /* ٢٩٨ سطر شكر الشهر */
  function monthNote(){
    var feed=$('feed'); if(!feed) return;
    var now=new Date();
    var n=0;
    try{
      (typeof memories!=='undefined' && memories ? memories : []).forEach(function(m){
        var d=new Date(m.taken_on || m.created_at);
        if(!isNaN(d) && d.getMonth()===now.getMonth() && d.getFullYear()===now.getFullYear()) n++;
      });
      (typeof posts!=='undefined' && posts ? posts : []).forEach(function(p){
        var d=new Date(p.created_at);
        if(!isNaN(d) && d.getMonth()===now.getMonth() && d.getFullYear()===now.getFullYear()) n++;
      });
    }catch(e){}
    var el=$('monthNote');
    if(!el){ el=document.createElement('p'); el.id='monthNote'; el.className='month-note'; feed.parentNode.insertBefore(el, feed.nextSibling); }
    el.textContent='الشهر ده كتبتوا ' + arNum(n) + (n===1?' ذكرى':' ذكرى') + ' مع بعض ❤';
  }
  window.monthNote=monthNote;
  setTimeout(monthNote, 2500);

  /* ٢٩٠ افتكرني: نفس الشهر من سنة فاتت */
  var mem=$('memBtn');
  if(mem){
    mem.addEventListener('click', function(){
      setTimeout(function(){
        try{
          var ms=(typeof memories!=='undefined' && memories) ? memories : [];
          var now=new Date();
          var same=ms.filter(function(m){ var d=new Date(m.taken_on||m.created_at);
            return !isNaN(d) && d.getMonth()===now.getMonth() && d.getFullYear()<now.getFullYear(); });
          if(same.length && typeof buildArchive==='function'){
            buildArchive(); var sh=$('arcSheet'); if(sh){ sh.classList.add('on'); }
          }
        }catch(e){}
      }, 700);
    });
  }

  /* ١٤٦ النتيجة في عنوان التاب + ١٤٥ مؤقت الدور */
  var GAME_PANELS=['chessPanel','xoPanel','c4Panel','dmPanel','domPanel','bgPanel','otPanel'];
  /* ١٤٥: سطر الدور في كل لعبة اسمه مختلف — كان السيلكتور بيدوّر على .turn فالمؤقت مبيظهرش خالص */
  var TURNSEL='.ch-turn,.xo-turn,.c4-turn,.dm-turn,.dom-turn,.bg-turn,.ot-turn,[data-turn],[id$="Turn"]';
  var timerInt=null;
  function activeGame(){
    for(var i=0;i<GAME_PANELS.length;i++){ var p=$(GAME_PANELS[i]); if(p && !p.hidden && p.offsetParent!==null) return p; }
    return null;
  }
  function paintTitleAndTimer(){
    var p=activeGame();
    if(!p){ document.title='ذكرياتنا'; stopTimer(); return; }
    var name=(p.querySelector('h2,h3,.gtitle')||{}).textContent||'لعبة';
    var score='';
    var sc=p.querySelector('.score,.gscore,[data-score]');
    if(sc) score=(sc.textContent||'').replace(/\s+/g,' ').trim();
    if(!score){
      /* ١٤٦: النقط في سطر اللاعبين مش في عنصر .score — نقراها من الـids بتاعة كل لعبة */
      var PAIRS={xoPanel:['xoScoreX','xoScoreO'],c4Panel:['c4ScoreP1','c4ScoreP2'],dmPanel:['dmScoreP1','dmScoreP2'],
                 domPanel:['domScoreP1','domScoreP2'],bgPanel:['bgScoreP1','bgScoreP2'],otPanel:['otScoreP1','otScoreP2']};
      var pr=PAIRS[p.id];
      if(pr){ var e1=$(pr[0]), e2=$(pr[1]); if(e1&&e2){ score=(e1.textContent||'').trim()+'–'+(e2.textContent||'').trim(); } }
    }
    document.title = (score? score+' · ' : '') + 'ذكرياتنا';
    var turn=p.querySelector(TURNSEL);
    if(turn && /دورك/.test(turn.textContent||'')) startTimer(p); else stopTimer();
  }
  function stopTimer(){ if(timerInt){ clearInterval(timerInt); timerInt=null; }
    var t=document.querySelector('.turn-timer'); if(t) t.remove(); }
  function startTimer(p){
    if(timerInt) return;
    var box=document.createElement('span'); box.className='turn-timer'; box.innerHTML='⏱ <b>٦٠</b>';
    var host=p.querySelector(TURNSEL) || p;
    host.parentNode.insertBefore(box, host.nextSibling);
    var left=60;
    timerInt=setInterval(function(){
      left--;
      var b=box.querySelector('b'); if(b) b.textContent=arNum(Math.max(0,left));
      if(left<=0){ stopTimer(); }
    }, 1000);
  }
  window.paintTitleAndTimer=paintTitleAndTimer;
  window.__stopTurnTimer=stopTimer;
  ['bnGames','tabChess','tabXo','tabC4','tabDm','tabDom','tabBg','tabOt','backGames'].forEach(function(id){
    var b=$(id); if(b) b.addEventListener('click', function(){ setTimeout(paintTitleAndTimer, 900); });
  });
})();

/* ===== دفعة تانية عشر: ٨٢ قص مربّع للبروفايل · ٢٧٦ تحذير المتصفح القديم ===== */
(function(){
  var $=function(id){ return document.getElementById(id); };
  /* ٨٢ قص مربّع */
  async function squareCrop(file){
    var bmp;
    try{ bmp = await createImageBitmap(file); }catch(e){ return file; }
    var side=Math.min(bmp.width, bmp.height);
    var sx=Math.floor((bmp.width-side)/2), sy=Math.floor((bmp.height-side)/2);
    var cv=document.createElement('canvas'); cv.width=512; cv.height=512;
    var g=cv.getContext('2d'); g.drawImage(bmp, sx, sy, side, side, 0, 0, 512, 512);
    var blob=await new Promise(function(res){ cv.toBlob(res, 'image/jpeg', 0.9); });
    if(!blob) return file;
    try{ return new File([blob], (file.name||'avatar').replace(/\.[^.]+$/,'')+'-square.jpg', {type:'image/jpeg'}); }
    catch(e){ return file; }
  }
  window.squareCrop=squareCrop;
  var pf=$('profFile');
  if(pf) pf.addEventListener('change', async function(e){
    var f=pf.files && pf.files[0];
    if(!f) return;
    var cropped=await squareCrop(f);
    try{
      var dt=new DataTransfer(); dt.items.add(cropped); pf.files=dt.files;
    }catch(err){}
  }, true);

  /* ٢٧٦ تحذير المتصفح القديم */
  function oldBrowserCheck(){
    var ok = true;
    try{
      ok = !!(window.Promise && window.fetch && window.CSS && CSS.supports && CSS.supports('display','grid'));
    }catch(e){ ok=false; }
    if(ok) return false;
    var d=document.createElement('div'); d.className='old-browser';
    d.innerHTML='<div style="font-size:34px">🧓</div><div style="font-weight:600">المتصفح ده قديم شوية</div>' +
      '<p>الموقع بيشتغل أحسن على كروم أو سفاري حديث. جرّب تحدّث المتصفح أو افتحه من متصفح تاني.</p>';
    document.body.appendChild(d);
    return true;
  }
  window.oldBrowserCheck=oldBrowserCheck;
  setTimeout(oldBrowserCheck, 800);
})();

/* ===== دفعة تلاتة عشر: ١٢٩ لعبة ذاكرة بصورنا ===== */
(function(){
  var $=function(id){ return document.getElementById(id); };
  var board=$('memBoard');
  if(!board) return;
  var first=null, second=null, lock=false, tries=0, matched=0;
  function images(){
    var ms=(typeof memories!=='undefined' && memories) ? memories : [];
    var urls=[];
    ms.forEach(function(m){ try{ if(m.storage_path){ var u=mediaUrl(m); if(u) urls.push(u); } }catch(e){} });
    Array.prototype.forEach.call(document.querySelectorAll('#feed .imgwrap img'), function(i){ if(i.currentSrc||i.src) urls.push(i.currentSrc||i.src); });
    return urls.filter(Boolean).slice(0, 6);
  }
  function shuffle(a){ for(var i=a.length-1;i>0;i--){ var j=Math.floor(Math.random()*(i+1)); var t=a[i]; a[i]=a[j]; a[j]=t; } return a; }
  function build(){
    var imgs=images();
    var pairs=[];
    if(imgs.length>=2){ imgs.slice(0,6).forEach(function(u){ pairs.push(u); }); }
    else { ['❤️','🌙','🌸','⭐'].forEach(function(e){ pairs.push(e); }); }
    var deck=[];
    pairs.forEach(function(p){ deck.push(p); deck.push(p); });
    shuffle(deck);
    tries=0; matched=0; first=second=null; lock=false;
    board.innerHTML='';
    deck.forEach(function(p, i){
      var b=document.createElement('button');
      b.type='button'; b.className='mem-cell'; b.dataset.p=p; b.dataset.i=i;
      b.textContent='•';
      b.addEventListener('click', function(){ flip(b); });
      board.appendChild(b);
    });
    var msg=$('memMsg'); if(msg) msg.textContent='';
    var sub=$('memSub'); if(sub) sub.textContent='لاقي الأزواج — ' + arNum(deck.length/2) + ' أزواج، وأقل عدد محاولات يكسب.';
  }
  function reveal(b, on){
    if(on){ b.classList.add('open');
      if(/^https?:/.test(b.dataset.p)){ b.innerHTML='<img src="'+b.dataset.p+'" alt="">'; }
      else { b.textContent=b.dataset.p; }
    } else { b.classList.remove('open'); b.textContent='•'; b.innerHTML=''; b.textContent='•'; }
  }
  function flip(b){
    if(lock || b.classList.contains('done') || b.classList.contains('open')) return;
    reveal(b, true);
    if(!first){ first=b; return; }
    second=b; tries++;
    if(first.dataset.p===second.dataset.p){
      first.classList.add('done'); second.classList.add('done');
      matched++;
      first=second=null;
      if(matched*2===board.children.length){ var m=$('memMsg'); if(m) m.textContent='كسبتوا! ' + arNum(tries) + ' محاولة ❤'; }
    } else {
      lock=true;
      var a=first, c=second;
      setTimeout(function(){ reveal(a,false); reveal(c,false); first=second=null; lock=false; }, 700);
    }
  }
  window.buildMemoryGame=build;
  var back=$('backMem'); if(back) back.addEventListener('click', function(){ var g=$('bnGames'); if(g) g.click(); });
  var card=document.querySelector('[data-game="tabMem"]');
  if(card) card.addEventListener('click', function(){ setTimeout(build, 400); });
  setTimeout(function(){ if(document.getElementById('memPanel') && !document.getElementById('memPanel').hidden) build(); }, 3000);
})();

/* ===== دفعة رابعة عشر: ٢٧٩ · ٢٤٢ · ٢٦٠ · ٢٧٣ ===== */
(function(){
  var $=function(id){ return document.getElementById(id); };
  /* ٢٧٩ صفحة الدخول تتذكر الإيميل */
  var le=$('loginEmail');
  if(le){
    try{ var saved=localStorage.getItem('m_login_email'); if(saved && !le.value){ le.value=saved; } }catch(e){}
    function remember(){ try{ var v=(le.value||'').trim(); if(v) localStorage.setItem('m_login_email', v); }catch(e){} }
    le.addEventListener('change', remember);
    var lb=$('loginBtn'); if(lb) lb.addEventListener('click', remember);
  }
  /* ٢٤٢ جهة الـFAB */
  try{ if(localStorage.getItem('m_fab_side')==='right') document.body.classList.add('fab-right'); }catch(e){}
  function addFabToggle(){
    var prof=document.querySelector('.prof .prof-close'); if(!prof || $('fabSide')) return;
    var b=document.createElement('button');
    b.id='fabSide'; b.type='button'; b.className='prof-link';
    function paint(){ b.textContent = document.body.classList.contains('fab-right') ? 'زرار + على اليمين — اضغط للشمال' : 'زرار + على الشمال — اضغط لليمين'; }
    b.addEventListener('click', function(){
      var on=document.body.classList.toggle('fab-right');
      try{ localStorage.setItem('m_fab_side', on?'right':'left'); }catch(e){}
      paint();
    });
    paint();
    prof.parentNode.insertBefore(b, prof);
  }
  window.addFabToggle=addFabToggle;
  var av=$('hdrAv'); if(av) av.addEventListener('click', function(){ setTimeout(addFabToggle, 500); });

  /* ٢٦٠ رسالة حجم الملف الكبير */
  var LIMIT=25*1024*1024;
  document.addEventListener('change', function(e){
    var inp=e.target;
    if(!inp || inp.type!=='file') return;
    var fs=inp.files||[];
    for(var i=0;i<fs.length;i++){
      if(fs[i].size>LIMIT){
        var old=$('fileTooBig'); if(old) old.remove();
        var p=document.createElement('p'); p.id='fileTooBig'; p.className='file-too-big';
        p.textContent='الملف «'+fs[i].name+'» أكبر من المسموح (٢٥ م.ب). جرّب ملف أصغر.';
        (inp.parentElement||document.body).appendChild(p);
        try{ inp.value=''; }catch(err){}
        return;
      }
    }
  }, true);

  /* ٢٧٣ شرح اللعبة أول مرة */
  var SEEN='m_game_seen';
  document.querySelectorAll('.gcard').forEach(function(c){
    c.addEventListener('click', function(){
      var key=c.getAttribute('data-game')||'';
      var seen={}; try{ seen=JSON.parse(localStorage.getItem(SEEN)||'{}'); }catch(e){}
      if(seen[key]) return;
      seen[key]=1; try{ localStorage.setItem(SEEN, JSON.stringify(seen)); }catch(e){}
      setTimeout(function(){
        var rb=document.querySelector('.rules-btn');
        if(rb) rb.click();
      }, 900);
    });
  });
})();

/* ===== دفعة خامسة عشر: ٢٦٢ رسالة أول مرة · ٢٦٥ طلب إذن الإشعارات ===== */
(function(){
  var $=function(id){ return document.getElementById(id); };
  /* ٢٦٢ */
  function welcomeNote(){
    var feed=$('feed'); if(!feed) return;
    try{ if(localStorage.getItem('m_welcomed')) return; }catch(e){}
    if($('welcomeNote')) return;
    var d=document.createElement('div'); d.id='welcomeNote'; d.className='welcome-note';
    d.innerHTML='<div><b>منة:</b> المكان ده بينا — اكتب أي حاجة، حتى لو سطر. ❤</div>' +
      '<button type="button" id="welcomeClose" aria-label="اقفل">✕</button>';
    feed.parentNode.insertBefore(d, feed);
    d.querySelector('#welcomeClose').addEventListener('click', function(){
      try{ localStorage.setItem('m_welcomed','1'); }catch(e){}
      d.remove();
    });
  }
  window.welcomeNote=welcomeNote;
  setTimeout(welcomeNote, 2600);

  /* ٢٦٥ */
  function askPush(){
    if(!('Notification' in window)) return;
    try{ if(localStorage.getItem('m_push_asked')) return; }catch(e){}
    if(Notification.permission !== 'default') return;
    if(document.getElementById('pushAsk')) return;
    var d=document.createElement('div'); d.id='pushAsk'; d.className='push-ask';
    d.innerHTML='<span>نبعتلك إشعار لما ييجي كلام جديد؟</span>' +
      '<button type="button" class="yes" id="pushYes">أيوه</button>' +
      '<button type="button" class="no" id="pushNo">مش دلوقتي</button>';
    document.body.appendChild(d);
    function done(){ try{ localStorage.setItem('m_push_asked','1'); }catch(e){} d.remove(); }
    d.querySelector('#pushYes').addEventListener('click', function(){
      try{ Notification.requestPermission().then(done, done); }catch(e){ done(); }
    });
    d.querySelector('#pushNo').addEventListener('click', done);
  }
  window.askPush=askPush;
  setTimeout(askPush, 4200);
})();

/* ===== دفعة سادسة عشر: ١٦١ سوايب بين التابات · ١٤٠ أسماء وأفاتارت على اللوح ===== */
(function(){
  var $=function(id){ return document.getElementById(id); };
  /* ١٦١ */
  var ORDER=['bnFeed','bnChat','bnGames'];
  var sx=null, sy=null;
  function shown(id){ var el=$(id); if(!el || el.hidden) return false; return getComputedStyle(el).display !== 'none'; }
  function panelFor(){
    if(shown('feedPanel')) return 'feed';
    if(shown('chatPanel')) return 'chat';
    if(shown('gamesPanel')) return 'games';
    return null;
  }
  document.addEventListener('pointerdown', function(e){
    if(e.target.closest('.chat-body, .mem-board, .imgs, video, input, textarea, .sheet, .csheet, .arc-sheet')) { sx=null; return; }
    sx=e.clientX; sy=e.clientY;
  }, true);
  document.addEventListener('pointerup', function(e){
    if(sx===null) return;
    var dx=e.clientX-sx, dy=e.clientY-sy; sx=null;
    if(Math.abs(dx)<70 || Math.abs(dy)>50) return;
    var cur=panelFor();
    if(!cur) return;
    var i=ORDER.indexOf(cur==='feed'?'bnFeed':cur==='chat'?'bnChat':'bnGames');
    var next = dx<0 ? i+1 : i-1;
    if(next<0 || next>=ORDER.length) return;
    var b=$(ORDER[next]); if(b) b.click();
  }, true);

  /* ١٤٠ */
  var PANELS=['chessPanel','xoPanel','c4Panel','dmPanel','domPanel','bgPanel','otPanel','memPanel'];
  function avatarOf(name){
    var hdr=document.getElementById('hdrAv');
    var img=hdr ? hdr.querySelector('img') : null;
    if(/عبدالله/.test(name) && img) return '<img src="'+(img.currentSrc||img.src)+'" alt="">';
    return name.slice(0,1);
  }
  function paintPlayers(){
    PANELS.forEach(function(pid){
      var p=$(pid); if(!p || p.querySelector('.gplayers')) return;
      var row=document.createElement('div'); row.className='gplayers';
      row.innerHTML='<span class="gp"><i>'+avatarOf('عبدالله')+'</i><b>عبدالله</b></span>' +
        '<span class="gp"><i>'+avatarOf('منة')+'</i><b>منة</b></span>';
      var head=p.querySelector('.ghead,h2');
      if(head && head.parentNode===p) p.insertBefore(row, head.nextSibling);
      else p.insertBefore(row, p.firstChild);
    });
  }
  window.paintPlayers=paintPlayers;
  setTimeout(paintPlayers, 3000);
  ['bnGames','backGames'].forEach(function(id){ var b=$(id); if(b) b.addEventListener('click', function(){ setTimeout(paintPlayers, 800); }); });
})();

/* ===== دفعة ١٧: حركة (١٨٥ · ١٨٦ · ١٩٠ · ١٩٢ · ١٩٣ · ١٩٤ · ١٩٥) ===== */
var lastMsgSeen = null;
(function(){
  var $ = function(id){ return document.getElementById(id); };
  var mq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  function reduce(){ return !!(mq && mq.matches); }
  window.__rm = reduce;

  /* ١٩٠: ظهور الكروت عند التمرير، تأخير متدرّج بحد أقصى ٦ كروت */
  function revealCards(){
    var feed = $('feed');
    if(!feed || reduce()) return 0;
    var vh = window.innerHeight, idx = 0, pending = 0;
    [].forEach.call(feed.querySelectorAll('.card'), function(el){
      if(el.classList.contains('in')) return;
      if(el.classList.contains('rv')){ idx++; return; }
      if(el.getBoundingClientRect().top < vh * 0.85){ el.classList.add('in'); return; }
      el.classList.add('rv');
      el.setAttribute('data-rvi', String(idx));
      idx++; pending++;
    });
    return pending;
  }
  function revealCheck(){
    var els = document.querySelectorAll('#feed .card.rv:not(.in)');
    if(!els.length) return 0;
    var n = 0, vh = window.innerHeight;
    [].forEach.call(els, function(el){
      if(el.getBoundingClientRect().top < vh * 0.92){
        var i = parseInt(el.getAttribute('data-rvi') || '0', 10);
        el.style.animationDelay = (Math.min(i, 6) * 40) + 'ms';
        el.classList.add('in'); n++;
      }
    });
    return n;
  }
  window.__reveal = revealCards;
  window.__revealCheck = revealCheck;
  window.addEventListener('scroll', revealCheck, { passive:true });
  document.addEventListener('scroll', revealCheck, true);
  setTimeout(revealCards, 1500);
  setTimeout(function(){
    var f = $('feed');
    if(f && window.MutationObserver){
      new MutationObserver(function(){ clearTimeout(f._rv); f._rv = setTimeout(revealCards, 300); }).observe(f, { childList:true });
    }
  }, 1500);

  /* ١٩٢: مؤشر كتابة بنقط متحركة */
  var tEl = null, tCh = null;
  function ensureTyping(){
    var b = $('chatBody');
    if(!b) return null;
    if(!tEl){
      tEl = document.createElement('div');
      tEl.className = 'typing'; tEl.id = 'typingInd';
      tEl.innerHTML = '<i></i><i></i><i></i>';
    }
    if(tEl.parentNode !== b) b.appendChild(tEl);
    return tEl;
  }
  function showTyping(ms){
    var el = ensureTyping();
    if(!el) return false;
    el.classList.add('on');
    clearTimeout(el._t);
    el._t = setTimeout(function(){ el.classList.remove('on'); }, ms || 2600);
    return true;
  }
  window.__typing = showTyping;
  function typingChannel(){
    if(tCh || typeof sb === 'undefined' || !sb) return tCh;
    try{
      tCh = sb.channel('m-typing');
      tCh.on('broadcast', { event:'typing' }, function(msg){
        var p = msg && msg.payload;
        if(!p || !p.who) return;
        if(typeof me !== 'undefined' && p.who === me) return;
        showTyping(2600);
      }).subscribe();
    }catch(e){ tCh = null; }
    return tCh;
  }
  var lastPing = 0;
  document.addEventListener('input', function(e){
    var t = e.target;
    if(!t || t.id !== 'chatInput') return;
    if(typeof me === 'undefined' || !me || !t.value.trim()) return;
    var now = Date.now();
    if(now - lastPing < 1200) return;
    lastPing = now;
    var ch = typingChannel();
    if(ch){ try{ ch.send({ type:'broadcast', event:'typing', payload:{ who: me } }); }catch(err){} }
  }, true);
  if(window.MutationObserver){
    setTimeout(function(){
      var b = $('chatBody');
      if(!b) return;
      new MutationObserver(function(){
        if(tEl && tEl.classList.contains('on') && tEl.parentNode !== b) b.appendChild(tEl);
      }).observe(b, { childList:true });
    }, 1500);
  }
})();

/* ٣٣: بحث بالتاريخ — «ديسمبر ٢٠٢٦» أو 2026-12 أو 2026 */
window.dateQuery = function(q){
  var s = String(q || '').trim();
  if(!s) return null;
  var ar = {'٠':'0','١':'1','٢':'2','٣':'3','٤':'4','٥':'5','٦':'6','٧':'7','٨':'8','٩':'9'};
  s = s.replace(/[٠-٩]/g, function(d){ return ar[d]; });
  var months = {'يناير':1,'فبراير':2,'مارس':3,'ابريل':4,'أبريل':4,'مايو':5,'يونيو':6,'يونيه':6,'يوليو':7,'يوليه':7,'اغسطس':8,'أغسطس':8,'سبتمبر':9,'اكتوبر':10,'أكتوبر':10,'نوفمبر':11,'ديسمبر':12};
  var iso = s.match(/(20\d{2})[-\/](\d{1,2})/);
  if(iso) return { y:+iso[1], m:+iso[2] };
  var yr = s.match(/(20\d{2})/);
  for(var name in months){
    if(s.indexOf(name) >= 0) return { y: yr ? +yr[1] : null, m: months[name] };
  }
  if(yr) return { y:+yr[1] };
  return null;
};

/* ===== دفعة ١٨: الحيط (٣٣ · ٣٦ · ٥٨ · ٢٣٠) ===== */
(function(){
  var $ = function(id){ return document.getElementById(id); };

  function tools(){
    var sort = document.querySelector('.feed-sort');
    if(!sort || $('feedMonth')) return;
    var mi = document.createElement('input');
    mi.type = 'month'; mi.id = 'feedMonth'; mi.className = 'feed-month';
    mi.setAttribute('aria-label', 'فلتر بالشهر');
    var anchor = $('feedSearch');
    if(anchor && anchor.parentNode === sort) anchor.parentNode.insertBefore(mi, anchor.nextSibling);
    else sort.appendChild(mi);
    var chips = document.createElement('div');
    chips.className = 'ffilters'; chips.id = 'feedFilters';
    chips.innerHTML = '<button class="fchip on" data-ff="all" type="button">الكل</button>' +
      '<button class="fchip" data-ff="img" type="button">صور</button>' +
      '<button class="fchip" data-ff="me" type="button">أنا</button>' +
      '<button class="fchip" data-ff="her" type="button">منة</button>' +
      '<button class="fchip" data-ff="both" type="button">أنا ومنة</button>';
    sort.appendChild(chips);
    mi.addEventListener('change', function(){
      if(typeof feedQuery !== 'undefined'){
        feedQuery = mi.value || '';
        if(typeof renderFeed === 'function') renderFeed();
      }
    });
    chips.addEventListener('click', function(e){
      var b = e.target.closest('[data-ff]');
      if(!b) return;
      [].forEach.call(chips.querySelectorAll('.fchip'), function(c){ c.classList.toggle('on', c === b); });
      feedFilter = b.getAttribute('data-ff');
      applyFilter();
    });
    document.addEventListener('click', function(e){
      var t = e.target.closest ? e.target.closest('[data-both]') : null;
      if(!t) return;
      e.preventDefault();
      var id = t.getAttribute('data-both');
      var now = bothToggle(id);
      t.classList.toggle('on', now);
      t.textContent = now ? '✓ فيه الاتنين' : 'فيه الاتنين';
      if(feedFilter === 'both') applyFilter();
    });
  }
  var feedFilter = 'all';
  function applyFilter(){
    [].forEach.call(document.querySelectorAll('#feed .card[data-post]'), function(c){
      if(feedFilter === 'all'){ c.hidden = false; return; }
      var id = c.getAttribute('data-post');
      var p = (typeof posts !== 'undefined' ? posts : []).filter(function(x){ return x.id === id; })[0];
      var ok = true;
      if(feedFilter === 'img') ok = !!c.querySelector('.media img, .imgs img, img');
      else if(feedFilter === 'me') ok = !!p && p.author === me;
      else if(feedFilter === 'her') ok = !!p && p.author !== me;
      else if(feedFilter === 'both'){ var pics = (typeof postImages !== 'undefined' ? postImages : []).filter(function(i){ return i && i.post_id === id && !isVidPath(parsePath(i.path).key); }); ok = bothMarked(id) || pics.length >= 2; }
      c.hidden = !ok;
    });
  }

  function feedSeen(){ var v = parseFloat(localStorage.getItem('m_feed_seen') || '0'); return isNaN(v) ? 0 : v; }
  function markNew(){
    var seen = feedSeen();
    [].forEach.call(document.querySelectorAll('#feed .card[data-post]'), function(c){
      if(c.querySelector('.pnew')) return;
      var id = c.getAttribute('data-post');
      var p = (typeof posts !== 'undefined' ? posts : []).filter(function(x){ return x.id === id; })[0];
      if(!p) return;
      if(new Date(p.created_at).getTime() > seen){
        var s = document.createElement('span');
        s.className = 'pnew'; s.textContent = 'جديد';
        (c.querySelector('.post-head') || c).appendChild(s);
      }
    });
  }
  window.__feedSeen = function(){ localStorage.setItem('m_feed_seen', String(Date.now())); };
  setTimeout(function(){ if(feedSeen()) window.__feedSeen(); }, 8000);

  var menu = null, lpTimer = null, lpCard = null;
  function buildMenu(){
    if(menu) return menu;
    menu = document.createElement('div');
    menu.className = 'sheet'; menu.id = 'postMenu'; menu.hidden = true;
    menu.innerHTML = '<div class="sheet-head"><b>البوست</b>' +
      '<button class="sheet-x" id="postMenuX" type="button">✕</button></div>' +
      '<div class="pm-body">' +
        '<button class="pm-btn" data-pm="edit" type="button">✎ تعديل</button>' +
        '<button class="pm-btn" data-pm="del" type="button">🗑 حذف</button>' +
        '<button class="pm-btn" data-pm="copy" type="button">🔗 نسخ اللينك</button>' +
        '<button class="pm-btn" data-pm="pin" type="button" id="pmPin">📌 ثبّت فوق الحيط</button>' +
      '</div>';
    document.body.appendChild(menu);
    menu.addEventListener('click', function(e){
      if(e.target.closest('#postMenuX')){ menu.hidden = true; return; }
      var b = e.target.closest('[data-pm]');
      if(!b || !lpCard) return;
      var pid = lpCard.getAttribute('data-post');
      var kind = b.getAttribute('data-pm');
      menu.hidden = true;
      if(kind === 'pin'){
        /* ٣١: تثبيت بوست فوق الحيط — محفوظ على الجهاز */
        var cur = null; try{ cur = localStorage.getItem('m_pin'); }catch(e){}
        try{ if(cur === pid) localStorage.removeItem('m_pin'); else localStorage.setItem('m_pin', pid); }catch(e){}
        if(window.__applyPin) window.__applyPin();
        return;
      }
      if(kind === 'copy'){
        var link = location.origin + location.pathname + '#p=' + pid;
        if(navigator.clipboard) navigator.clipboard.writeText(link);
        return;
      }
      var sel = kind === 'edit' ? '[data-edit="' + pid + '"]' : '[data-del="' + pid + '"]';
      var btn = lpCard.querySelector(sel) || document.querySelector(sel);
      if(btn) btn.click();
    });
    return menu;
  }
  document.addEventListener('pointerdown', function(e){
    var card = e.target.closest ? e.target.closest('#feed .card[data-post]') : null;
    if(!card) return;
    lpCard = card;
    clearTimeout(lpTimer);
    lpTimer = setTimeout(function(){ buildMenu().hidden = false; }, 550);
  }, true);
  ['pointerup','pointercancel','pointermove'].forEach(function(ev){
    document.addEventListener(ev, function(){ clearTimeout(lpTimer); }, true);
  });

  function refresh(){ tools(); markNew(); applyFilter(); }
  window.__feedRefresh = refresh;
  setTimeout(refresh, 2200);
  setTimeout(function(){
    var f = $('feed');
    if(f && window.MutationObserver){
      new MutationObserver(function(){ clearTimeout(f._r2); f._r2 = setTimeout(refresh, 250); }).observe(f, { childList:true });
    }
  }, 2000);
})();

/* ===== دفعة ١٩: تنسيق البوست (٥١) · شارة الشات (١٦٣) · إعدادات العرض (٢٢ · ٢٢٢) ===== */
(function(){
  var $ = function(id){ return document.getElementById(id); };
  var arDigits = function(s){ return String(s).replace(/[0-9]/g, function(d){ return '٠١٢٣٤٥٦٧٨٩'[+d]; }); };

  /* ٥١: أدوات تنسيق في ناشر البوست */
  function fmtTools(){
    var ta = $('cmpText');
    if(!ta || $('cmpFmt')) return;
    var bar = document.createElement('div');
    bar.className = 'cmp-fmt'; bar.id = 'cmpFmt';
    bar.innerHTML = '<button type="button" data-fmt="b" title="عريض"><b>B</b></button>' +
      '<button type="button" data-fmt="i" title="مايل"><i>I</i></button>' +
      '<button type="button" data-fmt="h" title="عنوان">H</button>' +
      '<button type="button" data-fmt="l" title="نقط">•</button>';
    ta.parentNode.insertBefore(bar, ta);
    bar.addEventListener('click', function(e){
      var b = e.target.closest('[data-fmt]');
      if(!b) return;
      var k = b.getAttribute('data-fmt');
      var s = ta.selectionStart || 0, en = ta.selectionEnd || 0, v = ta.value;
      var sel = v.slice(s, en) || 'نص';
      var wrap = { b:['**','**'], i:['_','_'], h:['## ',''], l:['- ',''] }[k];
      var ins = wrap[0] + sel + wrap[1];
      ta.value = v.slice(0, s) + ins + v.slice(en);
      ta.focus();
      ta.selectionStart = ta.selectionEnd = s + ins.length;
      ta.dispatchEvent(new Event('input', { bubbles:true }));
    });
  }
  setTimeout(fmtTools, 1500);

  /* ١٦٣: شارة عدد على تاب الشات */
  function chatSeen(){ var v = parseFloat(localStorage.getItem('m_chat_seen') || '0'); return isNaN(v) ? 0 : v; }
  function badge(){
    var b = $('bnChat');
    if(!b) return;
    var seen = chatSeen(), n = 0;
    if(typeof msgs !== 'undefined' && msgs.length){
      msgs.forEach(function(m){
        if(typeof me !== 'undefined' && m.sender === me) return;
        if(new Date(m.created_at).getTime() > seen) n++;
      });
    }
    var el = b.querySelector('.bn-badge');
    if(!n){ if(el) el.remove(); return; }
    if(!el){ el = document.createElement('span'); el.className = 'bn-badge'; b.appendChild(el); }
    el.textContent = n > 9 ? '٩+' : arDigits(n);
  }
  window.__chatSeen = function(){ localStorage.setItem('m_chat_seen', String(Date.now())); };
  window.__badge = badge;
  setTimeout(badge, 3500);
  [6000, 9000, 14000].forEach(function(ms){ setTimeout(badge, ms); });
  setTimeout(function(){
    var cb = $('chatBody');
    if(cb && window.MutationObserver){
      new MutationObserver(function(){ clearTimeout(cb._bd); cb._bd = setTimeout(badge, 400); }).observe(cb, { childList:true });
    }
  }, 3000);
  document.addEventListener('click', function(e){
    if(e.target.closest && e.target.closest('#bnChat')) setTimeout(function(){ window.__chatSeen(); badge(); }, 1200);
  }, true);

  /* ٢٢٢ + ٢٢: إعدادات العرض */
  function dispBox(){
    var card = document.querySelector('.prof-card');
    if(!card || $('dispBox')) return;
    var box = document.createElement('div');
    box.className = 'disp-box'; box.id = 'dispBox';
    box.innerHTML = '<h4>العرض</h4>' +
      '<div class="disp-row">' +
        '<button class="disp-btn" id="dispFont" type="button">حجم الخط: عادي</button>' +
        '<button class="disp-btn" id="dispContrast" type="button">تباين عالي: مقفول</button>' +
        '<button class="disp-btn" id="dispTheme" type="button">الثيم: تلقائي</button>' +
      '</div>';
    card.appendChild(box);
    var fontOn = localStorage.getItem('m_font') === 'lg';
    var conOn = localStorage.getItem('m_contrast') === 'high';
    function paint(){
      if(fontOn) document.documentElement.setAttribute('data-font', 'lg');
      else document.documentElement.removeAttribute('data-font');
      if(conOn) document.documentElement.setAttribute('data-contrast', 'high');
      else document.documentElement.removeAttribute('data-contrast');
      $('dispFont').textContent = 'حجم الخط: ' + (fontOn ? 'كبير' : 'عادي');
      $('dispContrast').textContent = 'تباين عالي: ' + (conOn ? 'مفتوح' : 'مقفول');
    }
    $('dispFont').addEventListener('click', function(){ fontOn = !fontOn; localStorage.setItem('m_font', fontOn ? 'lg' : ''); paint(); });
    $('dispContrast').addEventListener('click', function(){ conOn = !conOn; localStorage.setItem('m_contrast', conOn ? 'high' : ''); paint(); });
    /* ٢: الثيم بيد بإيدك — تلقائي (زي الموبايل) · غامق · فاتح */
    var theme = localStorage.getItem('m_theme') || 'auto';
    function paintTheme(){
      var r = document.documentElement;
      if(theme === 'auto') r.removeAttribute('data-theme'); else r.setAttribute('data-theme', theme);
      var tb = $('dispTheme');
      if(tb) tb.textContent = 'الثيم: ' + (theme === 'dark' ? 'غامق' : (theme === 'light' ? 'فاتح' : 'تلقائي'));
    }
    $('dispTheme').addEventListener('click', function(){
      theme = (theme === 'auto') ? 'dark' : (theme === 'dark' ? 'light' : 'auto');
      try{ localStorage.setItem('m_theme', theme); }catch(e){}
      paintTheme();
    });
    paintTheme();
    paint();
  }
  setTimeout(dispBox, 2000);
})();

/* ===== دفعة ٢٠: قائمة الألعاب بالضغط المطوّل (١٧٢) · قائمة «المزيد» للتابات (١٦٦) ===== */
(function(){
  var $ = function(id){ return document.getElementById(id); };
  function sheet(id, title, items){
    var s = document.createElement('div');
    s.className = 'sheet'; s.id = id; s.hidden = true;
    s.innerHTML = '<div class="sheet-head"><b>' + title + '</b>' +
      '<button class="sheet-x" type="button" data-close="' + id + '">✕</button></div>' +
      '<div class="pm-body">' + items + '</div>';
    document.body.appendChild(s);
    s.addEventListener('click', function(e){
      if(e.target.closest('[data-close]')){ s.hidden = true; return; }
      var b = e.target.closest('[data-go]');
      if(!b) return;
      s.hidden = true;
      var t = $(b.getAttribute('data-go'));
      if(t) t.click();
    });
    return s;
  }

  /* ١٧٢ */
  var gs = null, lp = null;
  function gamesSheet(){
    if(gs) return gs;
    var items = '';
    [].forEach.call(document.querySelectorAll('.gcard[data-game]'), function(c){
      var ico = c.querySelector('.gico') ? c.querySelector('.gico').textContent.trim() : '';
      var nm = c.querySelector('.gtx b') ? c.querySelector('.gtx b').textContent.trim() : c.textContent.trim().slice(0, 18);
      items += '<button class="pm-btn" type="button" data-go="' + c.getAttribute('data-game') + '">' +
        '<span>' + ico + '</span><span>' + nm + '</span></button>';
    });
    gs = sheet('gamesPick', 'اختار لعبة', items);
    return gs;
  }
  window.__gamesPick = gamesSheet;
  document.addEventListener('pointerdown', function(e){
    var t = e.target.closest ? e.target.closest('#tabGames') : null;
    if(!t) return;
    clearTimeout(lp);
    lp = setTimeout(function(){ gamesSheet().hidden = false; }, 550);
  }, true);
  ['pointerup','pointercancel','pointermove'].forEach(function(ev){
    document.addEventListener(ev, function(){ clearTimeout(lp); }, true);
  });

  /* ١٦٦ */
  function moreBtn(){
    var rail = document.querySelector('.tabs');
    if(!rail || $('tabMoreBtn')) return;
    var b = document.createElement('button');
    b.className = 'tab tab-more'; b.id = 'tabMoreBtn'; b.type = 'button';
    b.innerHTML = '<span>المزيد</span>';
    rail.appendChild(b);
    var ms = null;
    b.addEventListener('click', function(){
      if(!ms){
        var items = '';
        [].forEach.call(rail.querySelectorAll('.tab'), function(t){
          if(t.id === 'tabMoreBtn' || t.classList.contains('on') || t.classList.contains('active')) return;
          var label = t.textContent.trim() || t.id;
          items += '<button class="pm-btn" type="button" data-go="' + t.id + '">' + label + '</button>';
        });
        ms = sheet('tabsMore', 'كل التابات', items);
      }
      ms.hidden = false;
    });
  }
  setTimeout(moreBtn, 2000);
})();

/* ===== دفعة ٢١: أرشيف سؤال النهاردة (٤٦) ===== */
(function(){
  var $ = function(id){ return document.getElementById(id); };
  var MON = ['يناير','فبراير','مارس','ابريل','مايو','يونيو','يوليو','اغسطس','سبتمبر','اكتوبر','نوفمبر','ديسمبر'];
  function arDate(d){ return d.getDate() + ' ' + MON[d.getMonth()] + ' ' + d.getFullYear(); }
  function build(){
    var s = $('qArchive');
    if(s) return s;
    s = document.createElement('div');
    s.className = 'sheet'; s.id = 'qArchive'; s.hidden = true;
    s.innerHTML = '<div class="sheet-head"><b>أرشيف سؤال النهاردة</b>' +
      '<button class="sheet-x" type="button" data-close="1">✕</button></div>' +
      '<div class="pm-body" id="qArcBody"></div>';
    document.body.appendChild(s);
    s.addEventListener('click', function(e){ if(e.target.closest('[data-close]')) s.hidden = true; });
    return s;
  }
  function fill(){
    var body = $('qArcBody');
    if(!body) return 0;
    var list = (typeof DAILY_Q !== 'undefined') ? DAILY_Q : [];
    var base = (typeof dayIndex === 'function') ? dayIndex() : 0;
    if(!list.length) return 0;
    var html = '', n = 0;
    for(var k = 0; k < 14; k++){
      var idx = base - k;
      if(idx < 0) break;
      var q = list[idx % list.length];
      var d = new Date();
      d.setDate(d.getDate() - k);
      var done = (typeof posts !== 'undefined') && posts.some(function(p){
        return p.body && p.body.indexOf(q) >= 0 && new Date(p.created_at).toDateString() === d.toDateString();
      });
      html += '<div class="qarc-row"><span class="qarc-d">' + arDate(d) + '</span>' +
        '<span class="qarc-q">' + q + '</span>' +
        '<span class="qarc-s">' + (done ? 'اتجاوب ✓' : 'لسه') + '</span></div>';
      n++;
    }
    body.innerHTML = html;
    return n;
  }
  window.__qArchive = fill;
  function btn(){
    var row = $('qdayRow');
    if(!row || $('qArcBtn')) return;
    var b = document.createElement('button');
    b.id = 'qArcBtn'; b.type = 'button'; b.className = 'qarc-btn'; b.textContent = 'أرشيف';
    b.addEventListener('click', function(){ var s = build(); fill(); s.hidden = false; });
    row.appendChild(b);
  }
  setTimeout(btn, 3000);
  /* سؤال النهاردة بيتعاد رسمه كتير — زرار الأرشيف لازم يرجع مع كل رسمة (٤٦) */
  if(window.MutationObserver){
    var _row = $('qdayRow');
    if(_row) new MutationObserver(function(){ btn(); }).observe(_row, { childList:true });
  }
  setTimeout(btn, 8000);
})();

/* ===== دفعة ٢٢: كارت المناسبات (٥٠) — من غير أي تاريخ افتراضي ===== */
(function(){
  var $ = function(id){ return document.getElementById(id); };
  var KEY = 'm_occ';
  function read(){
    try{ return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; }catch(e){ return {}; }
  }
  function write(o){ localStorage.setItem(KEY, JSON.stringify(o)); }
  function todayKey(){ var d = new Date(); return (d.getMonth() + 1) + '-' + d.getDate(); }
  function md(iso){ if(!iso) return ''; var p = String(iso).split('-'); return (+p[1]) + '-' + (+p[2]); }

  var CARDS = {
    birthday_me: { t:'كل سنة وإنت طيب ❤', s:'النهاردة عيد ميلادك' },
    birthday_her: { t:'كل سنة وانتي طيبة ❤', s:'النهاردة عيد ميلاد منة' },
    first_day: { t:'ذكرى أول يوم ❤', s:'النهاردة ذكرى أول يوم لينا' }
  };

  function paint(){
    var occ = read();
    var feed = $('feed');
    var old = $('occCard');
    if(old) old.remove();
    if(!feed) return 0;
    var hit = null;
    Object.keys(CARDS).forEach(function(k){
      if(!hit && occ[k] && md(occ[k]) === todayKey()) hit = k;
    });
    if(!hit) return 0;
    var c = document.createElement('div');
    c.className = 'card occ-card'; c.id = 'occCard';
    c.innerHTML = '<div class="occ-emoji">🎉</div><b>' + CARDS[hit].t + '</b><span>' + CARDS[hit].s + '</span>' +
      '<div class="occ-conf">' + '<i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i>' + '</div>';
    feed.insertBefore(c, feed.firstChild);
    return 1;
  }
  window.__occ = { get: read, set: function(o){ write(o); return paint(); }, paint: paint };

  /* حقول الضبط — بدون أي قيمة افتراضية */
  function fields(){
    var box = $('dispBox');
    if(!box || $('occBox')) return;
    var occ = read();
    var d = document.createElement('div');
    d.className = 'occ-set'; d.id = 'occBox';
    d.innerHTML = '<h4>تواريخ المناسبات</h4>' +
      '<label>عيد ميلادي<input type="date" id="occMe" value="' + (occ.birthday_me || '') + '"></label>' +
      '<label>عيد ميلاد منة<input type="date" id="occHer" value="' + (occ.birthday_her || '') + '"></label>' +
      '<label>أول يوم لينا<input type="date" id="occFirst" value="' + (occ.first_day || '') + '"></label>';
    box.appendChild(d);
    d.addEventListener('change', function(){
      write({ birthday_me: $('occMe').value, birthday_her: $('occHer').value, first_day: $('occFirst').value });
      paint();
    });
  }
  setTimeout(function(){ paint(); }, 2600);
  setTimeout(fields, 3200);
  setTimeout(function(){
    var f = $('feed');
    if(f && window.MutationObserver){
      new MutationObserver(function(){ if(!$('occCard')) { clearTimeout(f._oc); f._oc = setTimeout(paint, 400); } }).observe(f, { childList:true });
    }
  }, 3000);
})();

/* ===== دفعة ٢٣: نتايج الألعاب (١٢٢) · إحصائيات البروفايل (١٣٥) · كأس الفايز (٢٨٧) · تذكير الماتش الواقف (١٥٢) ===== */
(function(){
  var $ = function(id){ return document.getElementById(id); };
  var T = [
    { k:'chess', t:'chess_games', name:'شطرنج', a:'white', b:'black', wa:'', wb:'' },
    { k:'xo',    t:'xo_games',    name:'إكس أو', a:'x_player', b:'o_player', wa:'wins_x', wb:'wins_o' },
    { k:'c4',    t:'c4_games',    name:'الأربعة', a:'p1', b:'p2', wa:'wins_p1', wb:'wins_p2' },
    { k:'dm',    t:null,          name:'الداما', a:'p1', b:'p2', wa:'wins_p1', wb:'wins_p2' },
    { k:'dom',   t:'dom_games',   name:'الدومنة', a:'p1', b:'p2', wa:'wins_p1', wb:'wins_p2' },
    { k:'bg',    t:'bg_games',    name:'الطاولة', a:'p1', b:'p2', wa:'wins_p1', wb:'wins_p2' },
    { k:'ot',    t:'ot_games',    name:'أوتيلو', a:'p1', b:'p2', wa:'wins_p1', wb:'wins_p2' }
  ];
  var STATS = null;
  var ar = function(s){ return String(s).replace(/[0-9]/g, function(d){ return '٠١٢٣٤٥٦٧٨٩'[+d]; }); };

  async function load(){
    var out = [];
    for(var i = 0; i < T.length; i++){
      var g = T[i];
      if(!g.t){ out.push({ g:g, row:null }); continue; }
      try{
        var r = await sb.from(g.t).select('*').order('updated_at', { ascending:false }).limit(1);
        out.push({ g:g, row: (r.data && r.data[0]) ? r.data[0] : null });
      }catch(e){ out.push({ g:g, row:null }); }
    }
    STATS = out;
    return out;
  }
  function wins(entry){
    var g = entry.g, r = entry.row;
    if(!r) return null;
    if(!g.wa) return { a:null, b:null };
    return { a: +r[g.wa] || 0, b: +r[g.wb] || 0 };
  }

  /* ١٢٢: سجل النتايج في تاب الألعاب */
  function results(){
    var panel = $('gamesPanel');
    if(!panel || $('gResults')) return;
    var card = document.createElement('div');
    card.className = 'card g-results'; card.id = 'gResults';
    card.innerHTML = '<b class="g-results-h">سجل النتايج</b><div class="g-results-body" id="gResultsBody">بحسب…</div>';
    panel.insertBefore(card, panel.querySelector('.glist') || panel.firstChild);
  }
  function paintResults(){
    var body = $('gResultsBody');
    if(!body || !STATS) return 0;
    var rows = '';
    STATS.forEach(function(e){
      var w = wins(e);
      var score = (!w || w.a === null) ? '—' : (ar(w.a) + ' — ' + ar(w.b));
      var lead = (w && w.a !== null) ? (w.a > w.b ? 'a' : (w.b > w.a ? 'b' : '')) : '';
      rows += '<div class="g-res-row"><span class="g-res-n">' + e.g.name + '</span>' +
        '<span class="g-res-s">' + score + '</span>' +
        '<span class="g-res-c">' + (lead ? '🏆' : '') + '</span></div>';
    });
    body.innerHTML = rows;
    return STATS.length;
  }

  /* ١٣٥: إحصائيات في البروفايل */
  function profileStats(){
    var card = document.querySelector('.prof-card');
    if(!card || $('profStats')) return;
    var d = document.createElement('div');
    d.className = 'prof-stats'; d.id = 'profStats';
    d.innerHTML = '<h4>إحصائيات الألعاب</h4><div id="profStatsBody">بحسب…</div>';
    card.appendChild(d);
  }
  function paintProfile(){
    var body = $('profStatsBody');
    if(!body || !STATS) return 0;
    var rows = '', played = 0;
    STATS.forEach(function(e){
      var w = wins(e);
      if(!w || w.a === null) return;
      var total = w.a + w.b;
      if(!total) return;
      played++;
      var pct = Math.round((Math.max(w.a, w.b) / total) * 100);
      rows += '<div class="pst-row"><span>' + e.g.name + '</span><span>' + ar(total) + ' ماتش</span><span>أعلى نسبة ' + ar(pct) + '٪</span></div>';
    });
    body.innerHTML = rows || '<div class="pst-row"><span>لسه مفيش ماتشات خلصت</span></div>';
    return played;
  }

  /* ٢٨٧: كأس جانب الفايز في سطر اللاعبين */
  function cups(){
    if(!STATS) return 0;
    var n = 0;
    STATS.forEach(function(e){
      var w = wins(e);
      if(!w || w.a === null || w.a === w.b) return;
      var panel = { chess:'chessPanel', xo:'xoPanel', c4:'c4Panel', dm:'dmPanel', dom:'domPanel', bg:'bgPanel', ot:'otPanel' }[e.g.k];
      var p = panel ? $(panel) : null;
      if(!p) return;
      var row = p.querySelector('.gplayers');
      if(!row || row.querySelector('.gp-cup')) return;
      var gps = row.querySelectorAll('.gp');
      var idx = w.a > w.b ? 0 : 1;
      if(!gps[idx]) return;
      var c = document.createElement('span');
      c.className = 'gp-cup'; c.textContent = '🏆';
      gps[idx].appendChild(c);
      n++;
    });
    return n;
  }

  /* ١٥٢: تذكير لطيف لو الماتش واقف ٣ أيام */
  function idle(){
    var panel = $('gamesPanel');
    if(!panel || !STATS || $('gIdle')) return 0;
    var oldest = 0, name = '';
    STATS.forEach(function(e){
      if(!e.row || !e.row.updated_at) return;
      if(e.row.status !== 'active') return;
      var d = (Date.now() - new Date(e.row.updated_at).getTime()) / 86400000;
      if(d >= 3 && d > oldest){ oldest = d; name = e.g.name; }
    });
    if(!oldest) return 0;
    var line = document.createElement('div');
    line.className = 'g-idle'; line.id = 'gIdle';
    line.textContent = 'ماتش ' + name + ' واقف من ' + ar(Math.round(oldest)) + ' يوم — تكمّلوه؟';
    var head = panel.querySelector('.ghead, h2');
    if(head && head.parentNode === panel) panel.insertBefore(line, head.nextSibling);
    else panel.insertBefore(line, panel.firstChild);
    return 1;
  }

  window.__gamesStats = function(){ return { n: STATS ? STATS.length : 0, rows: STATS }; };
  setTimeout(async function(){
    results(); profileStats();
    await load();
    paintResults(); paintProfile();
    if(window.paintPlayers) window.paintPlayers();
    setTimeout(cups, 600);
    idle();
  }, 3500);
  setTimeout(function(){
    if(window.paintPlayers) window.paintPlayers();
    cups();
  }, 6000);
})();

/* ===== دفعة ٢٤: صفحة إعدادات جامعة (٢٦) · شات اللعبة جنب اللوح (١٣٤) ===== */
(function(){
  var $ = function(id){ return document.getElementById(id); };

  /* ٢٦: مركز إعدادات واحد */
  var SECTIONS = [
    { k:'look',  t:'العرض وحجم الخط والتباين', go:function(){ var a=$('profAv'); if(a) a.click(); } },
    { k:'occ',   t:'تواريخ المناسبات',          go:function(){ var a=$('profAv'); if(a) a.click(); } },
    { k:'theme', t:'ثيم الشات والخلفية',        go:function(){ var g=$('chatGear'); if(g) g.click(); } },
    { k:'about', t:'عن الموقع',                 go:function(){ var a=$('aboutBtn'); if(a) a.click(); } },
    { k:'out',   t:'تسجيل الخروج',              go:function(){ var a=$('signOutBtn'); if(a) a.click(); } }
  ];
  function hub(){
    var s = $('settingsHub');
    if(s) return s;
    s = document.createElement('div');
    s.className = 'sheet'; s.id = 'settingsHub'; s.hidden = true;
    s.innerHTML = '<div class="sheet-head"><b>الإعدادات</b>' +
      '<button class="sheet-x" type="button" data-close="1">✕</button></div>' +
      '<div class="pm-body" id="setHubBody"></div>';
    document.body.appendChild(s);
    var body = s.querySelector('#setHubBody');
    SECTIONS.forEach(function(sec){
      var b = document.createElement('button');
      b.className = 'pm-btn set-row'; b.type = 'button'; b.setAttribute('data-set', sec.k);
      b.textContent = sec.t;
      b.addEventListener('click', function(){ s.hidden = true; sec.go(); });
      body.appendChild(b);
    });
    s.addEventListener('click', function(e){ if(e.target.closest('[data-close]')) s.hidden = true; });
    return s;
  }
  function gear(){
    var rail = document.querySelector('.tabs');
    if(!rail || $('setGear')) return;
    var b = document.createElement('button');
    b.className = 'tab tab-more'; b.id = 'setGear'; b.type = 'button';
    b.innerHTML = '<span>⚙ الإعدادات</span>';
    b.addEventListener('click', function(){ hub().hidden = false; });
    rail.appendChild(b);
  }
  setTimeout(gear, 2500);

  /* ١٣٤: شات اللعبة جنب اللوح */
  var PANELS = ['chessPanel','xoPanel','c4Panel','dmPanel','domPanel','bgPanel','otPanel'];
  function split(){
    var n = 0;
    PANELS.forEach(function(id){
      var p = $(id);
      if(!p) return;
      if(!p.classList.contains('g-split')){ p.classList.add('g-split'); n++; }
    });
    return n;
  }
  window.__split = split;
  split();
  setTimeout(split, 1200);
  setTimeout(split, 4000);
  document.addEventListener('click', function(e){
    if(e.target.closest && e.target.closest('#bnGames')) setTimeout(split, 300);
  }, true);
})();

/* ===== دفعة ٢٥: سجل الحركات (١٣٩) · بطل الأسبوع (١٤٤) · كونفيتي الفوز (١٤٨) ===== */
(function(){
  var $ = function(id){ return document.getElementById(id); };
  var ar = function(s){ return String(s).replace(/[0-9]/g, function(d){ return '٠١٢٣٤٥٦٧٨٩'[+d]; }); };
  var PANEL = { chess:'chessPanel', xo:'xoPanel', c4:'c4Panel', dm:'dmPanel', dom:'domPanel', bg:'bgPanel', ot:'otPanel' };
  var TABLES = { chess:'chess_games', xo:'xo_games', c4:'c4_games', dom:'dom_games', bg:'bg_games', ot:'ot_games' };
  var NAMES = { chess:'شطرنج', xo:'إكس أو', c4:'الأربعة', dm:'الداما', dom:'الدومنة', bg:'الطاولة', ot:'أوتيلو' };
  var DATA = {};

  function moveText(k, m){
    if(!m) return '';
    if(k === 'chess' && m.f && m.t) return m.f + ' → ' + m.t;
    if(typeof m === 'string') return m;
    if(m.from !== undefined && m.to !== undefined) return m.from + ' → ' + m.to;
    if(m.c !== undefined && m.r !== undefined) return 'ع' + ar(m.c) + ' · ص' + ar(m.r);
    if(m.sq !== undefined) return String(m.sq);
    return 'حركة';
  }

  async function load(){
    var keys = Object.keys(TABLES);
    for(var i = 0; i < keys.length; i++){
      var k = keys[i];
      try{
        var r = await sb.from(TABLES[k]).select('*').order('updated_at', { ascending:false }).limit(1);
        DATA[k] = (r.data && r.data[0]) ? r.data[0] : null;
      }catch(e){ DATA[k] = null; }
    }
    return DATA;
  }

  /* ١٣٩: سجل حركات قابل للطي */
  function moveLog(){
    var made = 0;
    Object.keys(PANEL).forEach(function(k){
      var p = $(PANEL[k]);
      if(!p || p.querySelector('.mlog')) return;
      var box = document.createElement('div');
      box.className = 'mlog'; box.id = 'mlog-' + k;
      box.innerHTML = '<button class="mlog-t" type="button" aria-expanded="false">الحركات <b data-mcount>٠</b> <span>▾</span></button>' +
        '<div class="mlog-b" hidden></div>';
      p.appendChild(box);
      box.querySelector('.mlog-t').addEventListener('click', function(){
        var b = box.querySelector('.mlog-b');
        b.hidden = !b.hidden;
        this.setAttribute('aria-expanded', b.hidden ? 'false' : 'true');
      });
      made++;
    });
    return made;
  }
  function paintMoves(){
    var n = 0;
    Object.keys(PANEL).forEach(function(k){
      var box = $('mlog-' + k);
      if(!box) return;
      var row = DATA[k];
      var mv = (row && Array.isArray(row.moves)) ? row.moves : [];
      box.querySelector('[data-mcount]').textContent = ar(mv.length);
      var body = box.querySelector('.mlog-b');
      if(!mv.length){ body.innerHTML = '<div class="mlog-e">لسه مفيش حركات في الماتش ده</div>'; return; }
      body.innerHTML = mv.slice(-12).map(function(m, i){
        return '<div class="mlog-r"><span>' + ar(mv.length - Math.min(12, mv.length) + i + 1) + '</span><span>' + moveText(k, m) + '</span></div>';
      }).join('');
      n++;
    });
    return n;
  }

  /* ١٤٤: بطل الأسبوع */
  function champion(){
    var panel = $('gamesPanel');
    if(!panel) return 0;
    var tally = {};
    Object.keys(DATA).forEach(function(k){
      var r = DATA[k];
      if(!r || !r.updated_at) return;
      if((Date.now() - new Date(r.updated_at).getTime()) > 7 * 86400000) return;
      var a = (r.wins_p1 !== undefined) ? +r.wins_p1 : (r.wins_x !== undefined ? +r.wins_x : null);
      var b = (r.wins_p2 !== undefined) ? +r.wins_p2 : (r.wins_o !== undefined ? +r.wins_o : null);
      if(a === null || b === null) return;
      tally.a = (tally.a || 0) + a;
      tally.b = (tally.b || 0) + b;
    });
    var old = $('gChamp');
    if(old) old.remove();
    var a = tally.a || 0, b = tally.b || 0;
    var who = (!a && !b) ? 'لسه محدش كسب' : (a === b ? 'متعادلين' : (a > b ? 'عبدالله' : 'منة'));
    var line = document.createElement('div');
    line.className = 'g-champ'; line.id = 'gChamp';
    line.innerHTML = '<span>🏆 بطل الأسبوع</span><b>' + who + '</b>' +
      ((!a && !b) ? '<i>الأسبوع ده</i>' : '<i>' + ar(Math.max(a, b)) + ' فوز</i>');
    var head = panel.querySelector('.ghead, h2');
    if(head && head.parentNode === panel) panel.insertBefore(line, head.nextSibling);
    else panel.insertBefore(line, panel.firstChild);
    return 1;
  }

  /* ١٤٨: كونفيتي الفوز — ٨٠٠ms */
  function confetti(){
    var host = $('confettiFx');
    if(!host){
      host = document.createElement('div');
      host.className = 'conf-fx'; host.id = 'confettiFx';
      document.body.appendChild(host);
    }
    if(window.__rm && window.__rm()) return 0;
    host.innerHTML = '';
    var n = 26;
    for(var i = 0; i < n; i++){
      var p = document.createElement('i');
      p.style.left = (Math.random() * 100).toFixed(1) + '%';
      p.style.animationDelay = (Math.random() * 0.25).toFixed(2) + 's';
      p.style.background = ['#f4c430','#dd6280','#8e7cc3','#5cc9a7'][i % 4];
      host.appendChild(p);
    }
    clearTimeout(host._t);
    host._t = setTimeout(function(){ host.innerHTML = ''; }, 820);
    return n;
  }
  window.__confetti = confetti;

  /* ١٤٨: الكونفيتي مع الفوز في أي لعبة — كان موجود ومحدش بيناديه غير كارت الـ١٠٠ يوم */
  try{
    var TSEL='.ch-turn,.xo-turn,.c4-turn,.dm-turn,.dom-turn,.bg-turn,.ot-turn';
    var wonIn={};
    function watchWin(panel){
      if(!panel || panel.__cw) return; panel.__cw=1;
      new MutationObserver(function(){
        var t=panel.querySelector(TSEL);
        var txt=t ? (t.textContent||'') : '';
        var isWin=/كسبت/.test(txt);
        if(isWin && !wonIn[panel.id]){ wonIn[panel.id]=1; confetti(); try{ if(window.__stopTurnTimer) window.__stopTurnTimer(); }catch(e){} }
        if(!isWin && wonIn[panel.id]) delete wonIn[panel.id];
      }).observe(panel,{childList:true,subtree:true,characterData:true});
    }
    ['chessPanel','xoPanel','c4Panel','dmPanel','domPanel','bgPanel','otPanel'].forEach(function(id){ watchWin(document.getElementById(id)); });
  }catch(e){}

  setTimeout(async function(){
    moveLog();
    await load();
    paintMoves();
    champion();
    setTimeout(function(){ moveLog(); paintMoves(); }, 4000);
    setTimeout(champion, 4500);
  }, 3800);
})();

/* ===== دفعة ٢٦: أنيميشن الزهر (١٣٨) · صوت الحركة (١٤١) · نفس الجهاز (١٣٦) ===== */
(function(){
  var $ = function(id){ return document.getElementById(id); };
  var RM = function(){ return !!(window.__rm && window.__rm()); };

  /* ١٤١: صوت حركة قصير من غير أي ملف — WebAudio */
  var ctx = null;
  function ac(){
    if(ctx) return ctx;
    var C = window.AudioContext || window.webkitAudioContext;
    if(!C) return null;
    try{ ctx = new C(); }catch(e){ ctx = null; }
    return ctx;
  }
  function sfx(kind){
    if(RM()) return 'muted';
    var c = ac();
    if(!c) return 'no-audio';
    if(c.state === 'suspended' && c.resume) c.resume();
    var t = c.currentTime;
    var o = c.createOscillator(), g = c.createGain();
    var f = kind === 'win' ? 660 : (kind === 'dice' ? 300 : 440);
    o.type = kind === 'win' ? 'triangle' : 'sine';
    o.frequency.setValueAtTime(f, t);
    if(kind === 'win') o.frequency.exponentialRampToValueAtTime(f * 1.5, t + 0.18);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.09, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
    o.connect(g); g.connect(c.destination);
    o.start(t); o.stop(t + 0.24);
    return 'played';
  }
  window.__sfx = sfx;
  document.addEventListener('click', function(e){
    var t = e.target.closest ? e.target.closest('#bgRoll, [data-roll], .xo-sq, .c4-cell, .sq') : null;
    if(!t) return;
    var kind = (t.id === 'bgRoll' || t.hasAttribute('data-roll')) ? 'dice' : 'move';
    sfx(kind);
    /* ١٤٢: اهتزاز خفيف مع نفس الحركة — إحساس لمسي إن النقلة حصلت */
    try{ if(navigator.vibrate) navigator.vibrate(kind === 'dice' ? 18 : 12); }catch(_e){}
  }, true);

  /* ١٣٨: تحريك الزهر */
  function diceEl(){
    var p = $('bgPanel');
    if(!p) return null;
    return p.querySelector('.dice, .bg-dice, #bgDice') || $('bgRoll');
  }
  function diceFx(){
    var el = diceEl();
    if(!el) return 0;
    if(RM()) return 0;
    el.classList.remove('dice-roll');
    void el.offsetWidth;
    el.classList.add('dice-roll');
    setTimeout(function(){ el.classList.remove('dice-roll'); }, 620);
    return 1;
  }
  window.__diceFx = diceFx;
  document.addEventListener('click', function(e){
    var t = e.target.closest ? e.target.closest('#bgRoll, [data-roll]') : null;
    if(t) setTimeout(diceFx, 40);
  }, true);

  /* ١٣٦: وضع «على نفس الجهاز» */
  function sameDevice(){
    var box = $('dispBox');
    if(!box || $('sdBox')) return;
    var on = localStorage.getItem('m_samedevice') === '1';
    var d = document.createElement('div');
    d.className = 'sd-box'; d.id = 'sdBox';
    d.innerHTML = '<button class="disp-btn" id="sdBtn" type="button">لعب على نفس الجهاز: ' + (on ? 'مفتوح' : 'مقفول') + '</button>' +
      '<p class="sd-note" id="sdNote">' + (on ? 'الدور بيتبدّل بين اللاعبين على نفس الشاشة.' : 'كل واحد بيلعب من حسابه.') + '</p>';
    box.appendChild(d);
    $('sdBtn').addEventListener('click', function(){
      on = !on;
      localStorage.setItem('m_samedevice', on ? '1' : '0');
      $('sdBtn').textContent = 'لعب على نفس الجهاز: ' + (on ? 'مفتوح' : 'مقفول');
      $('sdNote').textContent = on ? 'الدور بيتبدّل بين اللاعبين على نفس الشاشة.' : 'كل واحد بيلعب من حسابه.';
      document.documentElement.setAttribute('data-samedevice', on ? '1' : '0');
    });
    if(on) document.documentElement.setAttribute('data-samedevice', '1');
  }
  setTimeout(sameDevice, 4000);
  setTimeout(sameDevice, 9000);
})();

/* ===== دفعة ٢٧: عنوان المناسبة (٢٩٩) · ثيم المناسبة (٢٨٤) · ١٠٠ يوم (٢٨١) · مدد الفيديو (٨٤) ===== */
(function(){
  var $ = function(id){ return document.getElementById(id); };
  var ar = function(s){ return String(s).replace(/[0-9]/g, function(d){ return '٠١٢٣٤٥٦٧٨٩'[+d]; }); };
  function occ(){ try{ return JSON.parse(localStorage.getItem('m_occ') || '{}') || {}; }catch(e){ return {}; } }
  function md(iso){ if(!iso) return ''; var p = String(iso).split('-'); return (+p[1]) + '-' + (+p[2]); }
  function todayMd(){ var d = new Date(); return (d.getMonth() + 1) + '-' + d.getDate(); }
  function isOccasion(){
    var o = occ();
    return !!(o.birthday_me && md(o.birthday_me) === todayMd()) ||
           !!(o.birthday_her && md(o.birthday_her) === todayMd()) ||
           !!(o.first_day && md(o.first_day) === todayMd());
  }

  /* ٢٩٩: اسم التاب يتغيّر في المناسبات */
  function title(){
    var base = 'ذكرياتنا';
    document.title = isOccasion() ? base + ' ❤' : base;
    return document.title;
  }
  window.__occTitle = title;
  setTimeout(title, 1500);
  setInterval(title, 60000);

  /* ٢٨٤: ثيم الشات مع المناسبة */
  function theme(){
    var box = document.querySelector('.chat-box');
    if(!box) return 0;
    var on = isOccasion();
    box.classList.toggle('occ-theme', on);
    return on ? 1 : 0;
  }
  window.__occTheme = theme;
  setTimeout(theme, 2200);
  setTimeout(theme, 7000);

  /* ٢٨١: احتفال كل ١٠٠ يوم */
  function hundred(){
    var o = occ();
    if(!o.first_day) return 0;
    var d0 = new Date(o.first_day + 'T00:00:00');
    if(isNaN(d0.getTime())) return 0;
    var days = Math.floor((Date.now() - d0.getTime()) / 86400000);
    var feed = $('feed');
    if(!feed || days <= 0 || days % 100 !== 0) return 0;
    var old = $('hundredCard'); if(old) old.remove();
    var c = document.createElement('div');
    c.className = 'card hundred-card'; c.id = 'hundredCard';
    c.innerHTML = '<b>' + ar(days) + ' يوم مع بعض 🎉</b><span>كل يوم أحلى من اللي قبله</span>';
    feed.insertBefore(c, feed.firstChild);
    if(window.__confetti) window.__confetti();
    return days;
  }
  window.__hundred = hundred;
  setTimeout(hundred, 3000);
  setTimeout(hundred, 8000);

  /* ٨٤: أزرار مدة الفيديو */
  function durChips(){
    var ta = $('cmpText');
    if(!ta || $('vdurRow')) return;
    var bar = $('cmpFmt');
    var row = document.createElement('div');
    row.className = 'vdur-row'; row.id = 'vdurRow';
    row.innerHTML = '<span>مدة الفيديو</span>' +
      '<button type="button" data-vdur="15">١٥ ث</button>' +
      '<button type="button" data-vdur="30">٣٠ ث</button>' +
      '<button type="button" data-vdur="60">٦٠ ث</button>';
    if(bar && bar.parentNode) bar.parentNode.insertBefore(row, bar.nextSibling);
    else ta.parentNode.insertBefore(row, ta);
    row.addEventListener('click', function(e){
      var b = e.target.closest('[data-vdur]');
      if(!b) return;
      [].forEach.call(row.querySelectorAll('[data-vdur]'), function(x){ x.classList.toggle('on', x === b); });
      localStorage.setItem('m_vdur', b.getAttribute('data-vdur'));
    });
    var saved = localStorage.getItem('m_vdur');
    if(saved){
      var s = row.querySelector('[data-vdur="' + saved + '"]');
      if(s) s.classList.add('on');
    }
  }
  setTimeout(durChips, 1800);
  setTimeout(durChips, 6000);
})();

/* ===== دفعة ٢٨: بوستر الفيديو (٦٦) · رسالة فشل الرفع (٢٤٨) ===== */
(function(){
  var $ = function(id){ return document.getElementById(id); };

  /* ٦٦: بوستر من أول فريم، وبديل بتدرّج لو المتصفح رفض */
  function fallbackPoster(){
    var svg = '<svg xmlns="http://www.w3.org/2000/svg" width="320" height="200">' +
      '<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">' +
      '<stop offset="0" stop-color="#3a2b31"/><stop offset="1" stop-color="#1d1719"/></linearGradient></defs>' +
      '<rect width="320" height="200" fill="url(#g)"/>' +
      '<circle cx="160" cy="100" r="26" fill="rgba(255,255,255,.85)"/>' +
      '<path d="M152 88l22 12-22 12z" fill="#1d1719"/></svg>';
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  }
  function posterFor(v){
    if(!v || v.getAttribute('poster')) return false;
    var fb = fallbackPoster();
    try{
      if(v.videoWidth && v.videoHeight){
        var c = document.createElement('canvas');
        c.width = v.videoWidth; c.height = v.videoHeight;
        c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
        var d = c.toDataURL('image/jpeg', 0.7);
        if(d && d.length > 2000){ v.setAttribute('poster', d); return true; }
      }
    }catch(e){}
    v.setAttribute('poster', fb);
    return true;
  }
  function posters(){
    var n = 0;
    [].forEach.call(document.querySelectorAll('video'), function(v){
      if(v.getAttribute('poster')) return;
      v.crossOrigin = 'anonymous';
      if(v.readyState >= 2){ if(posterFor(v)) n++; }
      else v.addEventListener('loadeddata', function(){ posterFor(v); }, { once:true });
      if(!v.getAttribute('poster')) { v.setAttribute('poster', fallbackPoster()); n++; }
    });
    return n;
  }
  window.__posters = posters;
  setTimeout(posters, 3000);
  setTimeout(posters, 9000);
  setTimeout(function(){
    var f = $('feed');
    if(f && window.MutationObserver){
      new MutationObserver(function(){ clearTimeout(f._po); f._po = setTimeout(posters, 600); }).observe(f, { childList:true });
    }
  }, 2500);

  /* ٢٤٨: رسالة فشل الرفع بالسبب الحقيقي */
  function uploadError(msg){
    var old = $('uplErr'); if(old) old.remove();
    var d = document.createElement('div');
    d.className = 'upl-err'; d.id = 'uplErr';
    d.innerHTML = '<b>الرفع ماحصلش</b><span>' + (msg || 'سبب غير معروف') + '</span>' +
      '<button type="button" id="uplErrX">تمام</button>';
    document.body.appendChild(d);
    d.querySelector('#uplErrX').addEventListener('click', function(){ d.remove(); });
    setTimeout(function(){ if(d.parentNode) d.remove(); }, 8000);
    return 1;
  }
  window.__uploadError = uploadError;
  try{
    if(typeof sb !== 'undefined' && sb && sb.storage){
      var origFrom = sb.storage.from.bind(sb.storage);
      sb.storage.from = function(bucket){
        var api = origFrom(bucket);
        if(api && api.upload && !api._wrapped){
          var up = api.upload.bind(api);
          api.upload = async function(path, file, opts){
            try{
              var r = await up(path, file, opts);
              if(r && r.error) uploadError(r.error.message || 'السيرفر رفض الملف');
              return r;
            }catch(e){
              uploadError((e && e.message) || 'الشبكة قطعت الرفع');
              throw e;
            }
          };
          api._wrapped = true;
        }
        return api;
      };
    }
  }catch(e){}
})();

/* ===== دفعة ٢٩: رفع سريع (٤٨) · ترتيب الصور (٧٦) · تاريخ على الصور (٨٥) · مسح عندي (٩٧) · كارت اللينك (١١٧) · اقتباس متعدد (١١٩) · جلسة انتهت (٢٥٦) · ذكرى الصبح (٢٩٧) ===== */
(function(){
  var D = document;
  function $(id){ return D.getElementById(id); }
  function q(s,r){ return (r||D).querySelector(s); }
  function qa(s,r){ return Array.prototype.slice.call((r||D).querySelectorAll(s)); }
  function ar(n){ return String(n).replace(/[0-9]/g, function(d){ return '٠١٢٣٤٥٦٧٨٩'[+d]; }); }
  function lsGet(k){ try{ return localStorage.getItem(k); }catch(e){ return null; } }
  function lsSet(k,v){ try{ localStorage.setItem(k,v); }catch(e){} }
  function dkey(d){ d = d || new Date(); return d.getFullYear()+'-'+(d.getMonth()+1)+'-'+d.getDate(); }

  /* ---------- توست ---------- */
  var toastEl = null, toastTimer = 0;
  function toast(msg, act){
    if(!toastEl){ toastEl = D.createElement('div'); toastEl.className = 'm-toast'; toastEl.setAttribute('role','status'); D.body.appendChild(toastEl); }
    toastEl.innerHTML = '';
    var t = D.createElement('span'); t.textContent = msg; toastEl.appendChild(t);
    if(act){
      var b = D.createElement('button'); b.type = 'button'; b.textContent = act.label;
      b.addEventListener('click', function(){ toastEl.classList.remove('on'); act.fn(); });
      toastEl.appendChild(b);
    }
    toastEl.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function(){ toastEl.classList.remove('on'); }, act ? 6500 : 3200);
  }

  /* ---------- ٨٥: علامة مائية اختيارية بالتاريخ ---------- */
  function wmOn(){ return lsGet('m_wm') === '1'; }
  function stampText(){
    var d = new Date();
    var M = ['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];
    return ar(d.getDate()) + ' ' + M[d.getMonth()] + ' ' + ar(d.getFullYear());
  }
  async function stamp(blob){
    try{
      var bmp = await createImageBitmap(blob);
      var c = D.createElement('canvas'); c.width = bmp.width; c.height = bmp.height;
      var ctx = c.getContext('2d');
      ctx.drawImage(bmp, 0, 0);
      var fs = Math.max(13, Math.round(c.width * 0.026));
      var pad = Math.round(fs * 0.8);
      ctx.font = '600 ' + fs + 'px system-ui,-apple-system,"Segoe UI",sans-serif';
      ctx.textAlign = 'right'; ctx.textBaseline = 'bottom';
      var t = stampText();
      ctx.fillStyle = 'rgba(0,0,0,.38)';
      ctx.fillText(t, c.width - pad, c.height - pad + 1);
      ctx.fillStyle = 'rgba(255,255,255,.92)';
      ctx.fillText(t, c.width - pad, c.height - pad);
      var out = await new Promise(function(res){ c.toBlob(function(b){ res(b || blob); }, 'image/jpeg', 0.86); });
      return out || blob;
    }catch(e){ return blob; }
  }
  var _imageBlob = imageBlob;
  imageBlob = async function(it){
    var b = await _imageBlob(it);
    if(wmOn()) b = await stamp(b);
    return b;
  };
  function buildWm(){
    var acts = q('.cmp-actions');
    if(!acts || q('#wmChk')) return;
    var lab = D.createElement('label'); lab.className = 'wm-lab'; lab.id = 'wmChk';
    var cb = D.createElement('input'); cb.type = 'checkbox'; cb.checked = wmOn();
    cb.addEventListener('change', function(){ lsSet('m_wm', cb.checked ? '1' : '0'); });
    lab.appendChild(cb);
    lab.appendChild(D.createTextNode(' تاريخ على الصور'));
    acts.appendChild(lab);
  }

  /* ---------- ٤٨: ارفع ذكرى من الحيط مباشرة ---------- */
  var quBtn = null, quIn = null;
  function buildQuick(){
    var sort = q('.feed-sort');
    if(!sort || q('#quickUp')) return;
    quBtn = D.createElement('button');
    quBtn.id = 'quickUp'; quBtn.type = 'button'; quBtn.className = 'quickup';
    quBtn.textContent = '⬆ ارفع ذكرى';
    quIn = D.createElement('input');
    quIn.type = 'file'; quIn.accept = 'image/*,video/*'; quIn.multiple = true; quIn.hidden = true;
    quBtn.addEventListener('click', function(){ quIn.value = ''; quIn.click(); });
    quIn.addEventListener('change', function(){ quickUpload(Array.prototype.slice.call(quIn.files || [])); });
    sort.insertBefore(quIn, sort.firstChild); sort.insertBefore(quBtn, sort.firstChild);
  }
  async function quickUpload(files){
    files = files.filter(Boolean);
    if(!files.length) return;
    if(!me){ toast('سجّل الدخول الأول'); return; }
    quBtn.disabled = true; quBtn.textContent = 'برفع…';
    var made = null;
    try{
      var r = await sb.from('posts').insert({ author:me, body:'' }).select().maybeSingle();
      if(r.error) throw r.error;
      made = r.data;
      if(!made || !made.id) throw new Error('مفيش رد من السيرفر');
      var pos = 0;
      for(var i = 0; i < files.length; i++){
        var f = files[i];
        quBtn.textContent = 'برفع ' + ar(i+1) + '/' + ar(files.length) + '…';
        var kind = /^video\//.test(f.type || '') ? 'video' : 'image';
        var key, blob = null;
        if(kind === 'video'){
          key = 'm/' + crypto.randomUUID() + '.' + extOf(f);
          var vu = await signUrl('put', key);
          await putBlob(vu, f, f.type || 'video/mp4');
        } else {
          blob = await compressImage(f);
          if(wmOn()) blob = await stamp(blob);
          key = 'm/' + crypto.randomUUID() + '.jpg';
          var iu = await signUrl('put', key);
          await putBlob(iu, blob, 'image/jpeg');
        }
        var pr = await sb.from('post_images').insert({ post_id:made.id, path:key, position:pos++ }).select().maybeSingle();
        if(pr.error) throw pr.error;
        if(pr.data) postImages.push(pr.data);
        signedCache[key] = URL.createObjectURL(blob || f);
      }
      posts.unshift(made);
      renderFeed();
      toast('اترفعت ' + ar(files.length) + ' ذكرى ✓', { label:'تراجع', fn:function(){ undoQuick(made); } });
    }catch(e){
      try{ console.error('quick upload', e); }catch(_e){}
      if(made && made.id){ try{ await sb.from('posts').delete().eq('id', made.id); }catch(_e){} }
      toast('الرفع فشل: ' + ((e && (e.message || e.hint)) || 'سبب غير معروف'));
    }
    quBtn.disabled = false; quBtn.textContent = '⬆ ارفع ذكرى';
  }
  async function undoQuick(p){
    try{
      await sb.from('post_images').delete().eq('post_id', p.id);
      await sb.from('posts').delete().eq('id', p.id);
      posts = posts.filter(function(x){ return x.id !== p.id; });
      renderFeed(); toast('اتشالت');
    }catch(e){ toast('مش قدرت أشيلها'); }
  }

  /* ---------- ٧٦: ترتيب الصور بالسحب قبل النشر ---------- */
  function wireReorder(){
    var g = $('cmpGrid');
    if(!g || g.dataset.rw) return;
    g.dataset.rw = '1';
    var hold = 0, from = -1, active = false;
    g.addEventListener('pointerdown', function(e){
      var it = e.target.closest ? e.target.closest('.cmp-item') : null;
      if(!it || (e.target.closest && e.target.closest('button'))) return;
      from = qa('.cmp-item', g).indexOf(it);
      clearTimeout(hold);
      hold = setTimeout(function(){
        if(from < 0) return;
        active = true; it.classList.add('drag');
        try{ if(navigator.vibrate) navigator.vibrate(12); }catch(_e){}
      }, 280);
    });
    g.addEventListener('pointermove', function(e){
      if(!active) return;
      if(e.cancelable) e.preventDefault();
      var el = D.elementFromPoint(e.clientX, e.clientY);
      var over = el && el.closest ? el.closest('.cmp-item') : null;
      if(!over) return;
      var to = qa('.cmp-item', g).indexOf(over);
      if(to < 0 || from < 0 || to === from) return;
      var tmp = cmpMedia[from]; cmpMedia[from] = cmpMedia[to]; cmpMedia[to] = tmp;
      from = to;
      renderCmpGrid();
      var items = qa('.cmp-item', g);
      if(items[to]) items[to].classList.add('drag');
    }, { passive:false });
    function end(){
      clearTimeout(hold);
      if(active){
        active = false;
        qa('.cmp-item', g).forEach(function(x){ x.classList.remove('drag'); });
        renderCmpGrid();
        toast('الترتيب اتغيّر');
      }
      from = -1;
    }
    g.addEventListener('pointerup', end);
    g.addEventListener('pointercancel', end);
  }

  /* ---------- ٩٧: مسح رسالة عندي أنا بس ---------- */
  function hiddenIds(){ try{ return JSON.parse(localStorage.getItem('m_hidemsg') || '[]'); }catch(e){ return []; } }
  function hideMsg(id){
    var h = hiddenIds();
    if(h.indexOf(id) < 0) h.push(id);
    lsSet('m_hidemsg', JSON.stringify(h));
    var el = q('.msg[data-msg="' + id + '"]');
    if(el) el.remove();
    toast('اتمسحت عندك — منة لسه شايفاها');
  }
  function applyHidden(root){
    var h = hiddenIds();
    if(!h.length) return;
    h.forEach(function(id){ var el = q('.msg[data-msg="' + id + '"]', root); if(el) el.remove(); });
  }

  /* ---------- ١١٧: معاينة اللينكات ككارت ---------- */
  var URLRE = /(https?:\/\/[^\s<>"']+)/i;
  function ownText(m){
    var t = '';
    Array.prototype.slice.call(m.childNodes).forEach(function(n){
      if(n.nodeType === 3) t += n.nodeValue + ' ';
      else if(n.nodeType === 1 && !/\.meta|\.mq|\.lk-card|\.lk-tx/.test('.' + (n.className || ''))) t += (n.textContent || '') + ' ';
    });
    return t;
  }
  function linkCards(root){
    qa('.msg', root).forEach(function(m){
      if(m.dataset.lk) return;
      m.dataset.lk = '1';
      var mm = (ownText(m) || '').match(URLRE);
      if(!mm) return;
      var url = mm[1].replace(/[.,،)\]]+$/, '');
      var host = '', path = '';
      try{ var u = new URL(url); host = u.hostname.replace(/^www\./, ''); path = decodeURIComponent(u.pathname).replace(/\/$/, ''); }catch(e){ return; }
      if(!host) return;
      var a = D.createElement('a');
      a.className = 'lk-card'; a.href = url; a.target = '_blank'; a.rel = 'noopener noreferrer';
      var ic = D.createElement('span'); ic.className = 'lk-ico'; ic.textContent = '🔗';
      var tx = D.createElement('span'); tx.className = 'lk-tx';
      var b = D.createElement('b'); b.textContent = host;
      var i2 = D.createElement('i'); i2.textContent = path.slice(0, 60) || 'افتح اللينك';
      tx.appendChild(b); tx.appendChild(i2);
      a.appendChild(ic); a.appendChild(tx);
      m.appendChild(a);
    });
  }

  /* ---------- ١١٩: اقتباس أكتر من رسالة ---------- */
  var qs = [];
  function paintQuoteBar(){
    var bar = $('mQuoteBar');
    if(!qs.length){ if(bar) bar.remove(); return; }
    if(!bar){
      bar = D.createElement('div'); bar.id = 'mQuoteBar'; bar.className = 'mq-bar';
      var inp = $('chatInput');
      var host = inp ? inp.parentNode : null;
      if(host && host.parentNode) host.parentNode.insertBefore(bar, host);
      else D.body.appendChild(bar);
    }
    bar.innerHTML = '<span>بتقتبس ' + ar(qs.length) + ' رسالة</span>';
    var x = D.createElement('button'); x.type = 'button'; x.textContent = '✕';
    x.addEventListener('click', function(){ qs = []; paintQuoteBar(); });
    bar.appendChild(x);
  }
  function addQuote(id){
    if(qs.indexOf(id) < 0) qs.push(id);
    if(qs.length > 3) qs.shift();
    paintQuoteBar();
    toast('اتضافت للاقتباس — اكتب ردك وابعته');
  }
  function quoteBlocks(root){
    qa('.msg', root).forEach(function(m){
      if(m.dataset.qb) return;
      m.dataset.qb = '1';
      var tn = null;
      Array.prototype.slice.call(m.childNodes).forEach(function(n){
        if(!tn && n.nodeType === 3 && n.nodeValue.indexOf('> ') === 0) tn = n;
      });
      if(!tn) return;
      var parts = tn.nodeValue.split('\n'), lines = [];
      while(parts.length && parts[0].indexOf('> ') === 0) lines.push(parts.shift().slice(2));
      if(!lines.length) return;
      var box = D.createElement('div'); box.className = 'mq';
      lines.forEach(function(l){ var d = D.createElement('div'); d.textContent = l; box.appendChild(d); });
      tn.nodeValue = parts.join('\n');
      m.insertBefore(box, tn);
      m.classList.add('has-quote');
    });
  }
  var _sendMsg = sendMsg;
  sendMsg = async function(){
    if(qs.length){
      var inp = $('chatInput');
      var lines = qs.map(function(id){
        var m = msgById(id);
        if(!m) return null;
        return '> ' + nameOf(m.sender) + ': ' + String(m.body || (m.image_path ? 'صورة' : '')).replace(/\n/g, ' ').slice(0, 80);
      }).filter(Boolean);
      if(lines.length){
        var _body = lines.join('\n') + (inp && inp.value.trim() ? '\n' + inp.value.trim() : '');
        qs = []; paintQuoteBar();
        if(inp) inp.value = '';
        return _sendMsg(_body);
      }
      qs = []; paintQuoteBar();
    }
    return _sendMsg.apply(null, arguments);
  };
  /* ١١٩: زرار الإرسال كان متربط بالنسخة القديمة قبل الاستبدال — نعيد ربطه بالنسخة اللي بتضيف الاقتباسات */
  try{
    var _cb = $('chatBtn');
    if(_cb){
      _cb.removeEventListener('click', _sendMsg);
      _cb.addEventListener('click', function(){ return sendMsg(); });
    }
  }catch(e){}

  /* ---------- قايمة الرسالة بالضغط المطوّل ---------- */
  function msgMenu(m, x, y){
    var id = m.getAttribute('data-msg');
    var old = $('mMsgMenu');
    if(old) old.remove();
    var menu = D.createElement('div');
    menu.id = 'mMsgMenu'; menu.className = 'm-msgmenu';
    var acts = [
      ['اقتبس في الرد', function(){ addQuote(id); }],
      ['انسخ النص', function(){
        /* ٩٦: كان بينسخ نص الصف كله (الساعة + «رد» + التفاعلات) — ننسخ نص الرسالة بس */
        var txt='';
        try{ var rec=msgById(id); if(rec && rec.body) txt=String(rec.body); }catch(e){}
        if(!txt){
          var b=m.querySelector('.mb,.bubble,.txt');
          txt=((b?b.textContent:m.textContent)||'').trim();
        }
        try{ navigator.clipboard.writeText(txt); toast('اتنسخ ✓'); }catch(e){ toast('مش قدرت أنسخ'); }
      }],
      ['امسح عندي', function(){ hideMsg(id); }]
    ];
    acts.forEach(function(a){
      var b = D.createElement('button');
      b.type = 'button'; b.textContent = a[0];
      b.addEventListener('click', function(){ menu.remove(); a[1](); });
      menu.appendChild(b);
    });
    D.body.appendChild(menu);
    var r = menu.getBoundingClientRect();
    menu.style.left = Math.max(8, Math.min(window.innerWidth - r.width - 8, x - r.width / 2)) + 'px';
    menu.style.top = Math.max(8, Math.min(window.innerHeight - r.height - 8, y)) + 'px';
    setTimeout(function(){
      var off = function(ev){
        if(!menu.contains(ev.target)){ menu.remove(); D.removeEventListener('pointerdown', off, true); }
      };
      D.addEventListener('pointerdown', off, true);
    }, 30);
  }
  function wireMsgMenu(){
    var body = $('chatBody');
    if(!body || body.dataset.mm) return;
    body.dataset.mm = '1';
    var t = 0, sx = 0, sy = 0, el = null;
    body.addEventListener('pointerdown', function(e){
      var m = e.target.closest ? e.target.closest('.msg') : null;
      if(!m) return;
      el = m; sx = e.clientX; sy = e.clientY;
      clearTimeout(t);
      t = setTimeout(function(){
        if(!el) return;
        msgMenu(el, sx, sy);
        try{ if(navigator.vibrate) navigator.vibrate(10); }catch(_e){}
      }, 480);
    }, true);
    body.addEventListener('pointermove', function(e){
      if(Math.abs(e.clientX - sx) > 12 || Math.abs(e.clientY - sy) > 12) clearTimeout(t);
    }, true);
    body.addEventListener('pointerup', function(){ clearTimeout(t); }, true);
    body.addEventListener('pointercancel', function(){ clearTimeout(t); }, true);
  }

  /* ---------- ٢٥٦: جلسة انتهت — تنبيه بدل صمت ---------- */
  function gateNotice(){
    var card = q('.gate-card');
    if(!card || q('#mGateNote')) return;
    var p = D.createElement('p');
    p.id = 'mGateNote'; p.className = 'gate-note';
    p.textContent = 'الجلسة انتهت — سجّل الدخول تاني وهترجع لنفس مكانك.';
    card.insertBefore(p, card.firstChild);
  }
  try{
    sb.auth.onAuthStateChange(function(ev){
      if(ev === 'SIGNED_OUT') gateNotice();
      if(ev === 'SIGNED_IN'){
        var n = $('mGateNote');
        if(n) n.remove();
        setTimeout(function(){ try{ renderFeed(); renderChat(); }catch(e){} }, 500);
      }
    });
  }catch(e){}

  /* ---------- ٢٩٧: كارت ذكرى النهاردة (الصبح بس، مرة في اليوم) ---------- */
  function morningCard(){
    var feed = $('feed');
    if(!feed) return;
    var now = new Date();
    if(now.getHours() >= 12){ var o = $('mMorning'); if(o) o.remove(); return; }
    if(lsGet('m_morning_day') === dkey(now)) return;
    var pool = [];
    posts.forEach(function(p){ pool.push({ at:new Date(p.created_at), html:postCard(p) }); });
    memories.forEach(function(m){ pool.push({ at:new Date(m.taken_on || m.created_at), html:memoryCard(m) }); });
    if(!pool.length) return;
    var same = pool.filter(function(x){
      return x.at.getDate() === now.getDate() && x.at.getMonth() === now.getMonth() && x.at.getFullYear() < now.getFullYear();
    });
    var pick = same.length ? same[0] : null;
    if(!pick){
      var older = pool.filter(function(x){ return (now - x.at) > 2 * 86400000; });
      if(!older.length) return;
      pick = older[Math.floor(Math.random() * older.length)];
    }
    var yrs = Math.max(0, now.getFullYear() - pick.at.getFullYear());
    var lbl = same.length ? ('ذكرى النهاردة — من ' + ar(yrs) + (yrs === 1 ? ' سنة' : ' سنين')) : 'ذكرى النهاردة';
    var box = D.createElement('div');
    box.id = 'mMorning'; box.className = 'card morning';
    box.innerHTML = '<div class="lbl">☀️ ' + esc(lbl) + '</div>' + String(pick.html).replace('class="card"', 'class="otd-inner"');
    feed.insertBefore(box, feed.firstChild);
    lsSet('m_morning_day', dkey(now));
  }

  /* ---------- تركيب ---------- */
  var _renderChat = renderChat;
  renderChat = function(){
    _renderChat.apply(null, arguments);
    var b = $('chatBody');
    if(!b) return;
    applyHidden(b); quoteBlocks(b); linkCards(b);
  };
  var _renderFeed = renderFeed;
  renderFeed = function(){
    _renderFeed.apply(null, arguments);
    morningCard();
  };
  function init(){
    buildQuick(); buildWm(); wireReorder(); wireMsgMenu();
    var f = $('feed');
    if(f && f.children.length) morningCard();
    var b = $('chatBody');
    if(b && b.children.length){ applyHidden(b); quoteBlocks(b); linkCards(b); }
  }
  D.addEventListener('DOMContentLoaded', init);
  setTimeout(init, 1200);
  setTimeout(init, 3200);
})();

/* ===== دفعة ٣٠: تثبيت بوست فوق الحيط (٣١) ===== */
(function(){
  var D = document;
  function $(id){ return D.getElementById(id); }
  function q(s,r){ return (r||D).querySelector(s); }
  function qa(s,r){ return Array.prototype.slice.call((r||D).querySelectorAll(s)); }
  function byId(id){ return posts.filter(function(p){ return p.id === id; })[0]; }

  function decorate(){
    var feed = $('feed');
    if(!feed) return;
    qa('.card[data-post]', feed).forEach(function(card){
      var id = card.getAttribute('data-post'), p = byId(id);
      if(!p) return;
      if(p.author === me && !card.querySelector('[data-pin]')){
        var bar = card.querySelector('.post-mine');
        if(!bar){
          bar = D.createElement('div'); bar.className = 'post-mine';
          var head = card.querySelector('.post-head');
          if(head) head.appendChild(bar);
        }
        var b = D.createElement('button');
        b.type = 'button'; b.setAttribute('data-pin', id);
        b.textContent = p.pinned_at ? 'شيل التثبيت' : 'ثبّت';
        b.addEventListener('click', function(){ togglePin(id); });
        bar.appendChild(b);
      }
      if(p.pinned_at && !card.querySelector('.pin-badge')){
        var s = D.createElement('div');
        s.className = 'pin-badge'; s.textContent = '📌 مثبّت فوق';
        card.insertBefore(s, card.firstChild);
      }
      card.classList.toggle('pinned', !!p.pinned_at);
    });
    var pinned = posts.filter(function(p){ return p.pinned_at; });
    if(pinned.length){
      var couple = q('#feed .card.couple');
      var anchor = couple ? couple.nextSibling : feed.firstChild;
      pinned.slice().sort(function(a,b){ return new Date(b.pinned_at) - new Date(a.pinned_at); }).forEach(function(p){
        var el = q('.card[data-post="' + p.id + '"]', feed);
        if(el) feed.insertBefore(el, anchor);
      });
    }
  }

  async function togglePin(id){
    var p = byId(id);
    if(!p) return;
    var old = p.pinned_at;
    var val = old ? null : new Date().toISOString();
    p.pinned_at = val;
    renderFeed();
    var r = await sb.from('posts').update({ pinned_at: val }).eq('id', id);
    if(r.error){
      p.pinned_at = old;
      renderFeed();
      try{ console.error('pin', r.error); }catch(e){}
      alert('مش قدرت أثبّت البوست — جرّب تاني');
    }
  }

  var _renderFeed = renderFeed;
  renderFeed = function(){
    _renderFeed.apply(null, arguments);
    decorate();
  };
  D.addEventListener('DOMContentLoaded', function(){ setTimeout(decorate, 1600); });
  setTimeout(decorate, 2600);
})();

/* ===== دفعة ٣١: أنواع تفاعل بدل القلب الواحد (٤٣) ===== */
(function(){
  var D = document;
  function $(id){ return D.getElementById(id); }
  function q(s,r){ return (r||D).querySelector(s); }
  function qa(s,r){ return Array.prototype.slice.call((r||D).querySelectorAll(s)); }
  var KINDS = [['heart','❤️'],['laugh','😂'],['love','🥹'],['sad','😢'],['wow','😮']];
  var KMAP = {}; KINDS.forEach(function(k){ KMAP[k[0]] = k[1]; });
  function kindOf(l){ return KMAP[l.kind] ? l.kind : 'heart'; }

  function countsText(pid){
    var ls = loves.filter(function(l){ return l.post_id === pid; });
    if(!ls.length) return '';
    var g = {};
    ls.forEach(function(l){ var k = kindOf(l); g[k] = (g[k] || 0) + 1; });
    var parts = [];
    KINDS.forEach(function(k){ if(g[k[0]]) parts.push(k[1] + ' ' + String(g[k[0]]).replace(/[0-9]/g, function(d){ return '٠١٢٣٤٥٦٧٨٩'[+d]; })); });
    return parts.join(' · ');
  }

  function decorate(){
    qa('.card[data-post]').forEach(function(card){
      var pid = card.getAttribute('data-post');
      var btn = card.querySelector('[data-love]');
      if(btn){
        var mine = loves.filter(function(l){ return l.post_id === pid && l.user_id === me; })[0];
        if(mine){
          var k = kindOf(mine);
          btn.textContent = KMAP[k] + ' ' + (k === 'heart' ? 'لاڤ' : 'تفاعلك');
          btn.classList.add('loved');
          btn.setAttribute('data-kind', k);
        } else {
          btn.textContent = '🤍 لاڤ';
          btn.removeAttribute('data-kind');
        }
      }
      var span = card.querySelector('.counts span');
      if(span){
        var t = countsText(pid);
        if(t) span.textContent = t;
      }
    });
  }

  async function setKind(pid, kind){
    var mine = loves.filter(function(l){ return l.post_id === pid && l.user_id === me; })[0];
    if(mine){
      var old = kindOf(mine);
      mine.kind = kind;
      renderFeed();
      var r = await sb.from('post_loves').update({ kind: kind }).eq('post_id', pid).eq('user_id', me);
      if(r.error){ mine.kind = old; renderFeed(); try{ console.error('reaction', r.error); }catch(e){} }
    } else {
      var row = { post_id: pid, user_id: me, kind: kind };
      loves.push(row);
      popLove = pid;
      renderFeed();
      var r2 = await sb.from('post_loves').insert(row);
      if(r2.error){ loves = loves.filter(function(l){ return l !== row; }); renderFeed(); }
    }
  }

  var picker = null;
  function closePicker(){ if(picker){ picker.remove(); picker = null; } }
  function openPicker(btn, pid){
    closePicker();
    var box = D.createElement('div');
    box.className = 'rx-pick';
    KINDS.forEach(function(k){
      var b = D.createElement('button');
      b.type = 'button'; b.textContent = k[1];
      b.setAttribute('aria-label', k[0]);
      b.addEventListener('click', function(ev){ ev.stopPropagation(); closePicker(); setKind(pid, k[0]); });
      box.appendChild(b);
    });
    D.body.appendChild(box);
    var r = btn.getBoundingClientRect();
    var w = box.getBoundingClientRect().width;
    box.style.left = Math.max(8, Math.min(window.innerWidth - w - 8, r.left + r.width / 2 - w / 2)) + 'px';
    box.style.top = Math.max(8, r.top - 54) + 'px';
    picker = box;
    setTimeout(function(){
      var off = function(ev){ if(picker && !picker.contains(ev.target)){ closePicker(); D.removeEventListener('pointerdown', off, true); } };
      D.addEventListener('pointerdown', off, true);
    }, 40);
  }

  var hold = 0, opened = false;
  D.addEventListener('pointerdown', function(e){
    var b = e.target.closest ? e.target.closest('[data-love]') : null;
    if(!b) return;
    opened = false;
    clearTimeout(hold);
    hold = setTimeout(function(){
      opened = true;
      openPicker(b, b.getAttribute('data-love'));
      try{ if(navigator.vibrate) navigator.vibrate(10); }catch(_e){}
    }, 500);
  }, true);
  D.addEventListener('pointerup', function(){ clearTimeout(hold); if(opened) setTimeout(function(){ opened = false; }, 400); }, true);
  D.addEventListener('pointercancel', function(){ clearTimeout(hold); }, true);
  D.addEventListener('click', function(e){
    var b = e.target.closest ? e.target.closest('[data-love]') : null;
    if(b && opened){ e.preventDefault(); e.stopPropagation(); }
  }, true);

  var _renderFeed = renderFeed;
  renderFeed = function(){
    _renderFeed.apply(null, arguments);
    decorate();
  };
  D.addEventListener('DOMContentLoaded', function(){ setTimeout(decorate, 1700); });
  setTimeout(decorate, 2700);
})();

/* ===== دفعة ٣٢: «شوفها منة» — علامة إن الطرف التاني قرا البوست (٥٥) ===== */
(function(){
  var D = document;
  function q(s,r){ return (r||D).querySelector(s); }
  function qa(s,r){ return Array.prototype.slice.call((r||D).querySelectorAll(s)); }
  var seen = [], marked = {};
  function otherId(){ return (typeof isMe === 'function' && isMe(me)) ? HER_ID : ME_ID; }
  function seenBy(pid, uid){
    return seen.filter(function(s){ return s.post_id === pid && s.user_id === uid; })[0];
  }
  function postOf(id){ return posts.filter(function(p){ return p.id === id; })[0]; }

  async function loadSeen(){
    try{
      var r = await sb.from('post_seen').select('*');
      if(!r.error && r.data) seen = r.data;
    }catch(e){}
  }
  async function markSeen(pid){
    var row = { post_id:pid, user_id:me, seen_at:new Date().toISOString() };
    var r = await sb.from('post_seen').upsert(row, { onConflict:'post_id,user_id', ignoreDuplicates:true });
    if(r.error){ delete marked[pid]; try{ console.error('seen', r.error); }catch(e){} return; }
    if(!seenBy(pid, me)) seen.push(row);
    decorate();
  }
  var io = null;
  function observe(){
    if(!('IntersectionObserver' in window)) return;
    if(!io){
      io = new IntersectionObserver(function(entries){
        entries.forEach(function(en){
          if(!en.isIntersecting || en.intersectionRatio < 0.5) return;
          var id = en.target.getAttribute('data-post');
          var p = postOf(id);
          io.unobserve(en.target);
          if(!p || p.author === me || marked[id]) return;
          marked[id] = 1;
          markSeen(id);
        });
      }, { threshold:[0.5] });
    }
    qa('.card[data-post]').forEach(function(card){
      var id = card.getAttribute('data-post');
      if(!marked[id]) io.observe(card);
    });
  }
  function decorate(){
    qa('.card[data-post]').forEach(function(card){
      var id = card.getAttribute('data-post');
      var p = postOf(id);
      if(!p) return;
      var old = card.querySelector('.seen-badge');
      var s = seenBy(id, otherId());
      if(s){
        if(!old){
          var b = D.createElement('div');
          b.className = 'seen-badge';
          b.textContent = 'شوفها ' + nameOf(otherId()) + ' ✓';
          var counts = card.querySelector('.counts');
          if(counts) card.insertBefore(b, counts); else card.appendChild(b);
        }
      } else if(old){ old.remove(); }
    });
    observe();
  }
  var _renderFeed = renderFeed;
  renderFeed = function(){
    _renderFeed.apply(null, arguments);
    decorate();
  };
  function boot(){ loadSeen().then(decorate); }
  D.addEventListener('DOMContentLoaded', function(){ setTimeout(boot, 1800); });
  setTimeout(boot, 2400);
})();

/* ===== دفعة ٣٣: كود QR للموقع (١٧٦) · تفريغ الشات من الذاكرة (١١١) ===== */
(function(){
  var D = document;
  function $(id){ return D.getElementById(id); }
  function q(s,r){ return (r||D).querySelector(s); }

  /* ---------- ١٧٦: QR ---------- */
  var libP = null;
  function loadLib(){
    if(window.qrcode) return Promise.resolve(true);
    if(libP) return libP;
    libP = new Promise(function(res){
      var s = D.createElement('script');
      s.src = 'https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.js';
      s.onload = function(){ res(!!window.qrcode); };
      s.onerror = function(){ res(false); };
      D.head.appendChild(s);
    });
    return libP;
  }
  function siteUrl(){
    var p = location.pathname.replace(/index\.html$/, '');
    return location.origin + p;
  }
  function buildSheet(){
    if($('qrSheet')) return $('qrSheet');
    var d = D.createElement('div');
    d.className = 'csheet'; d.id = 'qrSheet';
    d.innerHTML = '<div class="csheet-card">' +
      '<button class="csheet-close" type="button" data-qrx="1" aria-label="اقفل">✕</button>' +
      '<h3>كود الموقع</h3>' +
      '<p class="csheet-sub">امسحه بكاميرا الموبايل وهيفتح على طول</p>' +
      '<div class="qr-box" id="qrBox"><span>بيتحمّل…</span></div>' +
      '<p class="csheet-sub qr-url" id="qrUrl"></p>' +
      '</div>';
    D.body.appendChild(d);
    d.addEventListener('click', function(e){
      if(e.target === d || (e.target.closest && e.target.closest('[data-qrx]'))) d.classList.remove('on');
    });
    return d;
  }
  async function openQR(){
    var d = buildSheet();
    d.classList.add('on');
    var box = $('qrBox');
    var url = siteUrl();
    $('qrUrl').textContent = url;
    box.innerHTML = '<span>بيتحمّل…</span>';
    var ok = await loadLib();
    if(!ok){ box.innerHTML = '<span class="qr-fail">مفيش نت دلوقتي — اكتب اللينك اللي تحت</span>'; return; }
    try{
      var qr = window.qrcode(0, 'M');
      qr.addData(url);
      qr.make();
      box.innerHTML = qr.createSvgTag({ cellSize:6, margin:4, scalable:true });
      var svg = box.querySelector('svg');
      if(svg){ svg.removeAttribute('width'); svg.removeAttribute('height'); svg.style.width = '100%'; svg.style.height = 'auto'; }
    }catch(e){
      box.innerHTML = '<span class="qr-fail">مش قدرت أرسم الكود — اللينك تحت</span>';
    }
  }
  function buildQrBtn(){
    var about = $('aboutBtn');
    if(!about || $('qrBtn')) return;
    var b = D.createElement('button');
    b.className = 'prof-link'; b.id = 'qrBtn'; b.type = 'button';
    b.textContent = 'كود QR للموقع';
    b.addEventListener('click', openQR);
    about.parentNode.insertBefore(b, about);
  }

  /* ---------- ١١١: الشات ميحملش كل الرسايل في الذاكرة ---------- */
  var RENDER_CAP = 120, KEEP = 300;
  var _renderChat = renderChat;
  renderChat = function(){
    var all = msgs;
    var args = arguments;
    if(all.length > RENDER_CAP){
      msgs = all.slice(all.length - RENDER_CAP);
      try{ _renderChat.apply(null, args); } finally { msgs = all; }
    } else {
      _renderChat.apply(null, args);
    }
    if(all.length > KEEP){
      msgs = all.slice(all.length - KEEP);
      try{ localStorage.setItem('m_chat_trimmed', String(all.length - KEEP)); }catch(e){}
    }
  };

  D.addEventListener('DOMContentLoaded', function(){ setTimeout(buildQrBtn, 1800); });
  setTimeout(buildQrBtn, 2600);
})();

/* ===== دفعة ٣٤: خلفيات تدرّج للبوست النصي (٧٧) ===== */
(function(){
  var D = document;
  function $(id){ return D.getElementById(id); }
  function q(s,r){ return (r||D).querySelector(s); }
  function qa(s,r){ return Array.prototype.slice.call((r||D).querySelectorAll(s)); }
  var BGS = ['#f6e7d8,#f3d7c4', '#e6ecf5,#d6e0ee', '#efe6f2,#e2d4ec', '#e9f0e4,#d8e6cf'];
  var bgPick = 0;
  function marker(i){ return '⟦bg:' + i + '⟧'; }

  function chips(){
    var ta = $('cmpText');
    if(!ta || $('bgChips')) return;
    var row = D.createElement('div');
    row.className = 'bg-chips'; row.id = 'bgChips';
    var lab = D.createElement('span'); lab.className = 'bg-lbl'; lab.textContent = 'خلفية';
    row.appendChild(lab);
    BGS.forEach(function(g, i){
      var b = D.createElement('button');
      b.type = 'button'; b.className = 'bg-sw'; b.setAttribute('data-bg', String(i+1));
      b.style.background = 'linear-gradient(135deg,' + g + ')';
      b.setAttribute('aria-label', 'خلفية ' + (i+1));
      b.addEventListener('click', function(){
        bgPick = (bgPick === i + 1) ? 0 : i + 1;
        paint();
      });
      row.appendChild(b);
    });
    ta.parentNode.insertBefore(row, ta.nextSibling);
    paint();
  }
  function paint(){
    qa('.bg-sw').forEach(function(b){
      b.classList.toggle('on', Number(b.getAttribute('data-bg')) === bgPick);
    });
    var ta = $('cmpText');
    if(!ta) return;
    ta.classList.remove('bg-1','bg-2','bg-3','bg-4');
    if(bgPick && !(typeof cmpMedia !== 'undefined' && cmpMedia.length)) ta.classList.add('bg-' + bgPick);
  }
  var _pub = cmpPublishNow;
  cmpPublishNow = async function(){
    var ta = $('cmpText');
    var hasMedia = (typeof cmpMedia !== 'undefined' && cmpMedia.length);
    if(bgPick && ta && ta.value.trim() && !hasMedia){
      ta.value = marker(bgPick) + '\n' + ta.value;
    }
    var r = await _pub.apply(null, arguments);
    bgPick = 0;
    setTimeout(paint, 60);
    return r;
  };
  function decorate(){
    qa('.card[data-post] .body').forEach(function(el){
      if(el.dataset.bg) return;
      var t = el.textContent || '';
      var m = t.match(/^⟦bg:([1-4])⟧\s*/);
      if(!m) return;
      el.dataset.bg = m[1];
      el.innerHTML = el.innerHTML.replace(/⟦bg:[1-4]⟧\s*/, '');
      el.classList.add('post-bg', 'bg-' + m[1]);
    });
  }
  var _renderFeed = renderFeed;
  renderFeed = function(){ _renderFeed.apply(null, arguments); decorate(); };
  D.addEventListener('DOMContentLoaded', function(){ setTimeout(chips, 1800); });
  setTimeout(chips, 2600);
  setTimeout(decorate, 3200);
})();

/* ===== دفعة ٣٥: ملصقات من صورنا (١٠٦) ===== */
(function(){
  var D = document;
  function $(id){ return D.getElementById(id); }
  function q(s,r){ return (r||D).querySelector(s); }
  function qa(s,r){ return Array.prototype.slice.call((r||D).querySelectorAll(s)); }
  var MARK = '[ملصق]';

  function pool(){
    var out = [], seen = {};
    function add(pth){
      if(!pth) return;
      var k = parsePath(pth).key;
      if(isVidPath(k) || seen[k]) return;
      if(!signedCache[pth] && !signedCache[k]) return;
      seen[k] = 1; out.push(pth);
    }
    postImages.forEach(function(pi){ add(pi.path); });
    msgs.forEach(function(m){ add(m.image_path); });
    return out.slice(0, 40);
  }
  function buildSheet(){
    if($('stkSheet')) return $('stkSheet');
    var d = D.createElement('div');
    d.className = 'csheet'; d.id = 'stkSheet';
    d.innerHTML = '<div class="csheet-card"><button class="csheet-close" type="button" data-stkx="1" aria-label="اقفل">✕</button>' +
      '<h3>ملصقات</h3><p class="csheet-sub">من صوركم اللي في الموقع — دوس على واحدة تتبعت</p>' +
      '<div class="stk-grid" id="stkGrid"></div></div>';
    D.body.appendChild(d);
    d.addEventListener('click', function(e){
      if(e.target === d || (e.target.closest && e.target.closest('[data-stkx]'))) d.classList.remove('on');
    });
    return d;
  }
  function open(){
    var d = buildSheet();
    var g = $('stkGrid');
    var list = pool();
    if(!list.length){ g.innerHTML = '<p class="csheet-sub">لسه مفيش صور في الموقع.</p>'; }
    else {
      g.innerHTML = '';
      list.forEach(function(pth){
        var u = signedCache[pth] || signedCache[parsePath(pth).key];
        var b = D.createElement('button');
        b.type = 'button'; b.className = 'stk-it';
        b.innerHTML = '<img src="' + esc(u) + '" alt="">';
        b.addEventListener('click', function(){ d.classList.remove('on'); send(pth); });
        g.appendChild(b);
      });
    }
    d.classList.add('on');
  }
  async function send(path){
    try{
      var r = await sb.from('messages').insert({ sender:me, body:MARK, image_path:path }).select().maybeSingle();
      if(r.error) throw r.error;
      if(r.data){ msgs.push(r.data); renderChat(true); }
    }catch(e){
      try{ console.error('sticker', e); }catch(_e){}
      alert('مش قدرت أبعت الملصق — جرّب تاني');
    }
  }
  function decorate(){
    qa('#chatBody .msg').forEach(function(m){
      if(m.dataset.stk) return;
      var t = (m.textContent || '').trim();
      if(t.indexOf(MARK) !== 0) return;
      m.dataset.stk = '1';
      m.classList.add('sticker');
      Array.prototype.slice.call(m.childNodes).forEach(function(n){
        if(n.nodeType === 3 && n.nodeValue.indexOf(MARK) === 0){
          n.nodeValue = n.nodeValue.replace(MARK, '');
        }
      });
    });
  }
  function buildBtn(){
    var pick = $('chatPick');
    if(!pick || $('chatStk')) return;
    var b = D.createElement('button');
    b.className = 'att'; b.id = 'chatStk'; b.type = 'button';
    b.setAttribute('aria-label', 'ملصقات');
    b.textContent = '🏷';
    b.addEventListener('click', open);
    pick.parentNode.insertBefore(b, pick);
  }
  var _renderChat = renderChat;
  renderChat = function(){ _renderChat.apply(null, arguments); decorate(); };
  D.addEventListener('DOMContentLoaded', function(){ setTimeout(buildBtn, 1800); });
  setTimeout(buildBtn, 2600);
  setTimeout(decorate, 3200);
})();

/* ===== دفعة ٣٦: شكل الشات لكل واحد لوحده + «شاركني شكلك» (١١٤) ===== */
(function(){
  var D = document;
  function $(id){ return D.getElementById(id); }
  function q(s,r){ return (r||D).querySelector(s); }
  function lsGet(k){ try{ return localStorage.getItem(k); }catch(e){ return null; } }
  function lsSet(k,v){ try{ localStorage.setItem(k,v); }catch(e){} }
  var myRow = null;
  function shareOn(){ return lsGet('m_look_share') === '1'; }

  var _load = loadChatLook;
  loadChatLook = async function(){
    applyLook(lookCacheGet());
    try{
      var r = await sb.from('chat_settings').select('*');
      var rows = (r && r.data) || [];
      var mine = rows.filter(function(x){ return x.user_id === me; })[0];
      var shared = rows.filter(function(x){ return !x.user_id; })[0];
      myRow = mine || null;
      var use = mine || shared;
      if(use){
        chatLookRow = shared || use;
        var st = lookFromRow(use);
        applyLook(st); lookCacheSet(st);
      }
    }catch(e){}
  };

  var _save = saveLook;
  saveLook = async function(patch){
    var st = { theme: chatLook.theme, bg: chatLook.bg, img: chatLook.img };
    for(var k in patch){ st[k] = patch[k]; }
    if(st.img) st.bg = '';
    applyLook(st); lookCacheSet(st);
    var msg = $('csheetMsg');
    var row = lookToRow(st);
    row.user_id = me;
    try{
      if(myRow && myRow.id){
        var u = await sb.from('chat_settings').update(row).eq('id', myRow.id);
        if(u.error) throw u.error;
        myRow = Object.assign({}, myRow, row);
      } else {
        var ins = await sb.from('chat_settings').insert(row).select().maybeSingle();
        if(ins.error) throw ins.error;
        myRow = ins.data;
      }
      if(shareOn()){
        var sh = lookToRow(st);
        if(chatLookRow && chatLookRow.id && !chatLookRow.user_id){
          await sb.from('chat_settings').update(sh).eq('id', chatLookRow.id);
        }
      }
      if(msg) msg.textContent = shareOn() ? 'اتحفظ — شكلك ليك، ومشارك مع منة' : 'اتحفظ — شكلك ليك لوحدك';
    }catch(e){
      if(msg) msg.textContent = 'اتحفظ على الجهاز بس — النت أو الجدول مش متاح دلوقتي';
    }
  };

  function buildShare(){
    var box = $('cbgs');
    if(!box || $('shareLook')) return;
    var lab = D.createElement('label');
    lab.className = 'share-look'; lab.id = 'shareLook';
    var cb = D.createElement('input');
    cb.type = 'checkbox'; cb.checked = shareOn();
    cb.addEventListener('change', function(){
      lsSet('m_look_share', cb.checked ? '1' : '0');
      var m = $('csheetMsg');
      if(m) m.textContent = cb.checked ? 'شكلك هيتشارك مع منة لما تحفظ' : 'شكلك بقى ليك لوحدك';
      if(cb.checked) saveLook({});
    });
    lab.appendChild(cb);
    lab.appendChild(D.createTextNode(' شاركني شكلك — منة تشوف نفس الشكل'));
    box.parentNode.insertBefore(lab, box.nextSibling);
  }
  D.addEventListener('DOMContentLoaded', function(){ setTimeout(buildShare, 2000); });
  setTimeout(buildShare, 3000);
  setTimeout(buildShare, 6000);
})();

/* ===== دفعة ٣٧: طابور رفع بإعادة محاولة (٦٤) · لقطة من الفيديو (٧٤) ===== */
(function(){
  var D = document;
  function $(id){ return D.getElementById(id); }
  function q(s,r){ return (r||D).querySelector(s); }
  function sleep(ms){ return new Promise(function(r){ setTimeout(r, ms); }); }

  /* ---------- ٦٤: إعادة محاولة لكل ملف ---------- */
  var _up = uploadBlob;
  uploadBlob = async function(blob, ext, ct){
    var last = null;
    for(var i = 0; i < 3; i++){
      try{ return await _up(blob, ext, ct); }
      catch(e){
        last = e;
        var st = $('cmpState');
        if(st) st.textContent = 'الشبكة قطعت — بحاول تاني (' + (i + 1) + '/3)…';
        await sleep(700 * (i + 1));
      }
    }
    throw last || new Error('الرفع فشل');
  };
  var _all = cmpUploadAll;
  cmpUploadAll = async function(){
    var r = await _all.apply(null, arguments);
    var st = $('cmpState');
    if(st && /فشل الرفع/.test(st.textContent || '')){
      if(!$('cmpRetry')){
        var b = D.createElement('button');
        b.type = 'button'; b.id = 'cmpRetry'; b.className = 'cmp-retry';
        b.textContent = 'جرّب الباقي تاني';
        b.addEventListener('click', function(){ b.remove(); cmpUploadAll(); });
        st.parentNode.insertBefore(b, st.nextSibling);
      }
    }
    return r;
  };

  /* ---------- ٧٤: لقطة من الفيديو ---------- */
  function grab(){
    var v = $('edVid');
    if(!v || !v.videoWidth){ alert('شغّل الفيديو ثانية وجرّب تاني'); return; }
    try{
      var c = D.createElement('canvas');
      c.width = v.videoWidth; c.height = v.videoHeight;
      c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
      var url = c.toDataURL('image/jpeg', 0.9);
      cmpMedia.push({ file:null, kind:'image', url:url, filter:'none',
        trim:{ s:0, e:0 }, adj:{ b:1, c:1, s:1, w:0 }, crop:{ a:'orig', z:1, x:0, y:0 }, path:null });
      if(typeof closeEditor === 'function') closeEditor();
      renderCmpGrid();
    }catch(e){
      try{ console.error('grab', e); }catch(_e){}
      alert('مش قدرت آخد اللقطة — جرّب تاني');
    }
  }
  var _openEditor = openEditor;
  openEditor = function(i){
    _openEditor(i);
    var it = cmpMedia[i];
    if(!it || it.kind !== 'video') return;
    var ctl = $('edControls');
    if(!ctl || q('#grabBtn', ctl)) return;
    var b = D.createElement('button');
    b.type = 'button'; b.id = 'grabBtn'; b.className = 'grab-btn';
    b.textContent = '📸 خد لقطة من الفيديو';
    b.addEventListener('click', grab);
    ctl.appendChild(b);
  };
})();

/* ===== دفعة ٣٨: مصغّرات محفوظة على الجهاز (٦١) ===== */
(function(){
  var D = document;
  function $(id){ return D.getElementById(id); }
  function qa(s,r){ return Array.prototype.slice.call((r||D).querySelectorAll(s)); }
  function lsGet(k){ try{ return localStorage.getItem(k); }catch(e){ return null; } }
  function lsSet(k,v){ try{ localStorage.setItem(k,v); }catch(e){} }
  function keyOf(src){
    if(!src) return null;
    var m = String(src).match(/m\/[0-9a-fA-F-]{36}\.(?:jpg|jpeg|png|webp)/);
    return m ? m[0] : null;
  }
  async function makeThumb(blob, key){
    try{
      var bmp = await createImageBitmap(blob);
      var w = 32, h = Math.max(1, Math.round(bmp.height * (32 / bmp.width)));
      var c = D.createElement('canvas'); c.width = w; c.height = h;
      c.getContext('2d').drawImage(bmp, 0, 0, w, h);
      var d = c.toDataURL('image/jpeg', 0.55);
      if(d && d.length < 6000) lsSet('m_th_' + key, d);
    }catch(e){}
  }
  var _up = uploadBlob;
  uploadBlob = async function(blob, ext, ct){
    var key = await _up(blob, ext, ct);
    try{ if((/^image\//.test(ct || '') || ext === 'jpg') && key) makeThumb(blob, key); }catch(e){}
    return key;
  };
  function decorate(root){
    qa('img', root || D).forEach(function(img){
      if(img.dataset.th) return;
      var k = keyOf(img.getAttribute('src'));
      if(!k) return;
      var t = lsGet('m_th_' + k);
      if(!t) return;
      img.dataset.th = '1';
      img.style.backgroundImage = 'url("' + t + '")';
      img.style.backgroundSize = 'cover';
      img.style.backgroundPosition = 'center';
      img.style.backgroundRepeat = 'no-repeat';
    });
  }
  var _rf = renderFeed;
  renderFeed = function(){ _rf.apply(null, arguments); decorate($('feed')); };
  var _rc = renderChat;
  renderChat = function(){ _rc.apply(null, arguments); decorate($('chatBody')); };
  setTimeout(function(){ decorate(); }, 3000);
})();

/* ===== دفعة ٣٩: فويس نوت في الشات (٩٠) ===== */
(function(){
  var D = document;
  function $(id){ return D.getElementById(id); }
  function q(s,r){ return (r||D).querySelector(s); }
  function qa(s,r){ return Array.prototype.slice.call((r||D).querySelectorAll(s)); }
  var MARK = '[فويس]';
  var rec = null, chunks = [], recording = false, startedAt = 0, tick = null, stream = null;

  function paint(){
    var b = $('chatMic');
    if(!b) return;
    b.classList.toggle('rec', recording);
    b.textContent = recording ? '⏹' : '🎤';
    var lab = $('micTime');
    if(lab) lab.textContent = recording ? Math.round((Date.now() - startedAt) / 1000) + 'ث' : '';
  }
  async function start(){
    if(recording) return;
    if(!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !window.MediaRecorder){
      alert('المتصفح ده مش بيسجل صوت');
      return;
    }
    try{
      stream = await navigator.mediaDevices.getUserMedia({ audio:true });
    }catch(e){
      alert('محتاج إذن الميكروفون من إعدادات المتصفح');
      return;
    }
    try{
      rec = new MediaRecorder(stream);
      chunks = [];
      rec.ondataavailable = function(e){ if(e.data && e.data.size) chunks.push(e.data); };
      rec.onstop = async function(){
        try{ stream.getTracks().forEach(function(t){ t.stop(); }); }catch(e){}
        var blob = new Blob(chunks, { type:'audio/webm' });
        chunks = [];
        if(blob.size < 1200) return;
        try{
          var key = await uploadBlob(blob, 'webm', 'audio/webm');
          var r = await sb.from('messages').insert({ sender:me, body:MARK, image_path:key }).select().maybeSingle();
          if(r.error) throw r.error;
          if(r.data){ msgs.push(r.data); renderChat(true); }
        }catch(e){
          try{ console.error('voice', e); }catch(_e){}
          alert('مش قدرت أبعت الفويس — جرّب تاني');
        }
      };
      rec.start();
      recording = true; startedAt = Date.now();
      clearInterval(tick);
      tick = setInterval(function(){
        paint();
        if(Date.now() - startedAt > 60000) stop();
      }, 400);
      paint();
    }catch(e){
      try{ stream.getTracks().forEach(function(t){ t.stop(); }); }catch(_e){}
      alert('مش قدرت أبدأ التسجيل');
    }
  }
  function stop(){
    if(!recording) return;
    recording = false;
    clearInterval(tick);
    try{ rec.stop(); }catch(e){}
    paint();
  }
  function build(){
    var pick = $('chatPick');
    if(!pick || $('chatMic')) return;
    var b = D.createElement('button');
    b.className = 'att'; b.id = 'chatMic'; b.type = 'button';
    b.setAttribute('aria-label', 'فويس نوت — اضغط مطوّل');
    b.textContent = '🎤';
    b.addEventListener('pointerdown', function(e){ e.preventDefault(); start(); });
    b.addEventListener('pointerup', function(e){ e.preventDefault(); stop(); });
    b.addEventListener('pointerleave', function(){ if(recording) stop(); });
    pick.parentNode.insertBefore(b, pick);
    paint();
  }
  function decorate(){
    qa('#chatBody .msg').forEach(function(m){
      if(m.dataset.voc) return;
      var t = (m.textContent || '').trim();
      if(t.indexOf(MARK) !== 0) return;
      m.dataset.voc = '1';
      m.classList.add('voice');
      Array.prototype.slice.call(m.childNodes).forEach(function(n){
        if(n.nodeType === 3 && n.nodeValue.indexOf(MARK) === 0) n.nodeValue = n.nodeValue.replace(MARK, '');
      });
      var img = m.querySelector('img.chatimg');
      var src = img ? img.getAttribute('src') : null;
      if(img && src){
        var a = D.createElement('audio');
        a.controls = true; a.preload = 'metadata'; a.src = src; a.className = 'voice-audio';
        img.replaceWith(a);
      }
    });
  }
  var _rc = renderChat;
  renderChat = function(){ _rc.apply(null, arguments); decorate(); };
  D.addEventListener('DOMContentLoaded', function(){ setTimeout(build, 1800); });
  setTimeout(build, 2600);
  setTimeout(decorate, 3200);
})();

/* ===== دفعة ٤٠: بوست صوتي من الميكروفون (٣٩) ===== */
(function(){
  var D = document;
  function $(id){ return D.getElementById(id); }
  function q(s,r){ return (r||D).querySelector(s); }
  function qa(s,r){ return Array.prototype.slice.call((r||D).querySelectorAll(s)); }
  var rec = null, chunks = [], stream = null, recording = false, startedAt = 0, tick = null;

  function paint(){
    var b = $('cmpMic');
    if(!b) return;
    b.classList.toggle('rec', recording);
    b.textContent = recording ? ('⏹ ' + Math.round((Date.now() - startedAt) / 1000) + 'ث') : '🎤 فويس';
  }
  async function start(){
    if(recording) return;
    if(!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !window.MediaRecorder){
      alert('المتصفح ده مش بيسجل صوت'); return;
    }
    try{ stream = await navigator.mediaDevices.getUserMedia({ audio:true }); }
    catch(e){ alert('محتاج إذن الميكروفون من إعدادات المتصفح'); return; }
    rec = new MediaRecorder(stream);
    chunks = [];
    rec.ondataavailable = function(e){ if(e.data && e.data.size) chunks.push(e.data); };
    rec.onstop = async function(){
      try{ stream.getTracks().forEach(function(t){ t.stop(); }); }catch(e){}
      var blob = new Blob(chunks, { type:'audio/webm' });
      chunks = [];
      if(blob.size < 1200) return;
      var st = $('cmpState');
      try{
        if(st) st.textContent = 'برفع الفويس…';
        var key = await uploadBlob(blob, 'weba', 'audio/webm');
        cmpMedia.push({ file:null, kind:'audio', url:URL.createObjectURL(blob), filter:'none',
          trim:{ s:0, e:0 }, adj:{ b:1, c:1, s:1, w:0 }, crop:{ a:'orig', z:1, x:0, y:0 }, path:key });
        renderCmpGrid();
        if(st) st.textContent = 'الفويس اترفع ✓';
      }catch(e){
        if(st) st.textContent = 'فشل رفع الفويس — جرّب تاني';
      }
    };
    rec.start();
    recording = true; startedAt = Date.now();
    clearInterval(tick);
    tick = setInterval(function(){ paint(); if(Date.now() - startedAt > 90000) stop(); }, 400);
    paint();
  }
  function stop(){
    if(!recording) return;
    recording = false; clearInterval(tick);
    try{ rec.stop(); }catch(e){}
    paint();
  }
  function build(){
    var acts = q('.cmp-actions');
    if(!acts || $('cmpMic')) return;
    var b = D.createElement('button');
    b.type = 'button'; b.id = 'cmpMic'; b.className = 'cmp-mic';
    b.textContent = '🎤 فويس';
    b.addEventListener('click', function(){ recording ? stop() : start(); });
    acts.insertBefore(b, acts.firstChild);
  }
  /* عرض الفويس في الحي */
  function decorate(){
    qa('#feed img').forEach(function(img){
      var src = img.getAttribute('src') || '';
      if(!/\.(weba|m4a|mp3|ogg)(\?|#|$)/i.test(src)) return;
      if(img.dataset.aud) return;
      img.dataset.aud = '1';
      var a = D.createElement('audio');
      a.controls = true; a.preload = 'metadata'; a.src = src; a.className = 'post-audio';
      img.replaceWith(a);
    });
  }
  var _rf = renderFeed;
  renderFeed = function(){ _rf.apply(null, arguments); decorate(); };
  D.addEventListener('DOMContentLoaded', function(){ setTimeout(build, 2000); });
  setTimeout(build, 3000);
  setTimeout(decorate, 3600);
})();

/* ===== دفعة ٤١: ضغط الفيديو في المتصفح (٦٧) ===== */
(function(){
  var D = document;
  function $(id){ return D.getElementById(id); }
  function q(s,r){ return (r||D).querySelector(s); }
  function kb(n){ return Math.round(n / 1024) + ' ك.ب'; }

  async function shrink(it, btn){
    var st = $('cmpState');
    var src = it.file || it.url;
    if(!src) return;
    if(btn) btn.disabled = true;
    try{
      if(st) st.textContent = 'بضغط الفيديو — سيب الشاشة مفتوحة…';
      var url = it.file ? URL.createObjectURL(it.file) : it.url;
      var v = D.createElement('video');
      v.src = url; v.muted = true; v.playsInline = true; v.preload = 'auto';
      await new Promise(function(res, rej){
        v.onloadedmetadata = res;
        v.onerror = function(){ rej(new Error('الفيديو مش بيتقرا')); };
      });
      if(!v.captureStream){ throw new Error('المتصفح مش بيدعم إعادة الترميز'); }
      var cs = v.captureStream();
      var rec = new MediaRecorder(cs, { mimeType:'video/webm', videoBitsPerSecond: 480000 });   /* ٦٧: ضغط أقوى — ٤٨٠kbps بدل ٧٠٠ */
      var parts = [];
      rec.ondataavailable = function(e){ if(e.data && e.data.size) parts.push(e.data); };
      var done = new Promise(function(res){ rec.onstop = res; });
      rec.start();
      try{ await v.play(); }catch(e){}
      var dur = Math.min(isFinite(v.duration) ? v.duration : 30, 120);
      await new Promise(function(res){ setTimeout(res, Math.max(1200, dur * 1000)); });
      v.pause();
      rec.stop();
      await done;
      var blob = new Blob(parts, { type:'video/webm' });
      if(it.file) URL.revokeObjectURL(url);
      var before = it.file ? it.file.size : 0;
      if(blob.size > 2000 && (!before || blob.size < before)){
        it.file = new File([blob], 'small.webm', { type:'video/webm' });
        it.url = URL.createObjectURL(blob);
        it.path = null;
        if(st) st.textContent = 'اتضغط: ' + (before ? kb(before) + ' → ' : '') + kb(blob.size) + ' — ارفع تاني';
        if(typeof renderCmpGrid === 'function') renderCmpGrid();
      } else {
        if(st) st.textContent = 'مفيش فايدة من الضغط (' + kb(blob.size) + ') — سيبته زي ما هو';
      }
    }catch(e){
      try{ console.error('shrink', e); }catch(_e){}
      if(st) st.textContent = 'الضغط مش متاح هنا: ' + ((e && e.message) || 'سبب غير معروف');
    }
    if(btn) btn.disabled = false;
  }
  var _open = openEditor;
  openEditor = function(i){
    _open(i);
    var it = cmpMedia[i];
    if(!it || it.kind !== 'video') return;
    var ctl = $('edControls');
    if(!ctl || q('#shrinkBtn', ctl)) return;
    var b = D.createElement('button');
    b.type = 'button'; b.id = 'shrinkBtn'; b.className = 'shrink-btn';
    b.textContent = '🗜 ضغط الفيديو';
    b.addEventListener('click', function(){ shrink(it, b); });
    ctl.appendChild(b);
  };
})();

/* ===== دفعة ٤٢: دعم صور HEIC من الآيفون (٧٥) ===== */
(function(){
  var D = document;
  var libP = null;
  function isHeic(f){
    if(!f) return false;
    return /heic|heif/i.test(f.type || '') || /\.(heic|heif)$/i.test(f.name || '');
  }
  function loadLib(){
    if(window.heic2any) return Promise.resolve(true);
    if(libP) return libP;
    libP = new Promise(function(res){
      var s = D.createElement('script');
      s.src = 'https://cdn.jsdelivr.net/npm/heic2any@0.0.4/dist/heic2any.min.js';
      s.onload = function(){ res(!!window.heic2any); };
      s.onerror = function(){ res(false); };
      D.head.appendChild(s);
    });
    return libP;
  }
  async function convert(file){
    var ok = await loadLib();
    if(!ok || !window.heic2any) throw new Error('مكتبة HEIC مش متاحة');
    var out = await window.heic2any({ blob:file, toType:'image/jpeg', quality:0.86 });
    var blob = Array.isArray(out) ? out[0] : out;
    var name = String(file.name || 'photo').replace(/\.(heic|heif)$/i, '') + '.jpg';
    return new File([blob], name, { type:'image/jpeg' });
  }
  window.__heicConvert = convert;
  window.__isHeic = isHeic;

  var _add = addCmpFiles;
  addCmpFiles = async function(files, kind){
    var arr = Array.prototype.slice.call(files || []);
    var out = [], failed = 0;
    for(var i = 0; i < arr.length; i++){
      var f = arr[i];
      if(kind === 'image' && isHeic(f)){
        var st = document.getElementById('cmpState');
        if(st) st.textContent = 'بحوّل صورة HEIC (' + (i+1) + '/' + arr.length + ')…';
        try{ f = await convert(f); }
        catch(e){ failed++; continue; }
      }
      out.push(f);
    }
    if(failed) alert(failed + ' صورة HEIC مش بتتحول — صدّرها JPG من الآيفون وجرّب');
    var st2 = document.getElementById('cmpState');
    if(st2 && !failed) st2.textContent = '';
    return _add(out, kind);
  };

  var _uploadImage = uploadImage;
  uploadImage = async function(file){
    if(isHeic(file)) file = await convert(file);
    return _uploadImage(file);
  };
})();

/* ===== دفعة ٤٣: ترتيب يد الدومنة (١٤٧) ===== */
(function(){
  var D = document;
  function $(id){ return D.getElementById(id); }
  function qa(s,r){ return Array.prototype.slice.call((r||D).querySelectorAll(s)); }
  function pips(t){
    t = String(t || '00');
    return (Number(t.charAt(0)) || 0) + (Number(t.charAt(1)) || 0);
  }
  function sortHand(){
    var box = $('domHand');
    if(!box) return 0;
    if(typeof DOM === 'undefined' || !DOM || typeof domMyHand !== 'function') return 0;
    var hand = domMyHand();
    var tiles = qa('.dom-t', box);
    if(tiles.length < 2) return 0;
    var items = tiles.map(function(el){
      var i = Number(el.getAttribute('data-dom'));
      var t = hand[i] || '00';
      return { el: el, i: i, p: pips(t), dbl: t.charAt(0) === t.charAt(1) ? 0 : 1 };
    });
    items.sort(function(a, b){
      if(a.p !== b.p) return a.p - b.p;
      if(a.dbl !== b.dbl) return a.dbl - b.dbl;
      return a.i - b.i;
    });
    var before = tiles.map(function(el){ return el.getAttribute('data-dom'); }).join(',');
    items.forEach(function(x){ box.appendChild(x.el); });
    var after = qa('.dom-t', box).map(function(el){ return el.getAttribute('data-dom'); }).join(',');
    return before === after ? 0 : 1;
  }
  var _render = renderDom;
  renderDom = function(){
    var r = _render.apply(null, arguments);
    try{ sortHand(); }catch(e){}
    return r;
  };
  window.__sortDomHand = sortHand;
})();

/* ===== دفعة ٤٤: منع الحركة المزدوجة بالضغط السريع (١٣٢) ===== */
(function(){
  var MS = 700;
  var last = {};
  var wrapped = [];
  ['chPlay','xoPlay','c4Play','dPlay','domPlay','bgPlay','otPlay'].forEach(function(name){
    var fn = window[name];
    if(typeof fn !== 'function') return;
    window[name] = function(){
      var t = Date.now();
      if(last[name] && (t - last[name]) < MS) return;
      last[name] = t;
      return fn.apply(this, arguments);
    };
    wrapped.push(name);
  });
  window.__moveLock = last;
  window.__moveLockMs = MS;
  window.__moveLockWrapped = wrapped;
})();

/* ===== دفعة ٤٥: تظليل القطع اللي ممكن تتحرك في الداما (١٣٧) ===== */
(function(){
  function paint(){
    if(typeof D === 'undefined' || !D) return;
    var el = document.getElementById('dmBoard');
    if(!el) return;
    var btns = el.querySelectorAll('[data-dm]');
    var my = dMySlot();
    var mine = D.status === 'active' && !!me && D.turn === my;
    var i, j;
    if(!mine){
      for(i = 0; i < btns.length; i++){ btns[i].classList.remove('mv'); btns[i].classList.remove('nomv'); }
      return;
    }
    var board = dBoardNow();
    var all = dAllMoves(board, my);
    var froms = {};
    if(all.jumps.length){ all.jumps.forEach(function(m){ froms[m.from] = 1; }); }
    else { all.steps.forEach(function(m){ froms[m.from] = 1; }); }
    var sel = (typeof D_SEL === 'number') ? D_SEL : -1;
    for(j = 0; j < btns.length; j++){
      var idx = Number(btns[j].getAttribute('data-dm'));
      btns[j].classList.remove('mv'); btns[j].classList.remove('nomv');
      if(sel >= 0) continue;
      if(dSlotOf(board.charAt(idx)) !== my) continue;
      if(froms[idx]) btns[j].classList.add('mv'); else btns[j].classList.add('nomv');
    }
  }
  var _r = renderDm;
  renderDm = function(){
    var out = _r.apply(null, arguments);
    try{ paint(); }catch(e){}
    return out;
  };
  window.__paintDmMoves = paint;
})();

/* ===== دفعة ٤٦: آخر حركة بلون مختلف في كل الألعاب (١٢٨) ===== */
(function(){
  var prev = {};
  function diff(p, n){
    var out = [];
    if(typeof p !== 'string' || p.length !== n.length) return out;
    for(var i = 0; i < n.length; i++){ if(p.charAt(i) !== n.charAt(i)) out.push(i); }
    if(out.length > 6) return out = [];      /* لعبة جديدة أو تحميل كامل — مش حركة */
    return out;
  }
  function paint(sel, idxs){
    var cells = document.querySelectorAll(sel);
    var i;
    for(i = 0; i < cells.length; i++) cells[i].classList.remove('lastmv');
    for(i = 0; i < idxs.length; i++){ if(cells[idxs[i]]) cells[idxs[i]].classList.add('lastmv'); }
  }
  function track(key, now, sel){
    now = String(now || '');
    var p = prev[key];
    prev[key] = now;
    if(p === undefined) return;
    paint(sel, diff(p, now));
  }

  var _xo = renderXo;
  renderXo = function(){
    var r = _xo.apply(null, arguments);
    try{ if(XO_GAME) track('xo', XO_GAME.board, '#xoBoard [data-xo]'); }catch(e){}
    return r;
  };

  var _c4 = renderC4;
  renderC4 = function(){
    var r = _c4.apply(null, arguments);
    try{ if(C4) track('c4', C4.board, '#c4Board [data-c4]'); }catch(e){}
    return r;
  };

  var _dm = renderDm;
  renderDm = function(){
    var r = _dm.apply(null, arguments);
    try{ if(D) track('dm', dBoardNow(), '#dmBoard [data-dm]'); }catch(e){}
    return r;
  };

  var _dom = renderDom;
  renderDom = function(){
    var r = _dom.apply(null, arguments);
    try{
      if(DOM){
        var chain = domSet(DOM.chain);
        var oldStr = prev.domchain;
        prev.domchain = chain.join(' ');
        if(oldStr !== undefined){
          var old = domSet(oldStr);
          var box = document.getElementById('domChain');
          if(box){
            var tiles = box.querySelectorAll('.dom-t');
            for(var k = 0; k < tiles.length; k++) tiles[k].classList.remove('lastmv');
            if(chain.length === old.length + 1){
              var at = -1;
              if(old.indexOf(chain[0]) < 0) at = 0;
              else if(old.indexOf(chain[chain.length - 1]) < 0) at = chain.length - 1;
              if(at >= 0 && tiles[at]) tiles[at].classList.add('lastmv');
            }
          }
        }
      }
    }catch(e){}
    return r;
  };
  window.__lastMoveState = prev;
})();

/* ===== دفعة ٤٧: حركة القطعة بدل النقل الفوري (١٨٩) ===== */
(function(){
  var EASE = 'cubic-bezier(.2,.7,.3,1)';
  function snap(sel){
    var out = [];
    var list = document.querySelectorAll(sel);
    for(var i = 0; i < list.length; i++){
      var r = list[i].getBoundingClientRect();
      out.push({ k: list[i].className, x: r.left + r.width / 2, y: r.top + r.height / 2 });
    }
    return out;
  }
  function slide(prev, sel){
    var list = document.querySelectorAll(sel);
    var used = {};
    var moved = 0;
    for(var i = 0; i < list.length; i++){
      var el = list[i];
      var r = el.getBoundingClientRect();
      var cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      var best = -1, bestD = 1e9;
      for(var j = 0; j < prev.length; j++){
        if(used[j] || prev[j].k !== el.className) continue;
        var d = Math.abs(prev[j].x - cx) + Math.abs(prev[j].y - cy);
        if(d < bestD){ bestD = d; best = j; }
      }
      if(best < 0) continue;
      used[best] = 1;
      var dx = prev[best].x - cx, dy = prev[best].y - cy;
      if(Math.abs(dx) < 3 && Math.abs(dy) < 3) continue;
      if(Math.abs(dx) > r.width * 3.5 || Math.abs(dy) > r.height * 3.5) continue;
      try{
        el.animate([{ transform: 'translate(' + dx + 'px,' + dy + 'px)' }, { transform: 'translate(0,0)' }],
          { duration: 190, easing: EASE });
        moved++;
      }catch(e){}
    }
    return moved;
  }

  /* الشطرنج: القطعة بتزحف من مربعها القديم */
  var _ch = renderChess;
  renderChess = function(){
    var dealing = !!document.querySelector('.ch-board.deal');
    var prev = dealing ? [] : snap('[data-sq] .pc');
    var r = _ch.apply(null, arguments);
    try{ if(prev.length) slide(prev, '[data-sq] .pc'); }catch(e){}
    return r;
  };

  /* الداما: نفس الحاجة */
  var _dm = renderDm;
  renderDm = function(){
    var prev = snap('[data-dm] .dm-pc');
    var r = _dm.apply(null, arguments);
    try{ if(prev.length) slide(prev, '[data-dm] .dm-pc'); }catch(e){}
    return r;
  };

  /* فور-إن-أ-رو: القطعة بتنزل من فوق بدل ما تظهر */
  var _c4 = renderC4;
  var c4Last = null;
  renderC4 = function(){
    var before = c4Last;
    var nowBoard = (typeof C4 !== 'undefined' && C4) ? String(C4.board || '') : '';
    var r = _c4.apply(null, arguments);
    try{
      if(before && before.length === 42 && nowBoard.length === 42){
        var cells = document.querySelectorAll('#c4Board [data-c4]');
        for(var i = 0; i < 42; i++){
          if(before.charAt(i) !== '.' || nowBoard.charAt(i) === '.') continue;
          var el = cells[i];
          if(!el) continue;
          var row = Math.floor(i / 7);
          var h = el.getBoundingClientRect().height || 40;
          try{
            el.animate([{ transform: 'translateY(' + (-(row + 1) * h) + 'px)', opacity: .7 }, { transform: 'translateY(0)', opacity: 1 }],
              { duration: 240, easing: EASE });
          }catch(e){}
        }
      }
    }catch(e){}
    c4Last = nowBoard;
    return r;
  };
  window.__flipSnap = snap;
})();

/* ===== دفعة ٤٨: زرار ريماتش واضح بعد نهاية اللعبة (١٥٣) ===== */
(function(){
  var games = [
    { nw:'chNew',  st:function(){ return CH_GAME ? CH_GAME.status : 'active'; }, fn:'chNewGame' },
    { nw:'xoNew',  st:function(){ return XO_GAME ? XO_GAME.status : 'active'; }, fn:'xoNewGame' },
    { nw:'c4New',  st:function(){ return C4 ? C4.status : 'active'; }, fn:'c4NewGame' },
    { nw:'dmNew',  st:function(){ return D ? D.status : 'active'; }, fn:'dmNewGame' },
    { nw:'domNew', st:function(){ return DOM ? DOM.status : 'active'; }, fn:'domNewGame' },
    { nw:'bgNew',  st:function(){ return BG ? BG.status : 'active'; }, fn:'bgNewGame' },
    { nw:'otNew',  st:function(){ return OT ? OT.status : 'active'; }, fn:'otNewGame' }
  ];
  games.forEach(function(g){
    var anchor = document.getElementById(g.nw);
    if(!anchor || !anchor.parentNode) return;
    if(anchor.parentNode.querySelector('.rematch')) return;
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'rematch';
    b.hidden = true;
    b.setAttribute('data-rematch', g.fn);
    b.textContent = '🔁 ريماتش — نفس الألوان';
    b.addEventListener('click', function(){
      var fn = window[g.fn];
      if(typeof fn === 'function') fn();
    });
    anchor.parentNode.insertBefore(b, anchor.nextSibling);
    g.el = b;
  });
  function sync(){
    games.forEach(function(g){
      if(!g.el) return;
      var s = 'active';
      try{ s = g.st(); }catch(e){}
      g.el.hidden = (s === 'active' || !s);
    });
  }
  ['renderChess','renderXo','renderC4','renderDm','renderDom','renderBg','renderOt'].forEach(function(name){
    var fn = window[name];
    if(typeof fn !== 'function') return;
    window[name] = function(){
      var r = fn.apply(this, arguments);
      try{ sync(); }catch(e){}
      return r;
    };
  });
  window.__syncRematch = sync;
  window.__rematchButtons = games.map(function(g){ return { fn: g.fn, id: g.el ? g.el.getAttribute('data-rematch') : null }; });
  try{ sync(); }catch(e){}
})();

/* ===== دفعة ٤٩: وضع على نفس الجهاز — محلي بالكامل (١٣٦) ===== */
(function(){
  var KEY = 'm_local_v1';
  var TABLES = { chess_games:1, xo_games:1, c4_games:1, dama_games:1, dom_games:1, bg_games:1, ot_games:1 };
  var L = { on:false, g:{} };
  try{
    var raw = localStorage.getItem(KEY);
    if(raw){ var o = JSON.parse(raw); L.on = !!o.on; L.g = o.g || {}; }
  }catch(e){}
  function save(){ try{ localStorage.setItem(KEY, JSON.stringify({ on: L.on, g: L.g })); }catch(e){} }

  var refs = {
    ch:  { get:function(){ return CH_GAME; }, set:function(v){ CH_GAME = v; CH = v && v.fen ? chFromFen(v.fen) : null; CH_SEL = -1; CH_LEGAL = []; CH_LAST = null; }, r:'renderChess', ld:'chLoad' },
    xo:  { get:function(){ return XO_GAME; }, set:function(v){ XO_GAME = v; }, r:'renderXo', ld:'xoLoad' },
    c4:  { get:function(){ return C4; }, set:function(v){ C4 = v; }, r:'renderC4', ld:'c4Load' },
    dm:  { get:function(){ return D; }, set:function(v){ D = v; D_SEL = -1; D_LEGAL = []; D_WORK = null; D_CHAIN = false; }, r:'renderDm', ld:'dmLoad' },
    dom: { get:function(){ return DOM; }, set:function(v){ DOM = v; }, r:'renderDom', ld:'domLoad' },
    bg:  { get:function(){ return BG; }, set:function(v){ BG = v; }, r:'renderBg', ld:'bgLoad' },
    ot:  { get:function(){ return OT; }, set:function(v){ OT = v; }, r:'renderOt', ld:'otLoad' }
  };
  var keys = ['ch','xo','c4','dm','dom','bg','ot'];

  function chain(result){
    var base = {
      then: function(a, b){ return Promise.resolve(result).then(a, b); },
      catch: function(f){ return Promise.resolve(result).catch(f); },
      finally: function(f){ return Promise.resolve(result).finally(f); }
    };
    var proxy = new Proxy(base, {
      get: function(t, k){
        if(k in t) return t[k];
        if(k === 'maybeSingle' || k === 'single') return function(){ return Promise.resolve(result); };
        return function(){ return proxy; };
      }
    });
    return proxy;
  }
  var realFrom = sb.from.bind(sb);
  sb.from = function(table){
    if(!L.on || !TABLES[table]) return realFrom(table);
    return {
      update: function(){ return chain({ error:null }); },
      insert: function(row){ return chain({ error:null, data: row }); },
      upsert: function(row){ return chain({ error:null, data: row }); },
      delete: function(){ return chain({ error:null }); },
      select: function(){ return chain({ error:null, data: [] }); }
    };
  };

  var _chColor = chMyColor, _chTurn = chIsMyTurn, _xoMark = xoMyMark, _c4Slot = c4MySlot,
      _dmSlot = dMySlot, _domSlot = domMySlot, _bgSlot = bgMySlot, _otSlot = otMySlot;
  chMyColor = function(){ return (L.on && CH_GAME) ? (CH_GAME.turn || 'w') : _chColor(); };
  chIsMyTurn = function(){ return L.on ? !!(CH_GAME && CH_GAME.status === 'active') : _chTurn(); };
  xoMyMark = function(){ return (L.on && XO_GAME) ? XO_GAME.turn : _xoMark(); };
  c4MySlot = function(){ return (L.on && C4) ? C4.turn : _c4Slot(); };
  dMySlot = function(){ return (L.on && D) ? D.turn : _dmSlot(); };
  domMySlot = function(){ return (L.on && DOM) ? DOM.turn : _domSlot(); };
  bgMySlot = function(){ return (L.on && BG) ? (BG.turn || 1) : _bgSlot(); };
  otMySlot = function(){ return (L.on && OT) ? OT.turn : _otSlot(); };

  keys.forEach(function(k){
    var name = refs[k].r;
    var fn = window[name];
    if(typeof fn !== 'function') return;
    window[name] = function(){
      var out = fn.apply(this, arguments);
      if(L.on){
        try{ var cur = refs[k].get(); if(cur){ L.g[k] = cur; save(); } }catch(e){}
      }
      return out;
    };
  });
  keys.forEach(function(k){
    var name = refs[k].ld;
    var fn = window[name];
    if(typeof fn !== 'function') return;
    window[name] = function(){
      if(L.on) return Promise.resolve();
      return fn.apply(this, arguments);
    };
  });

  function enter(){
    L.on = true;
    keys.forEach(function(k){
      var cur = null;
      try{ cur = refs[k].get(); }catch(e){}
      var st = L.g[k] || (cur ? JSON.parse(JSON.stringify(cur)) : null);
      if(!st) return;
      L.g[k] = st;
      try{ refs[k].set(st); }catch(e){}
      try{ window[refs[k].r]({}); }catch(e){}
    });
    save(); syncUI();
  }
  function exit(){
    L.on = false; save(); syncUI();
    keys.forEach(function(k){ try{ window[refs[k].ld](); }catch(e){} });
  }

  var btns = [];
  ['chNew','xoNew','c4New','dmNew','domNew','bgNew','otNew'].forEach(function(id){
    var a = document.getElementById(id);
    if(!a || !a.parentNode) return;
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'localmode';
    b.addEventListener('click', function(){ if(L.on) exit(); else enter(); });
    a.parentNode.insertBefore(b, a.nextSibling);
    btns.push(b);
  });
  function syncUI(){
    btns.forEach(function(b){
      b.textContent = L.on ? '🌐 ارجع أونلاين' : '🎮 على نفس الجهاز';
      b.classList.toggle('on', L.on);
      b.title = L.on ? 'اللعبة محفوظة على الجهاز ده بس — من غير نت' : 'العبوا سوا على نفس الموبايل من غير نت';
    });
  }
  window.__localMode = L;
  window.__localEnter = enter;
  window.__localExit = exit;
  syncUI();
  if(L.on){ try{ enter(); }catch(e){} }
})();

/* ===== دفعة ٥١: سوايب للرجوع من الشات للحيط (٢٣١) ===== */
(function(){
  var sx = 0, sy = 0, armed = false;
  function chatPanel(){ return document.getElementById('chatPanel'); }
  function blocked(el){
    return !!(el && el.closest && el.closest('.imgviewer,.sheet,.csheet,.vsheet,#imgStage'));
  }
  document.addEventListener('touchstart', function(e){
    armed = false;
    var p = chatPanel();
    if(!p || !e.touches || e.touches.length !== 1) return;
    if(!p.contains(e.target) || blocked(e.target)) return;
    sx = e.touches[0].clientX; sy = e.touches[0].clientY; armed = true;
  }, { passive:true });
  document.addEventListener('touchend', function(e){
    if(!armed) return;
    armed = false;
    var t = e.changedTouches && e.changedTouches[0];
    if(!t) return;
    var dx = t.clientX - sx, dy = t.clientY - sy;
    if(window.__msgSwiped && Date.now() - window.__msgSwiped < 500) return;   /* سحب رد على رسالة مش تبديل تاب */
    if(dx > 70 && Math.abs(dy) < 55){
      var f = document.getElementById('tabFeed');
      if(f) f.click();
    }
  }, { passive:true });
})();

/* ===== دفعة ٥٢: الأرقام في شريط الإحصائيات تعد تصاعدي (١٨٤) ===== */
(function(){
  var AR = '٠١٢٣٤٥٦٧٨٩';
  function toLatin(s){
    return String(s || '').replace(/[٠-٩]/g, function(d){ return String(AR.indexOf(d)); });
  }
  function countUp(el, to, dur){
    var start = performance.now();
    function frame(t){
      var k = Math.min(1, (t - start) / dur);
      var v = Math.round(to * (1 - Math.pow(1 - k, 3)));
      el.textContent = arNum(v);
      if(k < 1) requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }
  function run(){
    var strip = document.getElementById('statsStrip');
    if(!strip) return 0;
    var bs = strip.querySelectorAll('b');
    var n = 0;
    Array.prototype.forEach.call(bs, function(el, i){
      var v = Number(toLatin(el.textContent).replace(/[^0-9]/g, ''));
      if(!isFinite(v) || v <= 0) return;
      el.textContent = arNum(0);
      setTimeout(function(){ countUp(el, v, 620); }, i * 70);
      n++;
    });
    return n;
  }
  window.__statsCountUp = run;
  var _paint = paintStats, lastSig = null;
  paintStats = function(){
    var out = _paint.apply(this, arguments);
    try{
      if(matchMedia('(prefers-reduced-motion: reduce)').matches) return out;
      var strip = document.getElementById('statsStrip');
      if(!strip) return out;
      var sig = Array.prototype.map.call(strip.querySelectorAll('b'), function(b){ return b.textContent; }).join('|');
      if(sig === lastSig) return out;
      lastSig = sig;
      run();
    }catch(e){}
    return out;
  };
})();

/* ===== دفعة ٥٣: منع الأنيميشن المزدوج عند التبديل السريع (١٨٧) ===== */
(function(){
  var PANELS = ['feedPanel','chatPanel','gamesPanel','chessPanel','xoPanel','c4Panel','dmPanel','domPanel','bgPanel','otPanel'];
  var last = 0;
  function guard(){
    var now = Date.now();
    var quick = (now - last) < 250;
    last = now;
    PANELS.forEach(function(id){
      var el = document.getElementById(id);
      if(!el) return;
      el.style.animation = quick ? 'none' : '';
    });
    return quick;
  }
  document.addEventListener('click', function(e){
    var t = e.target && e.target.closest ? e.target.closest('.tab, [data-go]') : null;
    if(t) setTimeout(guard, 0);
  }, true);
  window.__tabAnimGuard = guard;
})();

/* ===== دفعة ٥٦: سحب لتحت للتحديث (٢٣٥) ===== */
(function(){
  var startY = 0, pulling = false, dist = 0, MAX = 90, TRIG = 45, ind = null;
  function indicator(){
    if(ind) return ind;
    ind = document.createElement('div');
    ind.className = 'ptr';
    ind.id = 'ptrInd';
    ind.innerHTML = '<span>اسحب للتحديث</span>';
    document.body.appendChild(ind);
    return ind;
  }
  function feedVisible(){
    var f = document.getElementById('feedPanel');
    return !!f && getComputedStyle(f).display !== 'none';
  }
  function atTop(){
    return (window.scrollY || document.documentElement.scrollTop || 0) <= 0;
  }
  function show(d){
    var el = indicator();
    el.classList.add('on');
    el.style.transform = 'translate(-50%,' + Math.round(d) + 'px)';
    el.style.opacity = String(Math.min(1, d / TRIG));
    el.firstChild.textContent = d >= TRIG ? 'سيب للتحديث' : 'اسحب للتحديث';
  }
  function hide(){
    if(!ind) return;
    ind.classList.remove('on');
    ind.style.transform = '';
    ind.style.opacity = '';
  }
  async function doRefresh(){
    var el = indicator();
    el.classList.add('on');
    el.style.transform = 'translate(-50%,' + TRIG + 'px)';
    el.style.opacity = '1';
    el.firstChild.textContent = 'بنحدّث…';
    try{ if(typeof loadPosts === 'function') await loadPosts(); }catch(e){}
    try{ if(typeof refreshTimes === 'function') refreshTimes(); }catch(e){}
    setTimeout(hide, 500);
    return true;
  }
  document.addEventListener('touchstart', function(e){
    if(!feedVisible() || !atTop() || !e.touches || e.touches.length !== 1) return;
    var t = e.target;
    if(t && t.closest && t.closest('.sheet,.csheet,.vsheet,#imgStage,.chat-body')) return;
    startY = e.touches[0].clientY; pulling = true; dist = 0;
  }, { passive:true });
  document.addEventListener('touchmove', function(e){
    if(!pulling || !e.touches || !e.touches.length) return;
    var dy = e.touches[0].clientY - startY;
    if(dy <= 0){ pulling = false; hide(); return; }
    dist = Math.min(MAX, dy * 0.5);
    show(dist);
  }, { passive:true });
  document.addEventListener('touchend', function(){
    if(!pulling) return;
    pulling = false;
    if(dist >= TRIG) doRefresh(); else hide();
  }, { passive:true });
  window.__ptr = { show: show, hide: hide, refresh: doRefresh };
})();

/* ===== دفعة ٦١: شيل السطر المكرر «آخر مرة اتكلمتوا» (٢٨٣) ===== */
(function(){
  function kill(){
    var e = document.getElementById('lastTalk');
    if(e && e.parentNode) e.parentNode.removeChild(e);
  }
  kill();
  try{
    new MutationObserver(function(){ if(document.getElementById('lastTalk')) kill(); })
      .observe(document.body, { childList:true, subtree:true });
  }catch(e){}
  window.paintLastTalk = function(){ kill(); return 0; };
  window.__killLastTalk = kill;
})();

/* ===== v5c11 — ١٨٢ شيمر على الصور وهي بتتحمل ===== */
(function(){
  function mark(im){
    if(!im || im.tagName!=='IMG' || im.dataset.shim) return;
    im.dataset.shim='1';
    if(!im.complete || !im.naturalWidth){ im.classList.add('img-ld'); }
    var done=function(){ im.classList.remove('img-ld'); };
    im.addEventListener('load',done);
    im.addEventListener('error',done);
  }
  function scan(){
    var imgs=document.images||[];
    for(var i=0;i<imgs.length;i++) mark(imgs[i]);
  }
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded', scan);
  else scan();
  setTimeout(scan, 900); setTimeout(scan, 2600);
  if(window.MutationObserver){ new MutationObserver(scan).observe(document.documentElement,{childList:true,subtree:true}); }
})();

/* ===== v5c12 — ١٧٣ رجوع للحيط من الشات ===== */
(function(){
  var b=document.getElementById('chatBack');
  if(!b) return;
  b.addEventListener('click', function(){
    var f=document.getElementById('bnFeed');
    if(f) f.click();
  });
})();

/* ===== v5c13 — ٩٣ معاينة صورة الشات قبل الإرسال ===== */
(function(){
  var inp=document.getElementById('chatInput');
  var file=document.getElementById('chatFile');
  if(!inp || !file) return;
  var wrap=null;
  function clear(){
    if(wrap){ if(wrap._u){ try{ URL.revokeObjectURL(wrap._u); }catch(e){} } if(wrap.parentNode) wrap.remove(); wrap=null; }
  }
  function show(f){
    clear();
    if(!f || !/^image\//.test(f.type||'')) return;
    wrap=document.createElement('div');
    wrap.className='chat-prev';
    var im=document.createElement('img'); im.alt='';
    var u=URL.createObjectURL(f); wrap._u=u; im.src=u;
    var x=document.createElement('button');
    x.type='button'; x.className='chat-prev-x'; x.setAttribute('aria-label','شيل الصورة'); x.textContent='✕';
    x.addEventListener('click', function(){
      window.pendingChatImage=null;
      inp.placeholder='اكتب رسالة…';
      clear();
    });
    wrap.appendChild(im); wrap.appendChild(x);
    var host=file.parentElement || inp.parentElement;
    if(host && host.parentElement) host.parentElement.insertBefore(wrap, host);
  }
  file.addEventListener('change', function(){ setTimeout(function(){ show(window.pendingChatImage); }, 0); });
  try{
    new MutationObserver(function(){
      if(wrap && (inp.placeholder||'').indexOf('صورة جاهزة')<0) clear();
    }).observe(inp, {attributes:true, attributeFilter:['placeholder']});
  }catch(e){}
})();

/* ===== ٢٤٥: تاب لعبة من غير ماتش — حالة فاضية واضحة + زر «ابدأ لعبة» ===== */
(function(){
  var games = [
    { p:'chessPanel', obj:function(){ return window.CH_GAME; }, fn:'chLoad' },
    { p:'xoPanel',    obj:function(){ return window.XO_GAME; }, fn:'xoLoad' },
    { p:'c4Panel',    obj:function(){ return window.C4; },      fn:'c4Load' },
    { p:'dmPanel',    obj:function(){ return window.D; },       fn:'dmLoad' },
    { p:'domPanel',   obj:function(){ return window.DOM; },     fn:'domLoad' },
    { p:'bgPanel',    obj:function(){ return window.BG; },      fn:'bgLoad' },
    { p:'otPanel',    obj:function(){ return window.OT; },      fn:'otLoad' }
  ];
  games.forEach(function(g){
    var panel = document.getElementById(g.p);
    if(!panel || panel.querySelector('.game-empty')) return;
    var card = panel.querySelector('.card') || panel;
    var box = document.createElement('div');
    box.className = 'game-empty';
    box.hidden = true;
    var ico = document.createElement('div'); ico.className = 'ge-ico'; ico.textContent = '🎮';
    var t = document.createElement('div'); t.className = 'ge-t'; t.textContent = 'لسه مفيش ماتش هنا';
    var s = document.createElement('div'); s.className = 'ge-s'; s.textContent = 'ابدأ واحد وهتلاقي الخصم مستنيك';
    var b = document.createElement('button');
    b.type = 'button'; b.className = 'ge-btn'; b.textContent = 'ابدأ لعبة';
    b.addEventListener('click', function(){
      var fn = window[g.fn];
      if(typeof fn === 'function') fn();
    });
    box.appendChild(ico); box.appendChild(t); box.appendChild(s); box.appendChild(b);
    card.insertBefore(box, card.firstChild);
    g.el = box;
  });
  function sync(){
    games.forEach(function(g){
      if(!g.el) return;
      var has = false;
      try { has = !!g.obj(); } catch(e) { has = false; }
      g.el.hidden = has;
    });
  }
  ['renderChess','renderXo','renderC4','renderDm','renderDom','renderBg','renderOt'].forEach(function(name){
    var fn = window[name];
    if(typeof fn !== 'function') return;
    window[name] = function(){ var r = fn.apply(this, arguments); try{ sync(); }catch(e){} return r; };
  });
  window.__syncGameEmpty = sync;
  try { sync(); } catch(e) {}
})();
/* ===== ٨٩ زر «نزّل لآخر رسالة» · ٢٤٤ اقتراح أول رسالة · ١١٦ حالة زرار الإرسال ===== */
(function(){
  var D=document;
  function $(id){ return D.getElementById(id); }
  /* ٢٤٤: ضغطة على الاقتراح تحط النص في الحقل */
  D.addEventListener('click', function(e){
    var b=e.target.closest ? e.target.closest('[data-firstmsg]') : null;
    if(!b) return;
    var inp=$('chatInput'); if(!inp) return;
    inp.value=b.getAttribute('data-firstmsg');
    inp.dispatchEvent(new Event('input',{bubbles:true}));
    inp.focus();
  });
  /* ٨٩: زرار ينزّلك لآخر الرسايل لما تكون فوق */
  function bootToBottom(){
    var body=$('chatBody'); if(!body || body.dataset.tb) return;
    body.dataset.tb='1';
    var b=D.createElement('button');
    b.id='toBottom'; b.type='button'; b.className='to-bottom'; b.textContent='↓ آخر الرسايل';
    (body.parentNode||D.body).appendChild(b);
    function upd(){
      var gap=body.scrollHeight - body.scrollTop - body.clientHeight;
      b.classList.toggle('on', gap > 160);
    }
    body.addEventListener('scroll', upd, { passive:true });
    b.addEventListener('click', function(){ body.scrollTop = body.scrollHeight; setTimeout(upd,60); });
    setInterval(upd, 1500); upd();
  }
  /* ١١٦: زرار الإرسال مخفي من أول ما تفتح — قبل كده كان بيفضل باهت ٤٥٪ */
  function syncSend(){
    var inp=$('chatInput'), b=$('chatBtn');
    if(inp && b) b.classList.toggle('hide-send', !inp.value.trim());
  }
  D.addEventListener('DOMContentLoaded', function(){ bootToBottom(); syncSend(); });
  setTimeout(function(){ bootToBottom(); syncSend(); }, 1200);
  setTimeout(function(){ bootToBottom(); syncSend(); }, 3000);
})();
/* ===== ١٧٢ ضغط مطوّل على تاب الألعاب يفتح اختيار اللعبة ===== */
(function(){
  var D=document;
  function init(){
    var t=D.getElementById('tabGames');
    if(!t || t.dataset.lp) return;
    t.dataset.lp='1';
    var timer=0;
    t.addEventListener('pointerdown', function(){
      clearTimeout(timer);
      timer=setTimeout(function(){
        var g=D.getElementById('gamesPanel');
        if(g) g.style.display='block';
        var list=g ? g.querySelector('.glist') : null;
        if(list && list.scrollIntoView) list.scrollIntoView({behavior:'smooth', block:'center'});
        try{ if(navigator.vibrate) navigator.vibrate(12); }catch(e){}
      }, 520);
    }, { passive:true });
    ['pointerup','pointercancel','pointermove','pointerleave'].forEach(function(ev){
      t.addEventListener(ev, function(){ clearTimeout(timer); }, { passive:true });
    });
  }
  D.addEventListener('DOMContentLoaded', init);
  setTimeout(init, 1200); setTimeout(init, 3000);
})();
/* ===== ٣١ تثبيت بوست فوق الحيط ===== */
(function(){
  var D=document;
  function applyPin(){
    var id=null; try{ id=localStorage.getItem('m_pin'); }catch(e){}
    var feed=D.getElementById('feed'); if(!feed) return;
    Array.prototype.forEach.call(feed.querySelectorAll('.card.pinned'), function(c){
      c.classList.remove('pinned');
      var b=c.querySelector('.pin-badge'); if(b) b.remove();
    });
    if(!id) return;
    var card=feed.querySelector('.card[data-post="'+id+'"]');
    if(!card) return;
    card.classList.add('pinned');
    var badge=D.createElement('div'); badge.className='pin-badge'; badge.textContent='📌 مثبّت';
    card.insertBefore(badge, card.firstChild);
    if(feed.firstElementChild!==card) feed.insertBefore(card, feed.firstElementChild);
    var mb=D.getElementById('pmPin');
    if(mb) mb.textContent='📌 شيل التثبيت';
  }
  window.__applyPin=applyPin;
  var _rf=window.renderFeed;
  if(typeof _rf==='function'){
    window.renderFeed=function(){ var r=_rf.apply(null,arguments); setTimeout(applyPin,60); return r; };
  }
  D.addEventListener('DOMContentLoaded', function(){ setTimeout(applyPin,1200); });
  setTimeout(applyPin, 2000); setTimeout(applyPin, 3500);
})();
/* ===== ٢: تطبيق الثيم المحفوظ من أول لحظة (قبل أي فتح للبروفايل) ===== */
(function(){
  try{
    var t = localStorage.getItem('m_theme');
    if(t === 'dark' || t === 'light') document.documentElement.setAttribute('data-theme', t);
  }catch(e){}
})();

/* ===== ٧٤: استخراج صورة من الفيديو — تنزيل PNG بجودة الفريم الأصلي + تفتح في كومپوزر النشر ===== */
(function(){
  var ICON='<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 8.5h3l1.4-2h8.2l1.4 2h3v10.5h-17z"/><circle cx="12" cy="13.4" r="3.2"/></svg>';
  function frameShot(video){
    var w = video.videoWidth || 0, h = video.videoHeight || 0;
    if(!w || !h) return Promise.reject(new Error('no-frame'));
    var c = document.createElement('canvas'); c.width = w; c.height = h;
    c.getContext('2d').drawImage(video, 0, 0, w, h);
    return new Promise(function(res){ c.toBlob(function(b){ res({ blob:b, w:w, h:h }); }, 'image/png'); });
  }
  function openComposer(){
    var fab = document.getElementById('fabCompose');
    if(fab && fab.style.display !== 'none'){ fab.click(); return true; }
    var bn = document.getElementById('bnFeed'); if(bn) bn.click();
    setTimeout(function(){ var f2 = document.getElementById('fabCompose'); if(f2) f2.click(); }, 260);
    return true;
  }
  async function grab(video){
    try{
      var f = await frameShot(video);
      if(!f.blob) return;
      var name = 'frame-' + Date.now() + '.png';
      var url = URL.createObjectURL(f.blob);
      var a = document.createElement('a'); a.href = url; a.download = name;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function(){ URL.revokeObjectURL(url); }, 30000);
      var file = new File([f.blob], name, { type:'image/png' });
      openComposer();
      setTimeout(function(){ if(typeof addCmpFiles === 'function') addCmpFiles([file], 'image'); }, 520);
      window.__lastFrame = { w:f.w, h:f.h, bytes:f.blob.size, name:name };
    }catch(e){}
  }
  function addButtons(){
    [].forEach.call(document.querySelectorAll('#feed video.pvid, #feed video'), function(v){
      if(v.dataset.frameBtn) return;
      v.dataset.frameBtn = '1';
      var b = document.createElement('button');
      b.type='button'; b.className='frame-btn';
      b.innerHTML = ICON + '<span>صورة من الفيديو</span>';
      b.addEventListener('click', function(e){ e.preventDefault(); e.stopPropagation(); grab(v); });
      (v.parentElement || v).appendChild(b);
    });
  }
  var mo = new MutationObserver(function(){ clearTimeout(mo._t); mo._t = setTimeout(addButtons, 300); });
  function boot(){ var f = document.getElementById('feed'); if(f) mo.observe(f, { childList:true, subtree:true }); addButtons(); }
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
  window.__frameGrab = grab;
})();

/* ===== ١٠٤: شارة رقم على تاب الشات (قرار الأب 2026-12-21: (ب) شارة بس · صفر عند فتح التاب) ===== */
(function(){
  var $ = function(id){ return document.getElementById(id); };
  var AR = '٠١٢٣٤٥٦٧٨٩';
  function ar(n){ return String(n).replace(/\d/g, function(d){ return AR[+d]; }); }
  function other(){ return (typeof HER_ID !== 'undefined' && HER_ID) ? HER_ID : null; }
  function seenAt(){
    try{ var v = parseInt(localStorage.getItem('m_chat_seen_at') || '0', 10); return isNaN(v) ? 0 : v; }catch(e){ return 0; }
  }
  function markSeen(){
    var t = Date.now();
    try{
      var list = (typeof msgs !== 'undefined' && msgs) ? msgs : [];
      list.forEach(function(m){
        if(!m || !m.created_at) return;
        var ts = new Date(m.created_at).getTime();
        if(ts > t) t = ts + 1;      /* رسالة ختمها في المستقبل ما تفضلش عالقة في العدّاد */
      });
    }catch(e){}
    try{ localStorage.setItem('m_chat_seen_at', String(t)); }catch(e){}
  }
  function count(){
    try{
      var o = other(); if(!o) return 0;
      var since = seenAt(); if(!since) return 0;
      var list = (typeof msgs !== 'undefined' && msgs) ? msgs : [];
      return list.filter(function(m){
        return m && m.sender === o && m.created_at && new Date(m.created_at).getTime() > since;
      }).length;
    }catch(e){ return 0; }
  }
  function hide(){
    var b = $('chatBadge'); if(b && b.parentNode) b.parentNode.removeChild(b);
  }
  function paint(){
    var bn = $('bnChat'); if(!bn) return;
    var n = count();
    if(!n){ hide(); return; }
    var b = $('chatBadge');
    if(!b){
      b = document.createElement('span');
      b.id = 'chatBadge'; b.className = 'chat-badge';
      b.setAttribute('aria-label', 'رسايل جديدة');
      bn.appendChild(b);
    }
    b.textContent = n > 9 ? '٩+' : ar(n);
  }
  window.__chatBadgePaint = paint;
  window.__chatBadgeCount = count;
  document.addEventListener('click', function(e){
    var t = e.target && e.target.closest ? e.target.closest('#bnChat') : null;
    if(!t) return;
    markSeen();                    /* الرقم يتصفّر أول ما التاب يتفتح (مش لما تتقرا الرسالة) */
    hide();
    setTimeout(paint, 900);
  }, true);
  function boot(){
    if(!seenAt()) markSeen();      /* أول زيارة: اللي فات مش جديد */
    paint(); setTimeout(paint, 1500); setTimeout(paint, 4000);
  }
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();

/* ===== ١٠٥: زرار «ابعت لينك الموقع» (قرار الأب 2026-12-21: (أ) لينك بس — مفيش لوكيشن) ===== */
(function(){
  var URL_SITE = 'https://abdallah-elsaid-eg.github.io/m/';
  var ICON = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 15.5V3.6"/><path d="M8.2 7.4 12 3.6l3.8 3.8"/><path d="M5 13.4v5.2a1.8 1.8 0 0 0 1.8 1.8h10.4a1.8 1.8 0 0 0 1.8-1.8v-5.2"/></svg>';
  function note(txt){
    var m = document.getElementById('profMsg');
    if(m){ m.textContent = txt; setTimeout(function(){ if(m.textContent === txt) m.textContent = ''; }, 4000); }
  }
  function copyFallback(){
    var ta = document.createElement('textarea');
    ta.value = URL_SITE; ta.setAttribute('readonly','');
    ta.style.position = 'fixed'; ta.style.opacity = '0'; ta.style.top = '0';
    document.body.appendChild(ta); ta.select();
    var ok = false;
    try{ ok = document.execCommand('copy'); }catch(e){ ok = false; }
    ta.remove();
    note(ok ? 'اتنسخ لينك الموقع — ابعته لأي حد' : 'لينك الموقع: ' + URL_SITE);
  }
  function share(){
    try{
      if(navigator.share){
        navigator.share({ title:'ذكرياتنا', text:'موقعنا — ذكرياتنا', url:URL_SITE })
          .then(function(){ note('اتفتح اختيار المشاركة'); }, function(){ copyFallback(); });
        return;
      }
    }catch(e){}
    if(navigator.clipboard && navigator.clipboard.writeText){
      navigator.clipboard.writeText(URL_SITE).then(function(){ note('اتنسخ لينك الموقع'); }, copyFallback);
      return;
    }
    copyFallback();
  }
  function boot(){
    var anchor = document.getElementById('aboutBtn');
    if(!anchor || document.getElementById('shareSite')) return;
    var b = document.createElement('button');
    b.id = 'shareSite'; b.type = 'button'; b.className = 'prof-link';
    b.innerHTML = ICON + '<span>ابعت لينك الموقع</span>';
    b.addEventListener('click', share);
    anchor.parentNode.insertBefore(b, anchor);
  }
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
  window.__shareSite = share;
})();

/* ===== ١٧٦: كود QR للموقع في البروفايل (اتولّد واتأكد إنه بيتقرا بـ OpenCV قبل الرفع) ===== */
(function(){
  var QR = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 45 45" width="180" height="180" role="img" aria-label="كود QR للموقع" shape-rendering="crispEdges"><rect width="45" height="45" fill="#ffffff"/><path fill="#1b1517" d="M8 8h7v1h-7zM16 8h2v1h-2zM19 8h1v1h-1zM21 8h1v1h-1zM26 8h3v1h-3zM30 8h7v1h-7zM8 9h1v1h-1zM14 9h1v1h-1zM16 9h2v1h-2zM20 9h2v1h-2zM24 9h3v1h-3zM30 9h1v1h-1zM36 9h1v1h-1zM8 10h1v1h-1zM10 10h3v1h-3zM14 10h1v1h-1zM17 10h7v1h-7zM27 10h1v1h-1zM30 10h1v1h-1zM32 10h3v1h-3zM36 10h1v1h-1zM8 11h1v1h-1zM10 11h3v1h-3zM14 11h1v1h-1zM16 11h2v1h-2zM20 11h3v1h-3zM25 11h3v1h-3zM30 11h1v1h-1zM32 11h3v1h-3zM36 11h1v1h-1zM8 12h1v1h-1zM10 12h3v1h-3zM14 12h1v1h-1zM17 12h1v1h-1zM19 12h6v1h-6zM27 12h1v1h-1zM30 12h1v1h-1zM32 12h3v1h-3zM36 12h1v1h-1zM8 13h1v1h-1zM14 13h1v1h-1zM17 13h3v1h-3zM21 13h2v1h-2zM26 13h3v1h-3zM30 13h1v1h-1zM36 13h1v1h-1zM8 14h7v1h-7zM16 14h1v1h-1zM18 14h1v1h-1zM20 14h1v1h-1zM22 14h1v1h-1zM24 14h1v1h-1zM26 14h1v1h-1zM28 14h1v1h-1zM30 14h7v1h-7zM16 15h1v1h-1zM19 15h2v1h-2zM25 15h2v1h-2zM28 15h1v1h-1zM8 16h1v1h-1zM10 16h2v1h-2zM13 16h3v1h-3zM18 16h1v1h-1zM20 16h1v1h-1zM23 16h5v1h-5zM30 16h1v1h-1zM33 16h1v1h-1zM35 16h2v1h-2zM8 17h3v1h-3zM12 17h1v1h-1zM15 17h1v1h-1zM17 17h3v1h-3zM21 17h1v1h-1zM24 17h1v1h-1zM26 17h7v1h-7zM36 17h1v1h-1zM8 18h1v1h-1zM13 18h2v1h-2zM16 18h2v1h-2zM19 18h1v1h-1zM21 18h1v1h-1zM25 18h2v1h-2zM29 18h2v1h-2zM34 18h2v1h-2zM9 19h1v1h-1zM11 19h3v1h-3zM16 19h1v1h-1zM19 19h5v1h-5zM26 19h1v1h-1zM30 19h1v1h-1zM36 19h1v1h-1zM10 20h2v1h-2zM13 20h5v1h-5zM19 20h1v1h-1zM25 20h1v1h-1zM28 20h1v1h-1zM33 20h2v1h-2zM8 21h2v1h-2zM11 21h3v1h-3zM15 21h1v1h-1zM17 21h7v1h-7zM25 21h1v1h-1zM27 21h1v1h-1zM30 21h1v1h-1zM34 21h3v1h-3zM8 22h1v1h-1zM12 22h1v1h-1zM14 22h2v1h-2zM19 22h2v1h-2zM22 22h1v1h-1zM24 22h4v1h-4zM29 22h1v1h-1zM34 22h3v1h-3zM8 23h2v1h-2zM12 23h2v1h-2zM15 23h1v1h-1zM18 23h1v1h-1zM21 23h1v1h-1zM28 23h2v1h-2zM31 23h2v1h-2zM35 23h1v1h-1zM8 24h2v1h-2zM14 24h2v1h-2zM19 24h1v1h-1zM27 24h3v1h-3zM31 24h3v1h-3zM35 24h1v1h-1zM10 25h2v1h-2zM15 25h2v1h-2zM21 25h1v1h-1zM23 25h1v1h-1zM25 25h1v1h-1zM28 25h1v1h-1zM31 25h1v1h-1zM33 25h3v1h-3zM8 26h1v1h-1zM14 26h1v1h-1zM18 26h1v1h-1zM23 26h3v1h-3zM28 26h2v1h-2zM34 26h1v1h-1zM11 27h1v1h-1zM13 27h1v1h-1zM15 27h1v1h-1zM19 27h1v1h-1zM24 27h2v1h-2zM29 27h1v1h-1zM31 27h1v1h-1zM34 27h1v1h-1zM9 28h2v1h-2zM12 28h1v1h-1zM14 28h1v1h-1zM17 28h1v1h-1zM19 28h3v1h-3zM25 28h10v1h-10zM16 29h1v1h-1zM20 29h3v1h-3zM24 29h1v1h-1zM26 29h1v1h-1zM28 29h1v1h-1zM32 29h5v1h-5zM8 30h7v1h-7zM16 30h6v1h-6zM26 30h3v1h-3zM30 30h1v1h-1zM32 30h2v1h-2zM35 30h1v1h-1zM8 31h1v1h-1zM14 31h1v1h-1zM16 31h1v1h-1zM18 31h3v1h-3zM24 31h1v1h-1zM26 31h1v1h-1zM28 31h1v1h-1zM32 31h2v1h-2zM35 31h1v1h-1zM8 32h1v1h-1zM10 32h3v1h-3zM14 32h1v1h-1zM17 32h2v1h-2zM22 32h1v1h-1zM25 32h1v1h-1zM28 32h5v1h-5zM34 32h1v1h-1zM8 33h1v1h-1zM10 33h3v1h-3zM14 33h1v1h-1zM16 33h1v1h-1zM19 33h1v1h-1zM22 33h3v1h-3zM27 33h3v1h-3zM31 33h3v1h-3zM36 33h1v1h-1zM8 34h1v1h-1zM10 34h3v1h-3zM14 34h1v1h-1zM16 34h1v1h-1zM18 34h1v1h-1zM20 34h1v1h-1zM22 34h1v1h-1zM24 34h1v1h-1zM28 34h1v1h-1zM31 34h1v1h-1zM34 34h1v1h-1zM36 34h1v1h-1zM8 35h1v1h-1zM14 35h1v1h-1zM17 35h1v1h-1zM20 35h5v1h-5zM28 35h6v1h-6zM35 35h1v1h-1zM8 36h7v1h-7zM16 36h2v1h-2zM20 36h3v1h-3zM24 36h1v1h-1zM26 36h1v1h-1zM28 36h1v1h-1zM31 36h1v1h-1zM35 36h1v1h-1z"/></svg>';
  function boot(){
    var card = document.querySelector('.prof-card');
    /* الزرار القديم كان بيفتح شيت فاضي (مكتبة QR مش محمّلة) — بيتشال، والكود بقى ظاهر على طول */
    [0, 1200, 2400, 4000, 6000].forEach(function(t){
      setTimeout(function(){
        var oldBtn = document.getElementById('qrBtn');
        if(oldBtn && oldBtn.parentNode) oldBtn.parentNode.removeChild(oldBtn);
      }, t);
    });
    if(!card || document.getElementById('qrSite')) return;
    var box = document.createElement('div');
    box.id = 'qrSite'; box.className = 'qr-site';
    box.innerHTML = '<h4>امسح الكود تفتح الموقع</h4><div class="qr-img">' + QR + '</div>' +
      '<p class="qr-cap">افتح الكاميرا من موبايلك وسيبه يقرا الكود</p>';
    var anchor = document.getElementById('aboutBtn');
    if(anchor && anchor.parentNode === card) card.insertBefore(box, anchor);
    else card.appendChild(box);
  }
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
/* ===== ١٣: أيقونات SVG موحّدة بدل الإيموجي في الأزرار ===== */
(function(){
  var S = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">';
  var MAP = {
    '\u2B06': S+'<path d="M12 19V6"/><path d="M6.5 11.5 12 6l5.5 5.5"/></svg>',            /* ⬆ */
    '\u2191': S+'<path d="M12 19V6"/><path d="M6.5 11.5 12 6l5.5 5.5"/></svg>',            /* ↑ */
    '\u2B07': S+'<path d="M12 5v13"/><path d="M6.5 12.5 12 18l5.5-5.5"/></svg>',            /* ⬇ */
    '\u2193': S+'<path d="M12 5v13"/><path d="M6.5 12.5 12 18l5.5-5.5"/></svg>',            /* ↓ */
    '\u2192': S+'<path d="M5 12h13"/><path d="M12.5 6.5 18 12l-5.5 5.5"/></svg>',           /* → */
    '\u2190': S+'<path d="M19 12H6"/><path d="M11.5 6.5 6 12l5.5 5.5"/></svg>',             /* ← */
    '\u2715': S+'<path d="M6.5 6.5l11 11"/><path d="M17.5 6.5l-11 11"/></svg>',             /* ✕ */
    '\u2B50': S+'<path d="m12 4.6 2.3 4.9 5.2.7-3.8 3.7.9 5.2-4.6-2.5-4.6 2.5.9-5.2L4.5 10.2l5.2-.7z"/></svg>', /* ⭐ */
    '\u2606': S+'<path d="m12 4.6 2.3 4.9 5.2.7-3.8 3.7.9 5.2-4.6-2.5-4.6 2.5.9-5.2L4.5 10.2l5.2-.7z"/></svg>', /* ☆ */
    '\u2699': S+'<circle cx="12" cy="12" r="3.1"/><path d="M12 3.4v2.2M12 18.4v2.2M20.6 12h-2.2M5.6 12H3.4M18.1 5.9l-1.6 1.6M7.5 16.5l-1.6 1.6M18.1 18.1l-1.6-1.6M7.5 7.5 5.9 5.9"/></svg>', /* ⚙ */
    '\uD83D\uDD0D': S+'<circle cx="11" cy="11" r="6.2"/><path d="m16.2 16.2 3.6 3.6"/></svg>', /* 🔍 */
    '\uD83D\uDD0A': S+'<path d="M4.5 9.5h3l4-3.2v11.4l-4-3.2h-3z"/><path d="M15.5 9.2a4 4 0 0 1 0 5.6"/><path d="M17.9 6.8a7.4 7.4 0 0 1 0 10.4"/></svg>', /* 🔊 */
    '\uD83D\uDD17': S+'<path d="M10.2 13.8a3.6 3.6 0 0 0 5.1 0l2.6-2.6a3.6 3.6 0 1 0-5.1-5.1l-1.2 1.2"/><path d="M13.8 10.2a3.6 3.6 0 0 0-5.1 0l-2.6 2.6a3.6 3.6 0 1 0 5.1 5.1l1.2-1.2"/></svg>', /* 🔗 */
    '\uD83C\uDFF7': S+'<path d="M4.8 12.2 11 6h7.2v7.2L12 19.4z"/><circle cx="14.4" cy="9.6" r="1.1"/></svg>', /* 🏷 */
    '\uD83C\uDFA4': S+'<rect x="9.2" y="3.4" width="5.6" height="10.4" rx="2.8"/><path d="M5.8 11.6a6.2 6.2 0 0 0 12.4 0"/><path d="M12 17.8v2.8"/></svg>', /* 🎤 */
    '\uD83D\uDE42': S+'<circle cx="12" cy="12" r="8.2"/><path d="M9 14.4a3.6 3.6 0 0 0 6 0"/><path d="M9.2 9.6h.01M14.8 9.6h.01"/></svg>', /* 🙂 */
    '\uD83D\uDCEC': S+'<path d="M21 4 3 11l7 2.6L12.6 21z"/><path d="M10 13.6 21 4"/></svg>', /* 📬 (placeholder, unused) */
    '\u27A4': S+'<path d="M20.5 3.5 3.8 10.2l6.6 2.4 2.4 6.6z"/><path d="m10.4 12.6 10.1-9.1"/></svg>', /* ➤ */
    '\u2615': S+'<path d="M4.6 8.6h11v6.2a4 4 0 0 1-4 4h-3a4 4 0 0 1-4-4z"/><path d="M15.6 10.4h1.8a2.4 2.4 0 0 1 0 4.8h-1.8"/><path d="M4 21h13"/></svg>', /* ☕ */
    '\uD83D\uDDC2': S+'<path d="M3.6 7.2h6l1.6 2.2h9.2v9.4H3.6z"/><path d="M3.6 7.2V5.2h6l1.6 2"/></svg>', /* 🗂 */
    '\uD83D\uDDBC': S+'<rect x="3.6" y="5.2" width="16.8" height="13.6" rx="2.2"/><circle cx="8.6" cy="10.2" r="1.5"/><path d="m4.4 17 4.8-4.6 3.4 3.2 2.8-2.6 4.4 4.2"/></svg>', /* 🖼 */
    '\uD83C\uDFB2': S+'<rect x="3.8" y="3.8" width="16.4" height="16.4" rx="3.4"/><path d="M8.4 8.4h.01M15.6 8.4h.01M12 12h.01M8.4 15.6h.01M15.6 15.6h.01"/></svg>', /* 🎲 */
    '\uD83C\uDFAE': S+'<path d="M7.4 8.2h9.2a4.4 4.4 0 0 1 4.2 5.6l-.8 3a2.6 2.6 0 0 1-4.4 1.2l-1.4-1.6H9.8l-1.4 1.6a2.6 2.6 0 0 1-4.4-1.2l-.8-3a4.4 4.4 0 0 1 4.2-5.6z"/><path d="M8.2 11.4v2.4M7 12.6h2.4"/><path d="M15.4 11.8h.01M17.2 13.4h.01"/></svg>', /* 🎮 */
    '\uD83D\uDC41': S+'<path d="M2.6 12S6.4 5.8 12 5.8 21.4 12 21.4 12 17.6 18.2 12 18.2 2.6 12 2.6 12z"/><circle cx="12" cy="12" r="2.8"/></svg>', /* 👁 */
    '\uD83D\uDD14': S+'<path d="M6.4 16.4V11a5.6 5.6 0 0 1 11.2 0v5.4l1.6 2.2H4.8z"/><path d="M10 19.8a2 2 0 0 0 4 0"/></svg>', /* 🔔 */
    '\uD83D\uDCCC': S+'<path d="M9.4 14.6 4.6 19.4"/><path d="M14.2 3.8l6 6-2.2 2.2-1.2-.6-4.4 4.4.4 2.2-1.6 1.6-6-6 1.6-1.6 2.2.4 4.4-4.4-.6-1.2z"/></svg>', /* 📌 */
    '\uD83D\uDCAC': S+'<path d="M20.4 11.8a7.6 7.6 0 0 1-7.6 7.6H8.6L4.6 22.4v-4.2a7.6 7.6 0 0 1 8-11.9 7.6 7.6 0 0 1 7.8 5.5z"/></svg>', /* 💬 */
    '\u2764': S+'<path d="M12 20.2s-7.6-4.7-7.6-9.6a4.3 4.3 0 0 1 7.6-2.7 4.3 4.3 0 0 1 7.6 2.7c0 4.9-7.6 9.6-7.6 9.6z" fill="currentColor" stroke="none"/></svg>', /* ❤ */
    '\uD83E\uDD0D': S+'<path d="M12 20.2s-7.6-4.7-7.6-9.6a4.3 4.3 0 0 1 7.6-2.7 4.3 4.3 0 0 1 7.6 2.7c0 4.9-7.6 9.6-7.6 9.6z"/></svg>' /* 🤍 */,
    '\u265E': S+'<path d="M7.6 20.4h8.8"/><path d="M9.2 20.4c0-3.6.6-6 2.4-7.6 1.4-1.3 2.4-2.2 2.4-3.4 0-1-.8-1.8-1.8-1.8-1.2 0-1.8.8-2.4 1.6L8 11.4l1.6-5.2 1.2.6 1-2.4 1.4.8c3 .8 4.6 3 4.6 6 0 2.6-1.2 4.4-3 5.8-1 .8-1.4 1.8-1.4 3.4"/></svg>', /* ♞ */
    '\u26C0': S+'<circle cx="12" cy="9" r="4.6"/><path d="M4.8 19.2c0-2.6 3.2-4.4 7.2-4.4s7.2 1.8 7.2 4.4"/></svg>', /* ⛀ */
    '\uD83C\uDC6B': S+'<rect x="4.4" y="4.4" width="15.2" height="15.2" rx="2.4"/><path d="M12 4.6v14.8"/><path d="M8.2 9.2h.01M8.2 14.6h.01M15.8 9.2h.01M15.8 14.6h.01"/></svg>', /* 🁫 */
    '\u2682': S+'<rect x="3.8" y="3.8" width="16.4" height="16.4" rx="3.4"/><path d="M8.4 8.4h.01M15.6 15.6h.01M12 12h.01"/></svg>', /* ⚂ */
    '\uD83E\uDDE0': S+'<rect x="4" y="6.4" width="9.2" height="12" rx="2"/><path d="M13.2 9.6h6.4a1 1 0 0 1 1 1v7.4a1 1 0 0 1-1 1h-6.4"/><path d="M7.6 12.4h2.2"/></svg>', /* 🧠 */
    '\u26AB': S+'<circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 0 1 0 16z" fill="currentColor" stroke="none"/></svg>', /* ⚫ */
    '\uD83D\uDD34': S+'<circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 0 1 0 16z" fill="currentColor" stroke="none"/></svg>' /* 🔴 */
  };
  var SKIP = {INPUT:1, TEXTAREA:1, SCRIPT:1, STYLE:1, OPTION:1};
  function replaceIn(el){
    if(!el || SKIP[el.tagName]) return;
    var walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, null);
    var nodes = [], n;
    while((n = walker.nextNode())) nodes.push(n);
    nodes.forEach(function(tn){
      var txt = tn.nodeValue, hit = false;
      for(var k in MAP){ if(txt.indexOf(k) !== -1){ hit = true; break; } }
      if(!hit) return;
      var frag = document.createDocumentFragment(), buf = '', i = 0;
      while(i < txt.length){
        var ch = txt[i], key = null;
        if(ch === '\uFE0F'){ i++; continue; }
        for(var k in MAP){ if(txt.startsWith(k, i)){ key = k; break; } }
        if(key){
          if(buf){ frag.appendChild(document.createTextNode(buf)); buf = ''; }
          var wrap = document.createElement('span');
          wrap.className = 'ico'; wrap.innerHTML = MAP[key];
          frag.appendChild(wrap);
          i += key.length;
        } else { buf += ch; i++; }
      }
      if(buf) frag.appendChild(document.createTextNode(buf));
      tn.parentNode.replaceChild(frag, tn);
    });
  }
  function sweep(root){
    var els = (root || document).querySelectorAll('button, [role=button], .gcard, .fchip');
    [].forEach.call(els, function(b){
      if(b.dataset.icoDone) return;
      if(b.querySelector('input, textarea')) { b.dataset.icoDone = '1'; return; }
      replaceIn(b); b.dataset.icoDone = '1';
    });
  }
  var mo = new MutationObserver(function(){ clearTimeout(mo._t); mo._t = setTimeout(function(){ sweep(document); }, 350); });
  function boot(){ sweep(document); mo.observe(document.body, { childList:true, subtree:true }); }
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
  window.__icons13 = sweep;
})();

/* ===== ١٢٦: زر «اطلب تعادل» — تعادل بالاتفاق عبر شات اللعبة (قرار الأب 2026-12-21: (أ)) ===== */
(function(){
  var $ = function(id){ return document.getElementById(id); };
  var OFFER = 'أنا عارض تعادل';
  function insertBtn(){
    var acts = document.querySelector('.ch-actions');
    if(!acts || $('chDraw')) return;
    var b = document.createElement('button');
    b.id = 'chDraw'; b.type = 'button';
    b.innerHTML = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 4.5v15"/><path d="M7 5h9.2l-1.8 3.2 1.8 3.2H7"/><path d="M4.2 19.5h5.6"/></svg><span>تعادل</span>';
    b.addEventListener('click', function(){
      try{
        if(typeof CH_GAME === 'undefined' || !CH_GAME || CH_GAME.status !== 'active'){ return; }
      }catch(e){ return; }
      var fab = $('chatBtn');
      /* العرض بيتسجل كرسالة في شات اللعبة — من غير أي تغيير في الـschema */
      var payload = { sender: (typeof me !== 'undefined' ? me : null), body: OFFER + ' ♟ — تقبل؟' };
      Promise.resolve(sb.from('messages').insert(payload).select().maybeSingle()).then(function(r){
        if(r && r.error){ if(typeof sayError === 'function') sayError('مش قدرت أبعت الطلب', r.error); return; }
        if(r && r.data && typeof msgs !== 'undefined'){ msgs.push(r.data); if(typeof renderChat === 'function') renderChat(); }
        if(typeof toast === 'function') toast('اتبعت طلب التعادل في شات اللعبة');
      }, function(){});
    });
    acts.appendChild(b);
  }
  /* زرار «اقبل التعادل» جنب آخر عرض تعادل من الطرف التاني */
  function acceptWatcher(){
    var boxes = document.querySelectorAll('.gchat');
    [].forEach.call(boxes, function(box){
      var bd = box.querySelector('[data-gcbd]');
      if(!bd) return;
      var txt = (bd.textContent || '');
      var has = txt.indexOf(OFFER) !== -1;
      var btn = box.querySelector('.gchat-accept');
      if(has && !btn){
        btn = document.createElement('button');
        btn.type = 'button'; btn.className = 'gchat-accept'; btn.textContent = 'اقبل التعادل';
        btn.addEventListener('click', async function(){
          try{
            if(typeof CH_GAME === 'undefined' || !CH_GAME) return;
            var r = await sb.from('chess_games').update({ status:'draw', winner:null, updated_at:new Date().toISOString() }).eq('id', CH_GAME.id);
            if(!r.error){ CH_GAME.status = 'draw'; CH_GAME.winner = null; if(typeof renderChess === 'function') renderChess(); btn.remove(); }
          }catch(e){}
        });
        bd.parentNode.appendChild(btn);
      } else if(!has && btn){ btn.remove(); }
    });
  }
  function boot(){
    insertBtn();
    setInterval(function(){ insertBtn(); acceptWatcher(); }, 1500);
  }
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();

/* ===== ٤٠: مسوّدة البوست بتتسجّل لوحدها وإنت بتكتب ===== */
(function(){
  var KEY = 'm_draft_post';
  var $ = function(id){ return document.getElementById(id); };
  var t = null;
  function read(){
    try{ var d = JSON.parse(localStorage.getItem(KEY) || 'null'); return (d && d.body) ? d : null; }catch(e){ return null; }
  }
  function save(body){
    try{
      if(body && body.trim()) localStorage.setItem(KEY, JSON.stringify({ body:body, at:Date.now() }));
      else localStorage.removeItem(KEY);
    }catch(e){}
  }
  function hint(txt){
    var st = $('cmpState');
    if(!st) return;
    var old = st.textContent;
    st.textContent = txt;
    setTimeout(function(){ if(st.textContent === txt) st.textContent = old === txt ? '' : old; }, 2600);
  }
  document.addEventListener('input', function(e){
    var el = e.target;
    if(!el || el.id !== 'cmpText') return;
    clearTimeout(t);
    t = setTimeout(function(){ save(el.value); }, 400);
  }, true);
  function restore(){
    var panel = $('composePanel'), ta = $('cmpText');
    if(!panel || !ta || panel.hidden) return;
    var d = read();
    if(!d) return;
    if(ta.value && ta.value.trim() === d.body.trim()) return;
    if(ta.value && ta.value.trim()) return;      /* مفيش دهس على اللي بيكتبه */
    ta.value = d.body;
    try{ ta.dispatchEvent(new Event('input', { bubbles:true })); }catch(e){}
    hint('رجّعت مسودتك — لسه محفوظة');
  }
  function watch(){
    var panel = $('composePanel');
    if(!panel) return setTimeout(watch, 800);
    new MutationObserver(function(){ if(!panel.hidden) setTimeout(restore, 60); })
      .observe(panel, { attributes:true, attributeFilter:['hidden'] });
    if(!panel.hidden) restore();
  }
  /* بعد النشر بنجاح: المسودة تتشال */
  var _fin = window.cmpFinishPost;
  if(typeof _fin === 'function'){
    window.cmpFinishPost = function(){
      try{ localStorage.removeItem(KEY); }catch(e){}
      return _fin.apply(this, arguments);
    };
  }
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', watch); else watch();
  window.__draftSave = save; window.__draftRead = read;
})();

/* ===== ٥١: تنسيق بسيط في البوست (عنوان ## · عريض ** · مايل * · نقط -) ===== */
(function(){
  function esc(s){ return s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;'); }
  function inline(s){
    return esc(s)
      .replace(/\*\*([^*\n]{1,160})\*\*/g, '<b>$1</b>')
      .replace(/\*([^*\n]{1,160})\*/g, '<i>$1</i>');
  }
  function render(text){
    var out = [], lines = String(text).split('\n'), prevBlock = false;
    for(var i=0;i<lines.length;i++){
      var t = lines[i].replace(/\s+$/,'');
      var isBlock = /^#{1,3}\s+/.test(t) || /^[-•]\s+/.test(t);
      if(i > 0 && !(isBlock || prevBlock)) out.push('<br>');
      if(/^#{1,3}\s+/.test(t)) out.push('<div class="fmt-h">' + inline(t.replace(/^#{1,3}\s+/,'')) + '</div>');
      else if(/^[-•]\s+/.test(t)) out.push('<div class="fmt-li">' + inline(t.replace(/^[-•]\s+/,'')) + '</div>');
      else out.push(inline(t));
      prevBlock = isBlock;
    }
    return out.join('');
  }
  function paint(){
    [].forEach.call(document.querySelectorAll('#feed .card[data-post] .body'), function(b){
      var walker = document.createTreeWalker(b, NodeFilter.SHOW_TEXT, null), n;
      var nodes = [];
      while((n = walker.nextNode())) nodes.push(n);
      nodes.forEach(function(tn){
        var t = tn.nodeValue || '';
        if(!/[#*]|^[-•]\s/m.test(t)) return;
        var span = document.createElement('span');
        span.innerHTML = render(t);
        tn.parentNode.replaceChild(span, tn);
      });
    });
  }
  var mo = new MutationObserver(function(){ clearTimeout(mo._t); mo._t = setTimeout(paint, 240); });
  function boot(){
    var f = document.getElementById('feed');
    if(f) mo.observe(f,{childList:true,subtree:true});
    paint();
    setInterval(paint, 1500);
  }
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
  window.__fmt51 = render;
})();

/* ===== ٩٥: سحب الرسالة لليمين = رد عليها ===== */
(function(){
  var el = null, sx = 0, sy = 0, fired = false;
  document.addEventListener('touchstart', function(e){
    var m = e.target && e.target.closest ? e.target.closest('.msg[data-msg]') : null;
    if(!m || !e.touches || !e.touches.length){ el = null; return; }
    el = m; sx = e.touches[0].clientX; sy = e.touches[0].clientY; fired = false;
  }, { passive:true });
  document.addEventListener('touchmove', function(e){
    if(!el || fired || !e.touches || !e.touches.length) return;
    var dx = e.touches[0].clientX - sx, dy = Math.abs(e.touches[0].clientY - sy);
    if(dy > 45){ el = null; return; }
    if(dx > 55){
      fired = true;
      window.__msgSwiped = Date.now();
      var id = el.getAttribute('data-msg');
      var target = el;
      el = null;
      target.classList.add('swipe-reply');
      setTimeout(function(){ target.classList.remove('swipe-reply'); }, 320);
      try{ if(typeof setReply === 'function') setReply(id); }catch(err){}
      try{ if(navigator.vibrate) navigator.vibrate(10); }catch(err){}
    }
  }, { passive:true });
  document.addEventListener('touchend', function(){ el = null; }, { passive:true });
  document.addEventListener('touchcancel', function(){ el = null; }, { passive:true });
})();

/* ===== مؤشر «بيكتب بوست…» للطرف التاني (٤١) ===== */
(function(){
  var ch = null, ind = null, hideT = null, lastPing = 0;
  /* مؤشر عايم فوق الشاشة — مش جوه الحيط، عشان يبان حتى لو هو نازل تحت */
  function ensure(){
    if(!ind){
      ind = document.createElement('div');
      ind.id = 'postTyping'; ind.className = 'post-typing';
    }
    if(ind.parentNode !== document.body) document.body.appendChild(ind);
    return ind;
  }
  function show(who, ms){
    var el = ensure(); if(!el) return false;
    var n = (typeof nameOf === 'function') ? nameOf(who) : 'منة';
    el.innerHTML = '<span class="ptxt">' + esc(n) + ' بيكتب بوست…</span><i></i><i></i><i></i>';
    el.classList.add('on');
    clearTimeout(hideT);
    hideT = setTimeout(function(){ el.classList.remove('on'); }, ms || 3000);
    return true;
  }
  window.__postTyping = show;
  function chan(){
    if(ch) return ch;
    if(typeof sb === 'undefined' || !sb) return null;
    try{
      ch = sb.channel('m-post-typing');
      ch.on('broadcast', { event:'post-typing' }, function(msg){
        var p = msg && msg.payload;
        if(!p || !p.who || p.who === me) return;
        show(p.who, 3000);
      }).subscribe();
    }catch(e){ ch = null; }
    return ch;
  }
  document.addEventListener('input', function(e){
    var t = e.target;
    if(!t || t.id !== 'cmpText') return;
    if(typeof me === 'undefined' || !me || !t.value.trim()) return;
    var now = Date.now();
    if(now - lastPing < 1200) return;
    lastPing = now;
    var c = chan();
    if(c){ try{ c.send({ type:'broadcast', event:'post-typing', payload:{ who: me } }); }catch(err){} }
  }, true);
  /* لازم نسمع من الأول — مش لازم أكون كتبت حاجة عشان أعرف إنها بتكتب */
  setTimeout(function(){ try{ chan(); }catch(e){} }, 1200);
})();

/* ===== ٦٥: الرفع يكمل لو الشاشة اتقفلت أو خرجت من التاب ===== */
(function(){
  var busy = false;
  function pending(){
    return (window.cmpMedia || []).filter(function(x){ return x && !x.path; });
  }
  function stateEl(){ return document.getElementById('cmpState'); }
  async function resume(){
    if(busy) return false;
    if(document.visibilityState && document.visibilityState !== 'visible') return false;
    try{ if(navigator.onLine === false) return false; }catch(e){}
    if(!pending().length) return false;
    var st = stateEl();
    if(st && /برفع|بضغط|بحوّل/.test(st.textContent || '')) return false;
    busy = true;
    try{
      if(st) st.textContent = 'بكمّل الرفع اللي وقف…';
      await window.cmpUploadAll();
    }catch(e){}
    busy = false;
    return true;
  }
  window.__resumeUploads = resume;
  document.addEventListener('visibilitychange', function(){
    if(document.visibilityState === 'visible') setTimeout(resume, 900);
  });
  window.addEventListener('online', function(){ setTimeout(resume, 600); });
  /* أول ما الصفحة تفتح وفيه حاجة ناقصة رفع (مثلًا الموبايل قتل التاب) */
  setTimeout(function(){ try{ resume(); }catch(e){} }, 4000);
})();

/* ===== ٨٠: تجديد روابط الصور الموقّعة قبل ما تنتهي ===== */
(function(){
  var EVERY = 20 * 60 * 1000;      /* نجدد كل ٢٠ دقيقة */
  var busy = false;
  async function refreshSigned(){
    if(busy) return 0;
    busy = true;
    var keys = Object.keys(signedCache).filter(function(k){
      var v = signedCache[k];
      return v && String(v).indexOf('blob:') !== 0 && String(v).indexOf('data:') !== 0;
    });
    var n = 0;
    for(var i = 0; i < keys.length; i++){
      var k = keys[i];
      try{
        var raw = (typeof parsePath === 'function') ? parsePath(k).key : k;
        var u = await signUrl('get', raw);
        if(u){ signedCache[k] = u; signedCache[raw] = u; n++; }
      }catch(e){}
    }
    busy = false;
    if(n){ try{ renderFeed(); renderChat(); }catch(e){} }
    return n;
  }
  window.__refreshSigned = refreshSigned;
  setInterval(function(){ if(document.visibilityState === 'visible') refreshSigned(); }, EVERY);
  var hidAt = 0;
  document.addEventListener('visibilitychange', function(){
    if(document.visibilityState === 'hidden'){ hidAt = Date.now(); return; }
    if(hidAt && Date.now() - hidAt > 10 * 60 * 1000) setTimeout(refreshSigned, 800);
  });
  setTimeout(function(){ try{ refreshSigned(); }catch(e){} }, 60000);
})();

/* ===== ٦١: بعد ما المصغّرة تظهر، الصورة الكاملة تتحمّل في الخلفية وتتبدّل ===== */
(function(){
  var pending = {};
  function swap(){
    var imgs = document.querySelectorAll('img[data-full]');
    for(var i = 0; i < imgs.length; i++){
      (function(img){
        var full = img.getAttribute('data-full');
        if(!full || img.__fullBusy) return;
        img.__fullBusy = true;
        var pre = pending[full] || (pending[full] = new Image());
        var done = function(){ img.src = full; img.removeAttribute('data-full'); };
        if(pre.complete && pre.naturalWidth) return done();
        pre.onload = done;
        pre.src = full;
      })(imgs[i]);
    }
  }
  window.__swapThumbs = swap;
  if(window.renderFeed){
    var _rf = window.renderFeed;
    window.renderFeed = function(){ var r = _rf.apply(null, arguments); setTimeout(swap, 120); return r; };
  }
  setTimeout(swap, 1500);
  setInterval(swap, 8000);
})();

/* ===== ٢٧٧: تذكير لطيف بإضافة صورة للبروفايل ===== */
(function(){
  function tip(){
    try{ if(localStorage.getItem('m_avatar_tip')) return; }catch(e){}
    var p = (typeof profiles !== 'undefined' && profiles) ? profiles[ME_ID] : null;
    if(p && (p.avatar_path || p.avatar_url)) return;   /* عنده صورة خلاص */
    if(document.getElementById('avatarTip')) return;
    var feed = document.getElementById('feed');
    var host = document.querySelector('.wrap') || document.body;
    if(!host) return;
    var d = document.createElement('div');
    d.id = 'avatarTip'; d.className = 'avatar-tip';
    d.innerHTML = '<span>صورتك في البروفايل لسه فاضية — تحب تضيفها؟</span>' +
      '<button type="button" id="avatarTipGo">أضيفها</button>' +
      '<button type="button" id="avatarTipX" aria-label="اقفل">✕</button>';
    host.insertBefore(d, host.firstChild);   /* فوق المحتوى كله — مش تحت الطية */
    function close(){ try{ localStorage.setItem('m_avatar_tip','1'); }catch(e){} d.remove(); }
    d.querySelector('#avatarTipGo').addEventListener('click', function(){
      close();
      try{ if(typeof openProfile === 'function') openProfile(ME_ID); }catch(e){}
      setTimeout(function(){ var pk = document.getElementById('profPick'); if(pk) pk.click(); }, 400);
    });
    d.querySelector('#avatarTipX').addEventListener('click', close);
  }
  window.__avatarTip = tip;
  setTimeout(tip, 5200);
})();
