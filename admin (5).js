/* ==========================================================
   مدى — لوحة التحكم
   ========================================================== */
(function () {
  'use strict';

  var root = document.getElementById('root');
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function toast(msg, bad) {
    var t = document.getElementById('toast');
    t.textContent = msg;
    t.style.background = bad ? '#8C2F45' : '';
    t.classList.add('on');
    clearTimeout(t._h);
    t._h = setTimeout(function () { t.classList.remove('on'); }, 2600);
  }
  function go(hash) { location.hash = hash; }
  function todayISO() { return new Date().toISOString(); }
  function shortId() {
    var s = ''; var c = 'abcdefghijkmnpqrstuvwxyz23456789';
    for (var i = 0; i < 6; i++) s += c[Math.floor(Math.random() * c.length)];
    return s;
  }

  var STATUS = {
    draft: { label: 'مسودة', cls: 'b-draft' },
    review: { label: 'للمراجعة', cls: 'b-rev' },
    published: { label: 'منشور', cls: 'b-pub' },
    archived: { label: 'مؤرشف', cls: 'b-arch' }
  };

  /* ---------------- طبقة البيانات ---------------- */
  var DB = (function () {
    var live = Store.LIVE;
    var S = null;

    function demo() { if (!S) S = Store.demoState(); return S; }
    function commit() { Store.saveDemo(S); }
    function api(path, opts) { return Store.api(path, opts); }
    function qs(o) { return Store.qs(o); }
    var T = '/rest/v1/';

    function sortBy(arr, key, dir) {
      return arr.slice().sort(function (a, b) {
        var x = a[key], y = b[key];
        if (x == null) return 1; if (y == null) return -1;
        return (x > y ? 1 : x < y ? -1 : 0) * (dir === 'desc' ? -1 : 1);
      });
    }

    return {
      live: live,

      listArticles: async function () {
        if (!live) return sortBy(demo().articles, 'updated_at', 'desc');
        return await api(T + 'articles' + qs({ select: '*,comments(*)', order: 'updated_at.desc' }));
      },
      getArticle: async function (id) {
        if (!live) return demo().articles.filter(function (a) { return String(a.id) === String(id); })[0] || null;
        var r = await api(T + 'articles' + qs({ select: '*,comments(*)', id: 'eq.' + id }));
        return (r && r[0]) || null;
      },
      saveArticle: async function (a) {
        a.updated_at = todayISO();
        if (!live) {
          var list = demo().articles;
          var i = list.findIndex(function (x) { return String(x.id) === String(a.id); });
          if (i >= 0) list[i] = Object.assign({}, list[i], a);
          else list.push(a);
          commit();
          return a;
        }
        var payload = Object.assign({}, a);
        delete payload.comments;
        delete payload.__isNew;
        if (a.__isNew) {
          delete payload.id;              /* السيرفر هو اللي بيولّد الـ uuid */
          delete payload.created_at;
          var me = Store.currentUser();
          if (!payload.author_id && me && me.id) payload.author_id = me.id;
          var out = await api(T + 'articles', { method: 'POST', headers: { Prefer: 'return=representation' }, body: JSON.stringify(payload) });
          return (out && out[0]) || a;
        }
        var res = await api(T + 'articles' + qs({ id: 'eq.' + a.id }), {
          method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify(payload)
        });
        return (res && res[0]) || a;
      },
      deleteArticle: async function (id) {
        if (!live) {
          S.articles = demo().articles.filter(function (x) { return String(x.id) !== String(id); });
          commit(); return;
        }
        await api(T + 'articles' + qs({ id: 'eq.' + id }), { method: 'DELETE' });
      },

      listCategories: async function () {
        if (!live) return demo().categories;
        return await api(T + 'categories' + qs({ select: '*', order: 'sort.asc' }));
      },
      saveCategory: async function (c) {
        if (!live) {
          var list = demo().categories;
          var i = list.findIndex(function (x) { return String(x.id) === String(c.id); });
          if (i >= 0) list[i] = Object.assign({}, list[i], c);
          else { c.id = c.id || Store.uid(); list.push(c); }
          commit(); return c;
        }
        var p = Object.assign({}, c); delete p.__isNew;
        if (c.__isNew) { var r = await api(T + 'categories', { method: 'POST', headers: { Prefer: 'return=representation' }, body: JSON.stringify(p) }); return (r && r[0]) || c; }
        var r2 = await api(T + 'categories' + qs({ id: 'eq.' + c.id }), { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify(p) });
        return (r2 && r2[0]) || c;
      },
      deleteCategory: async function (id) {
        if (!live) {
          S.categories = demo().categories.filter(function (x) { return String(x.id) !== String(id) && String(x.parentId || x.parent_id) !== String(id); });
          commit(); return;
        }
        await api(T + 'categories' + qs({ id: 'eq.' + id }), { method: 'DELETE' });
      },

      listSeries: async function () {
        if (!live) return demo().series;
        return await api(T + 'series' + qs({ select: '*', order: 'sort.asc' }));
      },
      saveSeries: async function (s) {
        if (!live) {
          var list = demo().series;
          var i = list.findIndex(function (x) { return String(x.id) === String(s.id); });
          if (i >= 0) list[i] = Object.assign({}, list[i], s);
          else { s.id = s.id || Store.uid(); list.push(s); }
          commit(); return s;
        }
        var p = Object.assign({}, s); delete p.__isNew;
        if (s.__isNew) { var r = await api(T + 'series', { method: 'POST', headers: { Prefer: 'return=representation' }, body: JSON.stringify(p) }); return (r && r[0]) || s; }
        var r2 = await api(T + 'series' + qs({ id: 'eq.' + s.id }), { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify(p) });
        return (r2 && r2[0]) || s;
      },
      deleteSeries: async function (id) {
        if (!live) { S.series = demo().series.filter(function (x) { return String(x.id) !== String(id); }); commit(); return; }
        await api(T + 'series' + qs({ id: 'eq.' + id }), { method: 'DELETE' });
      },

      getSettings: async function () {
        if (!live) return Object.assign({ siteName: 'مدى', tagline: 'منصة الفريق العلمي', palette: 'navy' }, demo().settings || {});
        var rows = await api(T + 'settings' + qs({ select: 'key,value' }));
        var o = {}; (rows || []).forEach(function (r) { o[r.key] = r.value; });
        return o;
      },
      saveSettings: async function (obj) {
        if (!live) { S.settings = Object.assign({}, demo().settings, obj); commit(); return; }
        for (var k in obj) {
          await api(T + 'settings' + qs({ on_conflict: 'key' }), {
            method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
            body: JSON.stringify({ key: k, value: obj[k] })
          });
        }
      },

      listMembers: async function () {
        if (!live) return demo().members;
        return await api(T + 'profiles' + qs({ select: '*', order: 'created_at.asc' }));
      },
      saveMember: async function (m) {
        if (!live) {
          var list = demo().members;
          var i = list.findIndex(function (x) { return String(x.id) === String(m.id); });
          if (i >= 0) list[i] = Object.assign({}, list[i], m);
          commit(); return m;
        }
        return await api(T + 'profiles' + qs({ id: 'eq.' + m.id }), { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify(m) });
      },
      listInvites: async function () {
        if (!live) return demo().invites || [];
        return await api(T + 'invites' + qs({ select: '*' }));
      },
      addInvite: async function (email, role) {
        if (!live) { S.invites = (demo().invites || []).concat([{ email: email, role: role || 'writer' }]); commit(); return; }
        await api(T + 'invites', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates' }, body: JSON.stringify({ email: email, role: role || 'writer' }) });
      },
      removeInvite: async function (email) {
        if (!live) { S.invites = (demo().invites || []).filter(function (x) { return x.email !== email; }); commit(); return; }
        await api(T + 'invites' + qs({ email: 'eq.' + email }), { method: 'DELETE' });
      },

      listSuggestions: async function () {
        if (!live) return demo().suggestions;
        return await api(T + 'suggestions' + qs({ select: '*', order: 'created_at.desc' }));
      },
      deleteSuggestion: async function (id) {
        if (!live) { S.suggestions = demo().suggestions.filter(function (x) { return String(x.id) !== String(id); }); commit(); return; }
        await api(T + 'suggestions' + qs({ id: 'eq.' + id }), { method: 'DELETE' });
      },

      uploadImage: async function (file) {
        if (!live) {
          if (file.size > 700000) throw new Error('الصورة كبيرة. خليها أقل من ٧٠٠ كيلوبايت في الوضع التجريبي.');
          return await new Promise(function (res, rej) {
            var r = new FileReader();
            r.onload = function () { res(r.result); };
            r.onerror = rej;
            r.readAsDataURL(file);
          });
        }
        var cfg = Store.cfg();
        var ext = (file.name.split('.').pop() || 'jpg').toLowerCase();
        var path = 'u/' + Date.now() + '-' + shortId() + '.' + ext;
        var s = Store.getSession();
        var r = await fetch(cfg.url + '/storage/v1/object/media/' + path, {
          method: 'POST',
          headers: {
            apikey: cfg.key,
            Authorization: 'Bearer ' + ((s && s.access_token) || cfg.key),
            'Content-Type': file.type || 'image/jpeg',
            'x-upsert': 'true'
          },
          body: file
        });
        if (!r.ok) {
          var _t = '';
          try { _t = await r.text(); } catch (e) {}
          throw new Error('فشل رفع الصورة (' + r.status + ') ' + _t);
        }
        return cfg.url + '/storage/v1/object/public/media/' + path;
      }
    };
  })();

  var ME = null;
  var CACHE = { cats: null, series: null };
  function isEditor() { return ME && (ME.role === 'owner' || ME.role === 'editor'); }

  /* ---------------- الهيكل ---------------- */
  function shell(active, title, sub, bodyHTML, actionsHTML) {
    var nav = [
      ['#/dash', 'لوحة الحالة'],
      ['#/articles', 'المقالات'],
      ['#/categories', 'التصنيفات'],
      ['#/series', 'السلاسل'],
      ['#/suggestions', 'الاقتراحات'],
      ['#/theme', 'المظهر'],
      ['#/team', 'الفريق']
    ];
    /* الكاتب بيشوف لوحة الحالة والمقالات بس */
    if (!isEditor()) nav = nav.filter(function (n) { return n[0] === '#/dash' || n[0] === '#/articles'; });
    root.innerHTML =
      '<div class="shell">' +
        '<aside class="side">' +
          '<div class="brand">' +
            '<svg viewBox="0 0 40 40" fill="none"><path d="M5 29 Q20 7 35 29" stroke="#C8FAF9" stroke-width="2.7" stroke-linecap="round"/><circle cx="20" cy="18.4" r="3.3" fill="#C8FAF9"/></svg>' +
            '<div><b>مدى</b><i>Where science finds its voice</i></div>' +
          '</div>' +
          '<nav class="snav">' + nav.map(function (n) {
            return '<a href="' + n[0] + '" class="' + (active === n[0] ? 'on' : '') + '">' + n[1] + '</a>';
          }).join('') + '</nav>' +
          '<div class="side-foot">' +
            '<b>' + esc(ME ? (ME.name || ME.email) : '') + ' <span style="font-size:9px;letter-spacing:.14em;opacity:.65">· YOURS</span></b>' +
            (ME && ME.name_en ? '<span style="display:block;font-family:IBM Plex Mono,monospace;font-size:9.5px;letter-spacing:.16em;text-transform:uppercase;color:#F6E4E7;margin:2px 0 4px">' + esc(ME.name_en) + '</span>' : '') +
            '<span>' + esc(ME ? (ME.role === 'owner' ? 'Editor-in-Chief' : ME.role === 'editor' ? 'Editor' : 'Writer') : '') + '</span>' +
            '<div style="margin-top:8px"><a href="#/logout">تسجيل الخروج</a> · <a href="index.html" target="_blank">الموقع</a></div>' +
          '</div>' +
        '</aside>' +
        '<main class="main">' +
          '<div class="top"><div><h1>' + esc(title) + '</h1>' + (sub ? '<p class="sub">' + esc(sub) + '</p>' : '') + '</div>' +
          '<div style="display:flex;gap:8px;flex-wrap:wrap">' + (actionsHTML || '') + '</div></div>' +
          (DB.live ? '' : '<div class="notice n-demo">وضع تجريبي — التعديلات محفوظة على الجهاز ده بس، مش على الموقع. لما نوصّل قاعدة البيانات، كل حاجة هتتحفظ على السيرفر وتظهر لكل الزوار.</div>') +
          bodyHTML +
        '</main>' +
      '</div>';
  }

  var authMode = 'login';
  function loginView(err) {
    var signup = authMode === 'signup';
    root.innerHTML =
      '<div class="login-wrap"><div class="login">' +
        '<div class="brand2"><svg viewBox="0 0 40 40" fill="none" style="width:32px;height:32px"><path d="M5 29 Q20 7 35 29" stroke="#8C4553" stroke-width="2.7" stroke-linecap="round"/><circle cx="20" cy="18.4" r="3.3" fill="#8C4553"/></svg><b>مدى</b></div>' +
        '<h1>' + (signup ? 'حساب جديد' : 'دخول لوحة التحكم') + '</h1>' +
        (err ? '<div class="notice n-err">' + esc(err) + '</div>' : '') +
        (DB.live ? '' : '<div class="notice n-demo">الوضع التجريبي شغّال. ادخلي بأي كلمة سر.</div>') +
        (signup ? '<div class="fw"><label>الاسم</label><input id="nm" placeholder="اسمك"></div>' : '') +
        '<div class="fw"><label>البريد الإلكتروني</label><input id="em" type="email" placeholder="name@example.com" value="' + (DB.live || signup ? '' : 'heno.sci.01@gmail.com') + '"></div>' +
        '<div class="fw"><label>كلمة السر</label><input id="pw" type="password" placeholder="••••••••"></div>' +
        '<button class="btn btn-p" id="go">' + (signup ? 'إنشاء الحساب' : 'دخول') + '</button>' +
        '<div style="text-align:center;margin-top:16px;font-size:12.5px;color:#55466E">' +
          (signup ? 'عندك حساب؟ <a href="#" id="tog" style="color:#8C4553;font-weight:600">سجّلي دخول</a>'
                  : 'معندكش حساب؟ <a href="#" id="tog" style="color:#8C4553;font-weight:600">اعملي واحد</a>') +
        '</div>' +
      '</div></div>';
    document.getElementById('tog').onclick = function (ev) {
      ev.preventDefault(); authMode = signup ? 'login' : 'signup'; loginView();
    };
    var submit = function () {
      var em = document.getElementById('em').value.trim();
      var pw = document.getElementById('pw').value;
      if (!em || !pw) return toast('البريد وكلمة السر مطلوبين', true);
      if (signup) {
        var nm = document.getElementById('nm').value.trim();
        if (pw.length < 6) return toast('كلمة السر ٦ حروف على الأقل', true);
        Store.signUp(em, pw, nm).then(function (ses) {
          ME = ses.profile;
          if (ME && ME.active === false) { pendingView(); return; } if (ME && ME.role === 'reader') { readerView(); return; }
          go('#/dash'); route();
        }).catch(function (e) {
          if (e.needsConfirm) { authMode = 'login'; loginView(e.message); return; }
          loginView(e.message || 'مقدرناش نعمل الحساب');
        });
      } else {
        Store.signIn(em, pw).then(function (ses) {
          ME = ses.profile;
          if (ME && ME.active === false) { pendingView(); return; } if (ME && ME.role === 'reader') { readerView(); return; }
          go('#/dash'); route();
        }).catch(function (e) { loginView(e.message || 'حصل خطأ في الدخول'); });
      }
    };
    document.getElementById('go').onclick = submit;
    document.getElementById('pw').onkeydown = function (e) { if (e.key === 'Enter') submit(); };
  }

  function pendingView() {
    root.innerHTML =
      '<div class="login-wrap"><div class="login">' +
        '<h1>حسابك مستني موافقة</h1>' +
        '<p class="hint" style="text-align:center;margin-bottom:16px">الحساب اتعمل، بس لسه محتاج موافقة مسؤول الفريق قبل ما تقدر تكتب أو تنشر.</p>' +
        '<a class="btn" href="#/logout" style="width:100%;justify-content:center">خروج</a>' +
      '</div></div>';
  }

  function readerView() {
    root.innerHTML =
      '<div class="login-wrap"><div class="login">' +
        '<h1>حسابك حساب قارئ</h1>' +
        '<p class="hint" style="text-align:center;margin-bottom:16px">لوحة التحكم دي للفريق التحريري. حسابك بيدخل عشان يقرا، ومش بيقدر يكتب ولا ينشر.</p>' +
        '<a class="btn btn-p" href="index.html" style="width:100%;justify-content:center">ارجع للموقع واقرا</a>' +
        '<a class="btn" href="#/logout" style="width:100%;justify-content:center;margin-top:8px">خروج</a>' +
      '</div></div>';
  }

  function noAccessView() {
    root.innerHTML =
      '<div class="login-wrap"><div class="login">' +
        '<h1>الصفحة دي للمحرّرين بس</h1>' +
        '<p class="hint" style="text-align:center;margin-bottom:16px">حسابك كاتب، فمش هتقدر تفتح القسم ده. تكتب مقالاتك وتبعتها للمراجعة من صفحة المقالات.</p>' +
        '<a class="btn" href="#/articles" style="width:100%;justify-content:center">رجوع للمقالات</a>' +
      '</div></div>';
  }

  /* ---------------- لوحة الحالة ---------------- */
  async function dashView() {
    var arts = await DB.listArticles();
    var cnt = { published: 0, draft: 0, review: 0, archived: 0 };
    arts.forEach(function (a) { var s = a.status || 'draft'; cnt[s] = (cnt[s] || 0) + 1; });
    var review = arts.filter(function (a) { return a.status === 'review'; });
    var recent = arts.slice(0, 6);

    function rowOf(a) {
      var s = a.status || 'draft';
      return '<div class="row">' +
        (a.cover ? '<img class="thumb" src="' + esc(a.cover) + '" alt="">' : '<div class="thumb"></div>') +
        '<div class="t"><b>' + esc(a.title) + '</b><i>' + esc(a.author_name || '') + ' · ' + esc(Store.fmtDate(a.published_at || a.updated_at)) + '</i></div>' +
        '<span class="badge ' + STATUS[s].cls + '">' + STATUS[s].label + '</span>' +
        '<div class="acts"><a class="btn btn-s" href="#/article/' + a.id + '">فتح</a></div>' +
        '</div>';
    }

    shell('#/dash', 'لوحة الحالة', 'نظرة سريعة على اللي بيتكتب واللي مستني مراجعتك.',
      '<div class="cards">' +
        '<div class="card"><div class="k">منشور</div><div class="v">' + (cnt.published || 0) + '</div></div>' +
        '<div class="card"><div class="k">للمراجعة</div><div class="v">' + (cnt.review || 0) + '</div></div>' +
        '<div class="card"><div class="k">مسودات</div><div class="v">' + (cnt.draft || 0) + '</div></div>' +
        '<div class="card"><div class="k">مؤرشف</div><div class="v">' + (cnt.archived || 0) + '</div></div>' +
      '</div>' +
      (isEditor() && review.length
        ? '<div class="panel"><h2>مستني مراجعتك (' + review.length + ')</h2><div class="list">' + review.map(rowOf).join('') + '</div></div>'
        : '') +
      '<div class="panel"><h2>آخر التعديلات</h2><div class="list">' +
        (recent.length ? recent.map(rowOf).join('') : '<div class="empty">لسه مفيش مقالات.</div>') +
      '</div></div>',
      '<a class="btn btn-p" href="#/article/new">مقال جديد</a>');
  }

  /* ---------------- قائمة المقالات ---------------- */
  var artFilter = 'all';
  async function articlesView() {
    var arts = await DB.listArticles();
    CACHE.cats = await DB.listCategories();
    var counts = { all: arts.length };
    arts.forEach(function (a) { var s = a.status || 'draft'; counts[s] = (counts[s] || 0) + 1; });
    var list = artFilter === 'all' ? arts : arts.filter(function (a) { return (a.status || 'draft') === artFilter; });

    var chips = [['all', 'الكل'], ['draft', 'مسودات'], ['review', 'للمراجعة'], ['published', 'منشور'], ['archived', 'مؤرشف']]
      .map(function (c) {
        return '<button class="chip ' + (artFilter === c[0] ? 'on' : '') + '" data-f="' + c[0] + '">' + c[1] + ' (' + (counts[c[0]] || 0) + ')</button>';
      }).join('');

    var rows = list.map(function (a) {
      var s = a.status || 'draft';
      return '<div class="row">' +
        (a.cover ? '<img class="thumb" src="' + esc(a.cover) + '" alt="">' : '<div class="thumb"></div>') +
        '<div class="t"><b>' + esc(a.title) + '</b><i>' + esc(a.author_name || '') + ' · ' + esc(Store.fmtDate(a.published_at || a.updated_at)) + (a.episode ? ' · حلقة ' + a.episode : '') + '</i></div>' +
        '<span class="badge ' + STATUS[s].cls + '">' + STATUS[s].label + '</span>' +
        '<div class="acts"><a class="btn btn-s" href="#/article/' + a.id + '">تعديل</a></div>' +
        '</div>';
    }).join('');

    shell('#/articles', 'المقالات', 'كل اللي مكتوب، في أي حالة.',
      '<div class="filters">' + chips + '</div>' +
      '<div class="panel" style="padding:10px 16px"><div class="list">' + (rows || '<div class="empty">مفيش حاجة هنا.</div>') + '</div></div>',
      '<a class="btn btn-p" href="#/article/new">مقال جديد</a>');

    Array.prototype.forEach.call(document.querySelectorAll('.chip'), function (b) {
      b.onclick = function () { artFilter = b.getAttribute('data-f'); articlesView(); };
    });
  }

  /* ---------------- محرر المقال ---------------- */
  var draft = null;

  function blankArticle() {
    return {
      id: null, __isNew: true, slug: null, title: '', excerpt: '', cover: '',
      section_id: '', sub_id: '', series_id: '', episode: null,
      author_name: (ME && (ME.name || ME.email)) || '', read_minutes: 5,
      status: 'draft', published_at: null, likes: 0, body: [['p', '']], comments: []
    };
  }

  async function editorView(id) {
    var cats = CACHE.cats || (CACHE.cats = await DB.listCategories());
    var series = CACHE.series || (CACHE.series = await DB.listSeries());
    if (id === 'new') draft = blankArticle();
    else {
      var a = await DB.getArticle(id);
      if (!a) { toast('المقال مش موجود', true); go('#/articles'); return; }
      draft = JSON.parse(JSON.stringify(a));
      if (!draft.body || !draft.body.length) draft.body = [['p', '']];
    }
    var s = draft;
    var tops = cats.filter(function (c) { return !(c.parentId || c.parent_id); });
    var subs = cats.filter(function (c) { return (c.parentId || c.parent_id) === s.section_id; });

    function selOpts(list, val, labelKey) {
      return '<option value="">—</option>' + list.map(function (x) {
        return '<option value="' + esc(x.id) + '"' + (String(x.id) === String(val) ? ' selected' : '') + '>' + esc(x[labelKey || 'name']) + '</option>';
      }).join('');
    }

    var st = s.status || 'draft';
    var actions =
      '<button class="btn" id="save">حفظ</button>' +
      (isEditor()
        ? (st === 'published'
          ? '<button class="btn" id="unpub">رجّع لمسودة</button>'
          : '<button class="btn btn-p" id="pub">نشر</button>')
        : '') +
      (st === 'draft' ? '<button class="btn" id="torev">ابعت للمراجعة</button>' : '') +
      (st === 'published' ? '<a class="btn" target="_blank" href="index.html#/post/' + esc(s.slug || s.id) + '">شوفه على الموقع</a>' : '') +
      (isEditor() ? '<button class="btn btn-d" id="del">حذف</button>' : '');

    var body =
      '<div class="split">' +
        '<div>' +
          '<div class="panel">' +
            '<div class="fw"><label>العنوان</label><input id="f_title" value="' + esc(s.title) + '" placeholder="عنوان المقال"></div>' +
            '<div class="fw"><label>الوصف القصير (بيظهر تحت العنوان)</label><textarea id="f_excerpt" rows="2">' + esc(s.excerpt) + '</textarea></div>' +
            '<div class="grid3">' +
              '<div class="fw"><label>القسم</label><select id="f_section">' + selOpts(tops, s.section_id) + '</select></div>' +
              '<div class="fw"><label>التصنيف الفرعي</label><select id="f_sub">' + selOpts(subs, s.sub_id) + '</select></div>' +
              '<div class="fw"><label>وقت القراءة (دقايق)</label><input id="f_read" type="number" min="1" value="' + (s.read_minutes || 5) + '"></div>' +
            '</div>' +
            '<div class="grid3">' +
              '<div class="fw"><label>السلسلة</label><select id="f_series">' + selOpts(series, s.series_id, 'title') + '</select></div>' +
              '<div class="fw"><label>رقم الحلقة</label><input id="f_ep" type="number" min="1" value="' + (s.episode || '') + '"></div>' +
              '<div class="fw"><label>اسم الكاتب</label><input id="f_author" value="' + esc(s.author_name || '') + '"></div>' +
            '</div>' +
          '</div>' +
          '<div class="panel"><h2>نص المقال</h2><div class="blocks" id="blocks"></div>' +
            '<div class="addbar">' +
              '<button class="btn btn-s" data-add="p">+ فقرة</button>' +
              '<button class="btn btn-s" data-add="h4">+ عنوان</button>' +
              '<button class="btn btn-s" data-add="ul">+ قائمة</button>' +
              '<button class="btn btn-s" data-add="fig">+ صورة</button>' +
            '</div>' +
            '<details class="bulk"><summary>لصق نص كامل مرة واحدة</summary>' +
              '<div class="hint" style="margin:8px 0">الصقي النص كله هنا. كل سطر = بلوك. السطر اللي بيبدأ بـ ### يبقى عنوان، واللي بيبدأ بشرطة يبقى عنصر قائمة، وأي سطر تاني فقرة. السطور الفاضية بتتجاهل.</div>' +
              '<textarea id="bulkText" rows="12" placeholder="الصقي النص هنا…"></textarea>' +
              '<button class="btn btn-p" id="bulkGo" style="margin-top:8px">حوّلي النص لبلوكات</button>' +
              '<div class="hint" style="margin:12px 0 6px">أو ارفعي ملف النص (.txt) وهو بيتحوّل لوحده:</div>' +
              '<input type="file" id="bulkFile" accept=".txt,.md,text/plain">' +
            '</details>' +
          '</div>' +
        '</div>' +
        '<div>' +
          '<div class="panel"><h2>الصورة</h2>' +
            '<div id="coverPrev" style="height:110px;border-radius:4px;background:#0A1C40 center/cover no-repeat;margin-bottom:10px;' + (s.cover ? 'background-image:url(' + esc(s.cover) + ')' : '') + '"></div>' +
            '<input id="f_cover" value="' + esc(s.cover) + '" placeholder="رابط الصورة" style="margin-bottom:8px">' +
            '<input type="file" id="f_file" accept="image/*" style="font-size:12px">' +
            '<div class="hint">أو ارفعي صورة من جهازك مباشرة.</div>' +
          '</div>' +
          '<div class="panel"><h2>الحالة</h2>' +
            '<div style="margin-bottom:10px"><span class="badge ' + STATUS[st].cls + '">' + STATUS[st].label + '</span></div>' +
            (s.published_at ? '<div class="hint">تاريخ النشر: ' + esc(Store.fmtDate(s.published_at)) + '</div>' : '') +
            (s.reviewer_note ? '<div class="hint" style="color:#A8611C;margin-top:8px">ملاحظة المراجعة: ' + esc(s.reviewer_note) + '</div>' : '') +
          '</div>' +
        '</div>' +
      '</div>';

    shell('#/articles', s.id ? 'تعديل مقال' : 'مقال جديد', s.title || 'لسه من غير عنوان', body, actions);
    renderBlocks();

    function bulkParse(raw) {
      var blocks = [], cur = null;
      raw.split('\n').forEach(function (line) {
        var t = String(line).replace(/\s+$/, '');
        if (!t.trim()) return;
        if (/^#{2,4}\s+/.test(t)) { blocks.push(['h4', t.replace(/^#{2,4}\s+/, '').trim()]); cur = null; }
        else if (/^[-•*]\s+/.test(t)) {
          var item = t.replace(/^[-•*]\s+/, '').trim();
          if (cur && cur[0] === 'ul') cur[1].push(item);
          else { cur = ['ul', [item]]; blocks.push(cur); }
        } else { blocks.push(['p', t.trim()]); cur = null; }
      });
      return blocks;
    }

    function bulkApply(blocks) {
      if (!blocks || !blocks.length) return toast('مفيش نص', true);
      if (blocks.length < 3 && (document.getElementById('bulkText') && (document.getElementById('bulkText').value || '').length > 800))
        return toast('النص كله بقى سطر واحد واللزق ضيّع السطور. ارفعي ملف النص بدل اللزق.', true);
      if (!confirm('هيتم استبدال البلوكات الحالية (' + s.body.length + ') بـ ' + blocks.length + ' بلوك. نكمل؟')) return;
      s.body = blocks;
      renderBlocks();
      toast('اتحوّل لـ ' + blocks.length + ' بلوك');
    }

    var bulkGo = document.getElementById('bulkGo');
    if (bulkGo) bulkGo.onclick = function () {
      bulkApply(bulkParse(document.getElementById('bulkText').value || ''));
    };

    var bulkFile = document.getElementById('bulkFile');
    if (bulkFile) bulkFile.onchange = function () {
      var f = bulkFile.files && bulkFile.files[0];
      if (!f) return;
      var rd = new FileReader();
      rd.onload = function () { bulkApply(bulkParse(String(rd.result || ''))); };
      rd.readAsText(f, 'utf-8');
    };

    function renderBlocks() {
      var host = document.getElementById('blocks');
      host.innerHTML = s.body.map(function (b, i) {
        var type = b[0];
        var inner = '';
        if (type === 'ul') {
          inner = '<textarea rows="3" data-i="' + i + '" placeholder="كل عنصر في سطر">' + esc((b[1] || []).join('\n')) + '</textarea>';
        } else if (type === 'fig') {
          inner = '<input data-i="' + i + '" data-k="1" value="' + esc(b[1] || '') + '" placeholder="رابط الصورة" style="margin-bottom:6px">' +
                  '<input data-i="' + i + '" data-k="2" value="' + esc(b[2] || '') + '" placeholder="التعليق تحت الصورة">';
        } else {
          inner = '<textarea rows="' + (type === 'h4' ? 1 : 4) + '" data-i="' + i + '" placeholder="' + (type === 'h4' ? 'عنوان فرعي' : 'اكتب هنا') + '">' + esc(b[1] || '') + '</textarea>';
        }
        return '<div class="block"><div class="bh">' +
          '<select data-i="' + i + '" data-type="1">' +
            ['p:فقرة', 'h4:عنوان', 'ul:قائمة', 'fig:صورة'].map(function (o) {
              var p = o.split(':');
              return '<option value="' + p[0] + '"' + (type === p[0] ? ' selected' : '') + '>' + p[1] + '</option>';
            }).join('') +
          '</select><span class="sp"></span>' +
          '<button data-mv="up" data-i="' + i + '" title="لأعلى">↑</button>' +
          '<button data-mv="dn" data-i="' + i + '" title="لأسفل">↓</button>' +
          '<button data-rm="' + i + '" title="حذف">×</button>' +
          '</div>' + inner + '</div>';
      }).join('');

      Array.prototype.forEach.call(host.querySelectorAll('textarea, input'), function (el) {
        el.oninput = function () {
          var i = +el.getAttribute('data-i');
          var k = el.getAttribute('data-k');
          if (k === '1') s.body[i][1] = el.value;
          else if (k === '2') s.body[i][2] = el.value;
          else if (s.body[i][0] === 'ul') s.body[i][1] = el.value.split('\n').filter(function (x) { return x.trim(); });
          else s.body[i][1] = el.value;
        };
      });
      Array.prototype.forEach.call(host.querySelectorAll('select[data-type]'), function (el) {
        el.onchange = function () {
          var i = +el.getAttribute('data-i');
          var t = el.value;
          s.body[i] = t === 'ul' ? ['ul', []] : t === 'fig' ? ['fig', '', ''] : [t, s.body[i][1] || ''];
          renderBlocks();
        };
      });
      Array.prototype.forEach.call(host.querySelectorAll('button[data-rm]'), function (el) {
        el.onclick = function () { s.body.splice(+el.getAttribute('data-rm'), 1); if (!s.body.length) s.body = [['p', '']]; renderBlocks(); };
      });
      Array.prototype.forEach.call(host.querySelectorAll('button[data-mv]'), function (el) {
        el.onclick = function () {
          var i = +el.getAttribute('data-i');
          var j = el.getAttribute('data-mv') === 'up' ? i - 1 : i + 1;
          if (j < 0 || j >= s.body.length) return;
          var t = s.body[i]; s.body[i] = s.body[j]; s.body[j] = t; renderBlocks();
        };
      });
    }

    Array.prototype.forEach.call(document.querySelectorAll('.addbar [data-add]'), function (b) {
      b.onclick = function () {
        var t = b.getAttribute('data-add');
        s.body.push(t === 'ul' ? ['ul', []] : t === 'fig' ? ['fig', '', ''] : [t, '']);
        renderBlocks();
      };
    });

    document.getElementById('f_section').onchange = function () {
      s.section_id = this.value; s.sub_id = '';
      var subs2 = cats.filter(function (c) { return (c.parentId || c.parent_id) === s.section_id; });
      document.getElementById('f_sub').innerHTML = '<option value="">—</option>' + subs2.map(function (x) {
        return '<option value="' + esc(x.id) + '">' + esc(x.name) + '</option>';
      }).join('');
    };
    document.getElementById('f_cover').oninput = function () {
      s.cover = this.value;
      document.getElementById('coverPrev').style.backgroundImage = this.value ? 'url(' + this.value + ')' : '';
    };
    document.getElementById('f_file').onchange = async function () {
      if (!this.files[0]) return;
      try {
        toast('بنرفع الصورة…');
        var url = await DB.uploadImage(this.files[0]);
        s.cover = url;
        document.getElementById('f_cover').value = url;
        document.getElementById('coverPrev').style.backgroundImage = 'url(' + url + ')';
        toast('اترفعت');
      } catch (e) { toast(e.message, true); }
    };

    function collect() {
      s.title = document.getElementById('f_title').value.trim();
      s.excerpt = document.getElementById('f_excerpt').value.trim();
      s.section_id = document.getElementById('f_section').value || null;
      s.sub_id = document.getElementById('f_sub').value || null;
      s.series_id = document.getElementById('f_series').value || null;
      s.episode = +document.getElementById('f_ep').value || null;
      s.author_name = document.getElementById('f_author').value.trim();
      s.read_minutes = +document.getElementById('f_read').value || 5;
      s.cover = document.getElementById('f_cover').value.trim();
      return s;
    }

    async function save(status) {
      collect();
      if (!s.title) return toast('العنوان مطلوب', true);
      if (status) s.status = status;
      if (s.status === 'published' && !isEditor()) return toast('النشر للمحرّرين بس', true);
      if (s.status === 'published' && !s.published_at) s.published_at = todayISO();
      if (!s.slug) s.slug = 'p-' + shortId();
      if (!s.id) s.id = Store.uid();
      try {
        var saved = await DB.saveArticle(s);
        if (saved && saved.id) { s.id = saved.id; s.__isNew = false; }
        toast('اتحفظ');
        go('#/articles');
      } catch (e) { toast('مقدرناش نحفظ: ' + e.message, true); }
    }

    document.getElementById('save').onclick = function () { save(); };
    var pub = document.getElementById('pub');
    if (pub) pub.onclick = function () { save('published'); };
    var un = document.getElementById('unpub');
    if (un) un.onclick = function () { save('draft'); };
    var tr = document.getElementById('torev');
    if (tr) tr.onclick = function () { save('review'); };
    var del = document.getElementById('del');
    if (del) del.onclick = async function () {
      if (!confirm('متأكدة من حذف «' + (s.title || 'المقال') + '»؟')) return;
      await DB.deleteArticle(s.id);
      toast('اتحذف'); go('#/articles');
    };
  }

  /* ---------------- التصنيفات ---------------- */
  async function categoriesView() {
    var cats = await DB.listCategories();
    CACHE.cats = cats;
    var tops = cats.filter(function (c) { return !(c.parentId || c.parent_id); });
    var arts = await DB.listArticles();
    function countOf(id) { return arts.filter(function (a) { return a.section_id === id || a.sub_id === id; }).length; }

    var html = tops.map(function (p) {
      var subs = cats.filter(function (c) { return (c.parentId || c.parent_id) === p.id; });
      return '<div class="panel">' +
        '<div style="display:flex;align-items:center;gap:10px;margin-bottom:10px;flex-wrap:wrap">' +
          '<input value="' + esc(p.name) + '" data-cat="' + p.id + '" style="max-width:280px">' +
          '<span class="tag">' + countOf(p.id) + ' مادة</span>' +
          '<span style="flex:1"></span>' +
          '<button class="btn btn-s" data-toggle="' + p.id + '">' + (p.visible === false ? 'إظهار' : 'إخفاء') + '</button>' +
          '<button class="btn btn-s btn-d" data-del="' + p.id + '">حذف</button>' +
        '</div>' +
        '<div class="list">' + (subs.length ? subs.map(function (c) {
          return '<div class="row" style="padding:7px 4px">' +
            '<input value="' + esc(c.name) + '" data-cat="' + c.id + '" style="max-width:240px">' +
            '<span class="tag">' + countOf(c.id) + '</span>' +
            '<span style="flex:1"></span>' +
            '<button class="btn btn-s" data-toggle="' + c.id + '">' + (c.visible === false ? 'إظهار' : 'إخفاء') + '</button>' +
            '<button class="btn btn-s btn-d" data-del="' + c.id + '">حذف</button>' +
          '</div>';
        }).join('') : '<div class="empty" style="padding:14px 0">مفيش تصنيفات فرعية.</div>') + '</div>' +
        '<div class="addbar"><button class="btn btn-s" data-addsub="' + p.id + '">+ تصنيف فرعي</button></div>' +
      '</div>';
    }).join('');

    shell('#/categories', 'التصنيفات', 'الأقسام اللي بتظهر في القايمة على الموقع.',
      html + '<div class="addbar" style="margin-top:6px"><button class="btn btn-p" id="addTop">+ قسم رئيسي</button></div>');

    Array.prototype.forEach.call(document.querySelectorAll('[data-cat]'), function (el) {
      el.onchange = async function () {
        var c = cats.filter(function (x) { return x.id === el.getAttribute('data-cat'); })[0];
        await DB.saveCategory({ id: c.id, name: el.value.trim() });
        toast('اتحفظ');
      };
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-toggle]'), function (el) {
      el.onclick = async function () {
        var id = el.getAttribute('data-toggle');
        var c = cats.filter(function (x) { return x.id === id; })[0];
        await DB.saveCategory({ id: id, visible: c.visible === false });
        categoriesView();
      };
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-del]'), function (el) {
      el.onclick = async function () {
        if (!confirm('حذف التصنيف؟ المقالات اللي جواه هتفضل موجودة بس مش هتبان تحت تصنيف.')) return;
        await DB.deleteCategory(el.getAttribute('data-del'));
        CACHE.cats = null; categoriesView();
      };
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-addsub]'), function (el) {
      el.onclick = async function () {
        var name = prompt('اسم التصنيف الفرعي:');
        if (!name) return;
        await DB.saveCategory({ __isNew: true, name: name.trim(), parent_id: el.getAttribute('data-addsub'), sort: 99, visible: true });
        CACHE.cats = null; categoriesView();
      };
    });
    document.getElementById('addTop').onclick = async function () {
      var name = prompt('اسم القسم الرئيسي:');
      if (!name) return;
      await DB.saveCategory({ __isNew: true, name: name.trim(), parent_id: null, sort: 99, visible: true });
      CACHE.cats = null; categoriesView();
    };
  }

  /* ---------------- السلاسل ---------------- */
  async function seriesView() {
    var list = await DB.listSeries();
    CACHE.series = list;
    var arts = await DB.listArticles();
    var html = list.map(function (s) {
      var n = arts.filter(function (a) { return a.series_id === s.id; }).length;
      return '<div class="row">' +
        (s.cover ? '<img class="thumb" src="' + esc(s.cover) + '" alt="">' : '<div class="thumb"></div>') +
        '<div class="t"><b>' + esc(s.title) + '</b><i>' + esc(s.desc || '') + '</i></div>' +
        '<span class="tag">' + n + ' حلقة</span>' +
        '<div class="acts"><button class="btn btn-s" data-ed="' + s.id + '">تعديل</button><button class="btn btn-s btn-d" data-del="' + s.id + '">حذف</button></div>' +
      '</div>';
    }).join('');
    shell('#/series', 'السلاسل', 'مجموعة مقالات مترتبة بترتيب الحلقات.',
      '<div class="panel" style="padding:10px 16px"><div class="list">' + (html || '<div class="empty">لسه مفيش سلاسل.</div>') + '</div></div>',
      '<button class="btn btn-p" id="add">+ سلسلة جديدة</button>');

    async function edit(s) {
      var title = prompt('عنوان السلسلة:', s ? s.title : '');
      if (!title) return;
      var desc = prompt('وصف قصير:', s ? (s.desc || '') : '');
      if (desc === null) return;
      await DB.saveSeries(s ? { id: s.id, title: title, desc: desc } : { __isNew: true, title: title, desc: desc, sort: list.length });
      CACHE.series = null; seriesView();
    }
    document.getElementById('add').onclick = function () { edit(null); };
    Array.prototype.forEach.call(document.querySelectorAll('[data-ed]'), function (b) {
      b.onclick = function () { edit(list.filter(function (x) { return x.id === b.getAttribute('data-ed'); })[0]); };
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-del]'), function (b) {
      b.onclick = async function () {
        if (!confirm('حذف السلسلة؟ المقالات هتفضل موجودة من غير سلسلة.')) return;
        await DB.deleteSeries(b.getAttribute('data-del'));
        CACHE.series = null; seriesView();
      };
    });
  }

  /* ---------------- المظهر ---------------- */
  async function themeView() {
    var st = await DB.getSettings();
    var cur = st.palette || 'navy';
    var swatches = {
      navy: ['#0A1C40', '#276598', '#C8FAF9', '#E7E3D9'],
      emerald: ['#0B2E28', '#12715E', '#C8F5E4', '#E7E3D9'],
      wine: ['#3A0F1E', '#8C2F45', '#F7DCE2', '#E7E3D9'],
      charcoal: ['#1B1B1B', '#8A6A2F', '#F2E3C2', '#E7E3D9'],
      plum: ['#241239', '#5B3A8C', '#E6DAF7', '#E7E3D9']
    };
    var palHTML = Object.keys(Store.PALETTES).map(function (k) {
      var p = Store.PALETTES[k];
      return '<button class="pal ' + (k === cur ? 'on' : '') + '" data-pal="' + k + '">' +
        '<div class="sw">' + swatches[k].map(function (c) { return '<span style="background:' + c + '"></span>'; }).join('') + '</div>' +
        '<b>' + esc(p.label) + '</b></button>';
    }).join('');

    shell('#/theme', 'المظهر', 'اسم المنصة والتوليفة اللونية.',
      '<div class="panel"><h2>اسم المنصة</h2>' +
        '<div class="grid2">' +
          '<div class="fw"><label>الاسم</label><input id="s_name" value="' + esc(st.siteName || 'مدى') + '"></div>' +
          '<div class="fw"><label>السطر التحتي</label><input id="s_tag" value="' + esc(st.tagline || '') + '"></div>' +
        '</div>' +
        '<button class="btn btn-p" id="saveName">حفظ</button>' +
      '</div>' +
      '<div class="panel"><h2>التوليفة اللونية</h2>' +
        '<p class="hint" style="margin-bottom:14px">الألوان متظبطة كمجموعة واحدة. اختاري توليفة، والتغيير بيظهر على الموقع كله.</p>' +
        '<div class="pals">' + palHTML + '</div>' +
        '<p class="hint" style="margin-top:14px">لو عايزة لون معيّن مش موجود، قوليلي وأنا أعمله توليفة كاملة.</p>' +
      '</div>');

    document.getElementById('saveName').onclick = async function () {
      await DB.saveSettings({ siteName: document.getElementById('s_name').value.trim() || 'مدى', tagline: document.getElementById('s_tag').value.trim() });
      toast('اتحفظ');
    };
    Array.prototype.forEach.call(document.querySelectorAll('[data-pal]'), function (b) {
      b.onclick = async function () {
        var k = b.getAttribute('data-pal');
        await DB.saveSettings({ palette: k });
        await Store.applyPalette(k);
        toast('التوليفة اتغيّرت');
        themeView();
      };
    });
  }

  /* ---------------- الفريق ---------------- */
  async function teamView() {
    var allMembers = await DB.listMembers();
    var invites = await DB.listInvites();
    var readers = allMembers.filter(function (m) { return m.role === 'reader'; });
    var members = allMembers.filter(function (m) { return m.role !== 'reader'; });
    var html = members.map(function (m) {
      return '<div class="row">' +
        '<div class="t"><b>' + esc(m.name || m.email) + '</b><i>' + esc(m.email) + '</i>' +
          (m.phone ? '<i style="opacity:.8">' + esc(m.phone) + '</i>' : '') +
          (m.pitch ? '<i style="opacity:.8">' + esc(m.pitch) + '</i>' : '') +
        '</div>' +
        '<input value="' + esc(m.name_en || '') + '" data-en="' + m.id + '" placeholder="English name" style="max-width:170px;font-family:IBM Plex Mono,monospace;font-size:11.5px;letter-spacing:.08em">' +
        (m.role === 'owner'
          ? '<span class="badge b-pub">Editor-in-Chief</span>'
          : '<select data-role="' + m.id + '" style="max-width:130px">' +
              ['editor:Editor', 'writer:Writer'].map(function (o) {
                var p = o.split(':');
                return '<option value="' + p[0] + '"' + (m.role === p[0] ? ' selected' : '') + '>' + p[1] + '</option>';
              }).join('') + '</select>') +
        (m.role === 'owner' ? '' : '<button class="btn btn-s" data-act="' + m.id + '">' + (m.active === false ? 'تفعيل' : 'إيقاف') + '</button>') +
      '</div>';
    }).join('');

    var inv = invites.map(function (i) {
      return '<div class="row"><div class="t"><b>' + esc(i.email) + '</b><i>دعوة معلّقة</i></div>' +
        '<button class="btn btn-s btn-d" data-uninv="' + esc(i.email) + '">إلغاء</button></div>';
    }).join('');

    shell('#/team', 'الفريق', 'مين بيكتب، ومين بيراجع.',
      '<div class="panel"><h2>الأعضاء</h2>' +
        '<p class="hint" style="margin-bottom:10px">اللي اختار «بكتب» بيظهر هنا وهو موقوف. دوسي «تفعيل» يبقى كاتب. وفي ' + readers.length + ' قارئ مسجّل مش بيظهروا هنا.</p>' +
        '<div class="list">' + html + '</div></div>' +
      '<div class="panel"><h2>دعوات</h2>' +
        '<p class="hint" style="margin-bottom:10px">اكتبي إيميل زميلك. بعد كده يعمل حساب بنفس الإيميل من صفحة الدخول، وهيتفعّل تلقائياً ككاتب.</p>' +
        '<div style="display:flex;gap:8px"><input id="inv_email" placeholder="name@example.com" style="max-width:320px">' +
        '<button class="btn btn-p" id="inv_go">دعوة</button></div>' +
        '<div class="list" style="margin-top:14px">' + (inv || '') + '</div>' +
      '</div>' +
      '<div class="panel"><h2>الصلاحيات</h2>' +
        '<p class="hint">الكاتب: بيكتب ويبعت للمراجعة، ومش بينشر. المحرّر: بيراجع وينشر ويعدّل أي مقال. المسؤول: كل حاجة، ومعه إعدادات الموقع والفريق.</p>' +
      '</div>');

    Array.prototype.forEach.call(document.querySelectorAll('[data-en]'), function (inp) {
      inp.onchange = async function () {
        await DB.saveMember({ id: inp.getAttribute('data-en'), name_en: inp.value.trim() });
        toast('اتحفظ');
        if (ME && String(ME.id) === inp.getAttribute('data-en')) ME.name_en = inp.value.trim();
      };
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-role]'), function (s) {
      s.onchange = async function () {
        await DB.saveMember({ id: s.getAttribute('data-role'), role: s.value });
        toast('اتغيّرت الصلاحية');
      };
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-act]'), function (b) {
      b.onclick = async function () {
        var m = members.filter(function (x) { return x.id === b.getAttribute('data-act'); })[0];
        await DB.saveMember({ id: m.id, active: m.active === false });
        teamView();
      };
    });
    document.getElementById('inv_go').onclick = async function () {
      var e = document.getElementById('inv_email').value.trim();
      if (!e || e.indexOf('@') < 0) return toast('اكتبي إيميل صحيح', true);
      await DB.addInvite(e, 'writer');
      toast('الدعوة اتسجلت'); teamView();
    };
    Array.prototype.forEach.call(document.querySelectorAll('[data-uninv]'), function (b) {
      b.onclick = async function () { await DB.removeInvite(b.getAttribute('data-uninv')); teamView(); };
    });
  }

  /* ---------------- الاقتراحات ---------------- */
  async function suggestionsView() {
    var list = await DB.listSuggestions();
    var html = list.map(function (s) {
      return '<div class="row">' +
        '<div class="t"><b>' + esc(s.title) + '</b><i>' + esc(s.desc || '') + '</i></div>' +
        '<span class="tag">' + esc(s.type || 'موضوع') + '</span>' +
        '<span class="tag">' + (s.votes || 0) + ' صوت</span>' +
        '<div class="acts"><button class="btn btn-s btn-d" data-del="' + s.id + '">حذف</button></div>' +
      '</div>';
    }).join('');
    shell('#/suggestions', 'الاقتراحات', 'المواضيع اللي الزوار والفريق بيقترحوها.',
      '<div class="panel" style="padding:10px 16px"><div class="list">' + (html || '<div class="empty">مفيش اقتراحات لسه.</div>') + '</div></div>');

    Array.prototype.forEach.call(document.querySelectorAll('[data-del]'), function (b) {
      b.onclick = async function () {
        if (!confirm('حذف الاقتراح؟')) return;
        await DB.deleteSuggestion(b.getAttribute('data-del'));
        suggestionsView();
      };
    });
  }

  /* ---------------- التوجيه ---------------- */
  var routes = {
    dash: dashView, articles: articlesView, categories: categoriesView,
    series: seriesView, theme: themeView, team: teamView, suggestions: suggestionsView
  };
  /* الصفحات دي للمحرّرين والمسؤول بس */
  var EDITOR_ONLY = { categories: 1, series: 1, theme: 1, team: 1, suggestions: 1 };

  async function route() {
    var h = location.hash.replace(/^#\/?/, '') || 'dash';
    if (h === 'logout') { Store.signOut(); ME = null; location.hash = ''; loginView(); return; }
    if (!ME) {
      var s = Store.getSession();
      if (s && s.profile) ME = s.profile; else { loginView(); return; }
    }
    if (ME && ME.active === false) { pendingView(); return; } if (ME && ME.role === 'reader') { readerView(); return; }
    if (EDITOR_ONLY[h] && !isEditor()) { noAccessView(); return; }
    try {
      if (h.indexOf('article/') === 0) return await editorView(h.slice(8));
      if (routes[h]) return await routes[h]();
      go('#/dash');
    } catch (e) {
      console.error(e);
      shell('#/dash', 'حصل خطأ', '', '<div class="notice n-err">' + esc(e.message || String(e)) + '</div>');
    }
  }

  window.addEventListener('hashchange', route);

  (async function () {
    try {
      var st = await DB.getSettings();
      if (st && st.palette) await Store.applyPalette(st.palette);
    } catch (e) {}
    var s = Store.getSession();
    if (s && s.profile) ME = s.profile;
    if (!ME && !DB.live) {
      var owner = (Store.demoState().members || [])[0];
      if (owner) { ME = owner; Store.signIn(owner.email, '').catch(function () {}); }
    }
    route();
  })();
})();
