/* ==========================================================
 مدى — طبقة البيانات المشتركة بين الموقع ولوحة التحكم
 بتشتغل في وضعين:
 1) متصل : Supabase (لو config.js فيه رابط ومفتاح)
 2) تجريبي : بيانات محفوظة على الجهاز (localStorage)
 ========================================================== */
(function () {
 var CFG = window.MADA_CONFIG || {};
 var LIVE = !!(CFG.supabaseUrl && CFG.supabaseKey);
 var BASE = (CFG.supabaseUrl || '').replace(/\/+$/, '');
 var KEY = CFG.supabaseKey || '';
 var DEMO_KEY = 'mada_demo_v4';
 var TOKEN_KEY = 'mada_session';

 /* لو الإعدادات اتوصلت والسيرفر شغّال، أي جلسة تجريبية قديمة تتشال */
 if (LIVE) {
 try {
 var _old = JSON.parse(localStorage.getItem(TOKEN_KEY) || 'null');
 if (_old && _old.demo) localStorage.removeItem(TOKEN_KEY);
 } catch (e) {}
 }

 /* ---------------- جلسة ---------------- */
 function getSession() {
 try { return JSON.parse(localStorage.getItem(TOKEN_KEY) || 'null'); } catch (e) { return null; }
 }
 function setSession(s) {
 try { s ? localStorage.setItem(TOKEN_KEY, JSON.stringify(s)) : localStorage.removeItem(TOKEN_KEY); } catch (e) {}
 }

 /* ---------------- عميل REST بسيط ---------------- */
 function safeJSON(t) { try { return JSON.parse(t); } catch (e) { return null; } }

 function api(path, opts) {
 opts = opts || {};
 var s = getSession();
 var h = { apikey: KEY, 'Content-Type': 'application/json' };
 h.Authorization = 'Bearer ' + ((s && s.access_token) || KEY);
 if (opts.headers) for (var k in opts.headers) h[k] = opts.headers[k];
 var url = BASE + path;
 return fetch(url, { method: opts.method || 'GET', headers: h, body: opts.body })
 .then(function (r) {
 return r.text().then(function (t) {
 var d = t ? safeJSON(t) : null;
 if (!r.ok) {
 var msg = (d && (d.message || d.error_description || d.error || d.msg || d.hint)) || ('HTTP ' + r.status);
 /* التوكن انتهى؟ نجدده مرة واحدة بس ونعيد الطلب (مش على مسارات الدخول والتجديد) */
 var expired = r.status === 401 || /jwt expired/i.test(String(msg));
 var isAuthCall = path.indexOf('grant_type=password') > -1 || path.indexOf('grant_type=refresh_token') > -1;
 if (expired && !opts._retried && !isAuthCall) {
 var cur = getSession();
 if (cur && cur.refresh_token) {
 return refreshSession(cur.refresh_token).then(function () {
 var again = {};
 for (var kk in opts) again[kk] = opts[kk];
 again._retried = true;
 return api(path, again);
 }, function () {
 /* التجديد فشل: نشيل الجلسة فيرجع المستخدم لشاشة الدخول */
 setSession(null);
 var err2 = new Error(msg);
 err2.status = r.status;
 err2.body = d;
 throw err2;
 });
 }
 }
 var err = new Error(msg);
 err.status = r.status;
 err.body = d;
 throw err;
 }
 return d;
 });
 });
 }

 /* تجديد الـ access token بالـ refresh token المحفوظ */
 function refreshSession(token) {
 var url = BASE + '/auth/v1/token?grant_type=refresh_token';
 return fetch(url, {
 method: 'POST',
 headers: { apikey: KEY, 'Content-Type': 'application/json' },
 body: JSON.stringify({ refresh_token: token })
 }).then(function (r) {
 return r.text().then(function (t) {
 var d = t ? safeJSON(t) : null;
 if (!r.ok || !d || !d.access_token) throw new Error('refresh failed');
 var s = getSession() || {};
 s.access_token = d.access_token;
 if (d.refresh_token) s.refresh_token = d.refresh_token;
 setSession(s);
 return s;
 });
 });
 }

 function qs(params) {
 var out = [];
 for (var k in params) {
 if (params[k] === undefined || params[k] === null || params[k] === '') continue;
 out.push(encodeURIComponent(k) + '=' + encodeURIComponent(params[k]));
 }
 return out.length ? '?' + out.join('&') : '';
 }

 /* ---------------- تسجيل الدخول ---------------- */
 function signIn(email, password) {
 if (!LIVE) {
 var demo = demoState();
 var u = (demo.members || []).filter(function (m) { return m.email === email; })[0];
 if (!u || (u.password && u.password !== password)) {
 return Promise.reject(new Error('البريد أو كلمة السر غلط'));
 }
 setSession({ demo: true, user: { id: u.id, email: u.email }, profile: u });
 return Promise.resolve(getSession());
 }
 return api('/auth/v1/token?grant_type=password', {
 method: 'POST',
 body: JSON.stringify({ email: email, password: password })
 }).then(function (d) {
 setSession({ access_token: d.access_token, refresh_token: d.refresh_token, user: d.user });
 return loadProfile(d.user).then(function (p) {
 var s = getSession(); s.profile = p; setSession(s); return s;
 });
 });
 }

 function signUp(email, password, name, role, extra) {
 extra = extra || {};
 if (!LIVE) {
 var demo = demoState();
 var u = { id: uid(), email: email, name: name || email, role: role === 'reader' ? 'reader' : 'writer', active: true };
 demo.members = (demo.members || []).concat([u]);
 saveDemo(demo);
 setSession({ demo: true, user: { id: u.id, email: u.email }, profile: u });
 return Promise.resolve(getSession());
 }
 return api('/auth/v1/signup', {
 method: 'POST',
 body: JSON.stringify({ email: email, password: password, data: { name: name || email, role: role === 'reader' ? 'reader' : 'writer', phone: extra.phone || null, pitch: extra.pitch || null } })
 }).then(function (d) {
 if (!d || !d.access_token) {
 var e = new Error('الحساب اتعمل. افتحي إيميلك وأكدي الحساب، وبعدها سجّلي دخول.');
 e.needsConfirm = true;
 throw e;
 }
 setSession({ access_token: d.access_token, refresh_token: d.refresh_token, user: d.user });
 return loadProfile(d.user).then(function (p) {
 var s = getSession(); s.profile = p; setSession(s); return s;
 });
 });
 }

 function signOut() { setSession(null); }

 function loadProfile(user) {
 if (!user) return Promise.resolve(null);
 return api('/rest/v1/profiles' + qs({ id: 'eq.' + user.id, select: '*' }))
 .then(function (rows) { return (rows && rows[0]) || { id: user.id, email: user.email, role: 'writer', name: user.email }; })
 .catch(function () { return { id: user.id, email: user.email, role: 'writer', name: user.email }; });
 }

 function currentUser() { var s = getSession(); return s && s.profile; }

 /* ---------------- الوضع التجريبي ---------------- */
 function demoState() {
 var raw = null;
 try { raw = localStorage.getItem(DEMO_KEY); } catch (e) {}
 if (raw) { try { return JSON.parse(raw); } catch (e) {} }
 var seed = buildDemoSeed();
 saveDemo(seed);
 return seed;
 }
 function saveDemo(st) {
 try { localStorage.setItem(DEMO_KEY, JSON.stringify(st)); } catch (e) {}
 }
 function uid() { return 'id' + Math.random().toString(36).slice(2, 10); }

 function buildDemoSeed() {
 var secs = [];
 var nameToId = {};
 (window.SECTIONS || []).forEach(function (s, i) {
 var p = { id: uid(), name: s.key, parentId: null, sort: i, visible: true };
 secs.push(p); nameToId[s.key] = p.id;
 (s.subs || []).forEach(function (sub, j) {
 var c = { id: uid(), name: sub, parentId: p.id, sort: j, visible: true };
 secs.push(c); nameToId[sub] = c.id;
 });
 });
 var A = (window.ARTICLES || []).map(function (a) {
 var o = JSON.parse(JSON.stringify(a));
 o.status = 'published';
 o.slug = o.id;
 o.published_at = o.date;
 o.section_id = nameToId[a.section] || null;
 o.sub_id = a.sub ? (nameToId[a.sub] || null) : null;
 o.series_id = a.series || null;
 o.episode = a.ep || null;
 o.author_name = a.author || '';
 o.read_minutes = parseInt(a.read, 10) || 5;
 return o;
 });
 var series = (window.SERIES || []).map(function (s, i) {
 return { id: s.id, title: s.title, desc: s.desc, cover: s.cover, sort: i };
 });
 A.push({
 id: 'draft-1', slug: 'draft-1', status: 'draft',
 section_id: nameToId['Articles'] || null, sub_id: nameToId['Space'] || null,
 series_id: null, episode: null,
 title: 'ليه النجوم بتلمع؟', excerpt: 'مسودة مبدئية عن الضوء اللي بيوصلنا من النجوم.',
 author_name: 'هنا وائل', published_at: '١٦ ديسمبر ٢٠٢٦', read_minutes: 4,
 cover: 'img/cover4.webp', likes: 0,
 body: [['p', 'النجم مش شمعة. الضوء اللي بيوصلنا منه رحلة طويلة.']], comments: []
 });
 A.push({
 id: 'review-1', slug: 'review-1', status: 'review',
 section_id: nameToId['Articles'] || null, sub_id: nameToId['Biology'] || null,
 series_id: null, episode: null,
 title: 'الطحالب: مصنع الأكسجين اللي بنسيناه', excerpt: 'أكثر من نص الأكسجين اللي بنتنفسه جاي من البحر.',
 author_name: 'أحمد سمير', published_at: '١٥ ديسمبر ٢٠٢٦', read_minutes: 5,
 cover: 'img/cover6.webp', likes: 0,
 body: [['p', 'الطحالب مش نباتات بالمعنى الدقيق، لكنها بتقوم بنفس الشغل.']], comments: []
 });
 return {
 articles: A, categories: secs, series: series,
 suggestions: (window.SUGGESTIONS || []).map(function (s) { var o = JSON.parse(JSON.stringify(s)); o.status = 'approved'; return o; }),
 settings: { siteName: 'مدى', tagline: 'Where science finds its voice', palette: 'navy' },
 members: [{ id: 'me', email: 'heno.sci.01@gmail.com', password: '', name: 'هنا وائل', name_en: 'Hana Wael', role: 'owner', active: true }],
 invites: []
 };
 }

 /* ---------------- قراءة البيانات ---------------- */
 function fetchAll() {
 if (!LIVE) return Promise.resolve(demoState());
 return Promise.all([
 api('/rest/v1/categories' + qs({ select: '*', order: 'sort.asc' })),
 api('/rest/v1/series' + qs({ select: '*', order: 'sort.asc' })),
 api('/rest/v1/articles' + qs({ select: '*,comments(*)', status: 'eq.published', order: 'published_at.desc' })),
 api('/rest/v1/settings' + qs({ select: 'key,value' })),
 api('/rest/v1/suggestions' + qs({ select: '*', order: 'votes.desc' })).catch(function () { return []; })
 ]).then(function (r) {
 var st = { categories: r[0] || [], series: r[1] || [], articles: r[2] || [], settings: {}, suggestions: r[4] || [] };
 (r[3] || []).forEach(function (row) { st.settings[row.key] = row.value; });
 return st;
 });
 }

 /* ---------------- تحويل البيانات لشكل الموقع ---------------- */
 function toSiteModel(st) {
 var cats = st.categories || [];
 var byId = {};
 cats.forEach(function (c) { byId[c.id] = c; });
 function parentOf(c) { var pid = c && (c.parent_id || c.parentId); return pid ? byId[pid] : null; }
 var tops = cats.filter(function (c) { return !(c.parent_id || c.parentId) && c.visible !== false; });
 var SECTIONS = tops.map(function (p) {
 return {
 key: p.name,
 subs: cats.filter(function (c) {
 var pid = c.parent_id || c.parentId;
 return pid === p.id && c.visible !== false;
 }).map(function (c) { return c.name; })
 };
 });
 var SERIES = (st.series || []).map(function (s) {
 return { id: s.id, title: s.title, desc: s.desc || '', cover: s.cover || 'img/cover1.webp' };
 });
 var ARTICLES = (st.articles || []).filter(function (a) {
 return (a.status || 'published') === 'published';
 }).map(function (a) {
 var sec = a.section_id ? byId[a.section_id] : null;
 var sub = a.sub_id ? byId[a.sub_id] : null;
 var parent = parentOf(sec);
 if (parent) { sub = sec; sec = parent; }
 var cm = (a.comments || []).filter(function (c) { return c.approved !== false; });
 return {
 id: a.slug || a.id,
 aid: a.id,
 section: sec ? sec.name : (a.section || ''),
 sub: sub ? sub.name : (a.sub || ''),
 series: a.series_id || a.series || null,
 ep: a.episode || a.ep || null,
 title: a.title,
 excerpt: a.excerpt || '',
 author: a.author_name || a.author || '',
 date: fmtDate(a.published_at || a.date),
 read: (a.read_minutes || 5) + ' دقائق',
 cover: a.cover || 'img/cover1.webp',
 likes: a.likes || 0,
 body: a.body || [],
 comments: cm.map(function (c) { return { name: c.name || 'زائر', text: c.text, time: fmtDate(c.created_at) }; })
 };
 });
 var SITE = {
 name: (st.settings && st.settings.siteName) || 'مدى',
 tagline: (st.settings && st.settings.tagline) || 'Where science finds its voice'
 };
 var SUGGESTIONS = (st.suggestions || []).filter(function (s) { return s.status !== 'rejected'; })
 .map(function (s) { return { title: s.title, desc: s.desc || '', type: s.type || 'موضوع', votes: s.votes || 0 }; });
 return { SITE: SITE, SECTIONS: SECTIONS, SERIES: SERIES, ARTICLES: ARTICLES, SUGGESTIONS: SUGGESTIONS };
 }

 var AR = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
 function fmtDate(v) {
 if (!v) return '';
 if (typeof v === 'string' && !/^\d{4}-\d{2}-\d{2}/.test(v)) return v;
 var d = new Date(v);
 if (isNaN(d.getTime())) return String(v);
 var months = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
 var n = String(d.getDate()).split('').map(function (x) { return AR[+x]; }).join('');
 return n + ' ' + months[d.getMonth()] + ' ' + String(d.getFullYear()).split('').map(function (x) { return AR[+x]; }).join('');
 }

 /* ---------------- التوليفات اللونية ---------------- */
 var PALETTES = {
 navy: { label: 'كحلي (الحالي)', map: {} },
 emerald: {
 label: 'زمردي',
 map: { '#0A1C40': '#0B2E28', '#276598': '#12715E', '#C8FAF9': '#C8F5E4', '#1E4467': '#1C4A42', '#3A5670': '#3B5C55', '#123B6B': '#114B41', '#1B4E7E': '#176055', '#D5E2E8': '#D3E4DE', '#E3F1F4': '#E3F2EC', '#EAF6F8': '#EAF7F2', '#93AEC6': '#94B5AC', 'rgba(10,28,64,': 'rgba(11,46,40,', 'rgba(39,101,152,': 'rgba(18,113,94,', 'rgba(200,250,249,': 'rgba(200,245,228,' }
 },
 wine: {
 label: 'نبيتي',
 map: { '#0A1C40': '#3A0F1E', '#276598': '#8C2F45', '#C8FAF9': '#F7DCE2', '#1E4467': '#5C2231', '#3A5670': '#6B3B47', '#123B6B': '#521528', '#1B4E7E': '#6B2136', '#D5E2E8': '#E6D5DA', '#E3F1F4': '#F5E7EA', '#EAF6F8': '#FBF0F2', '#93AEC6': '#C0A3AA', 'rgba(10,28,64,': 'rgba(58,15,30,', 'rgba(39,101,152,': 'rgba(140,47,69,', 'rgba(200,250,249,': 'rgba(247,220,226,' }
 },
 charcoal: {
 label: 'فحمي وذهبي',
 map: { '#0A1C40': '#1B1B1B', '#276598': '#8A6A2F', '#C8FAF9': '#F2E3C2', '#1E4467': '#333333', '#3A5670': '#4A4A4A', '#123B6B': '#262626', '#1B4E7E': '#333333', '#D5E2E8': '#DED9CE', '#E3F1F4': '#F2EDE1', '#EAF6F8': '#F7F3EA', '#93AEC6': '#B0A892', 'rgba(10,28,64,': 'rgba(27,27,27,', 'rgba(39,101,152,': 'rgba(138,106,47,', 'rgba(200,250,249,': 'rgba(242,227,194,' }
 },
 plum: {
 label: 'بنفسجي',
 map: { '#0A1C40': '#241239', '#276598': '#5B3A8C', '#C8FAF9': '#E6DAF7', '#1E4467': '#3A2352', '#3A5670': '#4E3D66', '#123B6B': '#31204C', '#1B4E7E': '#3F2A60', '#D5E2E8': '#DCD3E6', '#E3F1F4': '#EDE6F5', '#EAF6F8': '#F4EFF9', '#93AEC6': '#A99AC0', 'rgba(10,28,64,': 'rgba(36,18,57,', 'rgba(39,101,152,': 'rgba(91,58,140,', 'rgba(200,250,249,': 'rgba(230,218,247,' }
 },
 lilac: {
 label: 'وردي وليموني',
 map: {
 '#0A1C40': '#3E2F59', '#276598': '#3E2F59', '#C8FAF9': '#C6ED58',
 '#1E4467': '#4A3A66', '#3A5670': '#6B5C82', '#123B6B': '#4A3568',
 '#1B4E7E': '#5A4278', '#D5E2E8': '#DBB0CF', '#E3F1F4': '#F3E8F0',
 '#EAF6F8': '#F7EFF5', '#93AEC6': '#B49FCB', '#E7E3D9': '#FCFBFB',
 '#F7FAFC': '#FCFBFB', '#D3E7F1': '#F3E8F0', '#C6DFEC': '#EFE2EC',
 '#E4EEF2': '#F6EEF4', '#08120F': '#2E2342', '#8FD9C8': '#C6ED58',
 '#E3F0EE': '#EEF7DE', '#8CA9C4': '#B49FCB',
 'rgba(10,28,64,': 'rgba(62,47,89,', 'rgba(39,101,152,': 'rgba(62,47,89,',
 'rgba(200,250,249,': 'rgba(198,237,88,'
 }
 }
 };

 function applyPalette(name) {
 var old = document.getElementById('mada-theme');
 if (old) old.parentNode.removeChild(old);
 var p = PALETTES[name];
 if (!p || !Object.keys(p.map).length) return Promise.resolve();
 return fetch('style.css').then(function (r) { return r.text(); }).then(function (css) {
 for (var k in p.map) css = css.split(k).join(p.map[k]);
 var st = document.createElement('style');
 st.id = 'mada-theme';
 st.textContent = css;
 document.head.appendChild(st);
 }).catch(function () {});
 }

 /* ---------------- التهيئة للموقع ---------------- */
 function init() {
 return fetchAll().then(function (st) {
 var m = toSiteModel(st);
 window.SITE = m.SITE;
 window.SECTIONS = m.SECTIONS;
 window.SERIES = m.SERIES;
 window.ARTICLES = m.ARTICLES;
 window.SUGGESTIONS = m.SUGGESTIONS;
 window.__STATE = st;
 var pal = (st.settings && st.settings.palette) || 'navy';
 try {
 var qp = new URLSearchParams(location.search).get('palette');
 if (qp && PALETTES[qp]) pal = qp;
 } catch (e) {}
 return applyPalette(pal).then(function () { return st; });
 }).catch(function (e) {
 console.warn('تعذّر تحميل البيانات، هنشتغل على الملفات المحلية.', e);
 return null;
 });
 }

 /* ---------------- كتابة (لوحة التحكم) ---------------- */
 function requireLive() {
 if (!LIVE) return false;
 return true;
 }

 window.Store = {
 LIVE: LIVE,
 PALETTES: PALETTES,
 init: init,
 applyPalette: applyPalette,
 fetchAll: fetchAll,
 toSiteModel: toSiteModel,
 signIn: signIn,
 signUp: signUp,
 signOut: signOut,
 currentUser: currentUser,
 getSession: getSession,
 api: api,
 qs: qs,
 fmtDate: fmtDate,
 uid: uid,
 demoState: demoState,
 saveDemo: saveDemo,
 buildDemoSeed: buildDemoSeed,
 cfg: function(){ return { url: BASE, key: KEY }; }
 };
})();

