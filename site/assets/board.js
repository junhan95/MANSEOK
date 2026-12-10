/*
 * 만석중앙교회 커뮤니티 화면
 * <body data-page="community | board | login | admin"> 에 따라 해당 화면을 그립니다.
 * 게시판 주소: board.html#자유게시판slug  (예: board.html#free, board.html#free/12, board.html#free/write)
 */
(function () {
  'use strict';
  var D = window.MSData, P = D.P;
  var S = { user: null, boards: [], groups: [] };
  var PAGE_SIZE = 15;

  /* ---------------- 공통 도우미 ---------------- */
  function $(s, r) { return (r || document).querySelector(s); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function fmt(iso) {
    if (!iso) return '';
    var d = new Date(iso.length === 10 ? iso + 'T00:00:00' : iso);
    if (isNaN(d)) return esc(iso);
    return d.getFullYear() + '.' + pad(d.getMonth() + 1) + '.' + pad(d.getDate());
  }
  function rich(text) {
    return esc(text)
      .replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" target="_blank" rel="noopener nofollow">$1</a>')
      .replace(/\n/g, '<br>');
  }
  /* ---------------- 서식 있는 본문 ----------------
   * 서식 편집기로 쓴 글은 본문 앞에 RICH 표시를 붙여 HTML 로 저장합니다. (표시 없는 예전 글은 일반 텍스트)
   * 화면에 그릴 때는 허용한 태그·스타일만 남기고 모두 지웁니다. */
  var RICH = '<!--rich-->';
  var OK_TAGS = { B: 1, STRONG: 1, I: 1, EM: 1, U: 1, S: 1, STRIKE: 1, H3: 1, P: 1, DIV: 1, BR: 1, UL: 1, OL: 1, LI: 1, BLOCKQUOTE: 1, A: 1, SPAN: 1, FONT: 1 };
  var DROP_TAGS = /^(SCRIPT|STYLE|IFRAME|OBJECT|EMBED|TEMPLATE|SVG|MATH|NOSCRIPT|TITLE|META|LINK|FORM|INPUT|TEXTAREA|SELECT|BUTTON|IMG|VIDEO|AUDIO)$/;
  var COLOR_RE = /^(#[0-9a-f]{3,8}|rgba?\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*(,\s*[\d.]+\s*)?\))$/i;
  function isRich(b) { return String(b || '').indexOf(RICH) === 0; }
  function cleanStyle(el) {
    var st = el.style || {}, out = [];
    if (st.color && COLOR_RE.test(st.color)) out.push('color:' + st.color);
    if (st.backgroundColor && COLOR_RE.test(st.backgroundColor)) out.push('background-color:' + st.backgroundColor);
    if (/^(left|center|right|justify)$/.test(st.textAlign || '')) out.push('text-align:' + st.textAlign);
    if (/^(bold|[6-9]00)$/.test(st.fontWeight || '')) out.push('font-weight:700');
    if (st.fontStyle === 'italic') out.push('font-style:italic');
    var td = st.textDecorationLine || st.textDecoration || '';
    var deco = ['underline', 'line-through'].filter(function (d) { return td.indexOf(d) >= 0; });
    if (deco.length) out.push('text-decoration:' + deco.join(' '));
    return out.join(';');
  }
  function cleanNode(node) {
    Array.prototype.slice.call(node.childNodes).forEach(function (n) {
      if (n.nodeType === 3) return;
      if (n.nodeType !== 1) { n.parentNode.removeChild(n); return; }
      var tag = n.tagName.toUpperCase();
      if (DROP_TAGS.test(tag)) { n.parentNode.removeChild(n); return; }
      cleanNode(n);
      if (!OK_TAGS[tag]) { while (n.firstChild) n.parentNode.insertBefore(n.firstChild, n); n.parentNode.removeChild(n); return; }
      var style = cleanStyle(n);
      if (tag === 'FONT') {
        var c = n.getAttribute('color');
        if (c && COLOR_RE.test(c)) style = 'color:' + c + (style ? ';' + style : '');
      }
      var href = tag === 'A' ? String(n.getAttribute('href') || '').trim() : '';
      var el = n;
      if (tag === 'FONT') { el = n.ownerDocument.createElement('span'); while (n.firstChild) el.appendChild(n.firstChild); n.parentNode.replaceChild(el, n); }
      Array.prototype.slice.call(el.attributes).forEach(function (a) { el.removeAttribute(a.name); });
      if (style) el.setAttribute('style', style);
      if (tag === 'A') {
        if (/^https?:\/\//i.test(href)) { el.setAttribute('href', href); el.setAttribute('target', '_blank'); el.setAttribute('rel', 'noopener nofollow'); }
        else { while (el.firstChild) el.parentNode.insertBefore(el.firstChild, el); el.parentNode.removeChild(el); }
      }
    });
  }
  function cleanHtml(html) {
    var t = document.createElement('template');
    t.innerHTML = String(html || '');
    cleanNode(t.content);
    return t.innerHTML;
  }
  function bodyHtml(b) { return isRich(b) ? cleanHtml(String(b).slice(RICH.length)) : rich(b); }

  /* 서식 편집기 (굵게·색·정렬·목록 등) */
  var RTE_COLORS = [['기본', '#1d2421'], ['빨강', '#c0392b'], ['주황', '#d35400'], ['초록', '#22473a'], ['파랑', '#1f5fa8'], ['보라', '#6c3fa0'], ['회색', '#777777']];
  var RTE_MARKS = [['노랑', '#fff3a3'], ['연두', '#dcf3c8'], ['하늘', '#d6ecff'], ['분홍', '#ffdbe4'], ['지우기', 'transparent']];
  function rteHtml(initial) {
    function b(cmd, label, title, arg) {
      return '<button type="button" class="rte-btn" data-cmd="' + cmd + '"' + (arg ? ' data-arg="' + arg + '"' : '') + ' title="' + title + '" aria-label="' + title + '">' + label + '</button>';
    }
    function sel(id, title, list) {
      return '<select class="rte-sel" data-sel="' + id + '" title="' + title + '" aria-label="' + title + '"><option value="">' + title + '</option>' +
        list.map(function (c) { return '<option value="' + c[1] + '">' + c[0] + '</option>'; }).join('') + '</select>';
    }
    return '<div class="full rte-wrap"><span class="rte-label">내용</span><div class="rte">' +
      '<div class="rte-bar" role="toolbar" aria-label="글 꾸미기">' +
        b('bold', '<b>가</b>', '굵게') + b('italic', '<i>가</i>', '기울임') + b('underline', '<u>가</u>', '밑줄') + b('strikeThrough', '<s>가</s>', '취소선') +
        '<span class="rte-sep"></span>' +
        b('formatBlock', '제목', '소제목', 'H3') + b('formatBlock', '본문', '본문 글씨', 'P') +
        '<span class="rte-sep"></span>' +
        sel('fore', '글자색', RTE_COLORS) + sel('mark', '형광펜', RTE_MARKS) +
        '<span class="rte-sep"></span>' +
        b('justifyLeft', '왼쪽', '왼쪽 정렬') + b('justifyCenter', '가운데', '가운데 정렬') +
        '<span class="rte-sep"></span>' +
        b('insertUnorderedList', '• 목록', '점 목록') + b('insertOrderedList', '1. 목록', '번호 목록') + b('formatBlock', '“ 인용', '인용', 'BLOCKQUOTE') +
        '<span class="rte-sep"></span>' +
        b('createLink', '링크', '링크 넣기') + b('removeFormat', '서식 지우기', '서식 지우기') +
      '</div>' +
      '<div class="rte-area post-body" id="rte" contenteditable="true" role="textbox" aria-multiline="true" aria-label="내용">' + initial + '</div>' +
      '</div></div>';
  }
  function bindRte(root) {
    var area = $('#rte', root); if (!area) return null;
    var saved = null;
    function save() {
      var s = window.getSelection();
      if (s.rangeCount && area.contains(s.getRangeAt(0).commonAncestorContainer)) saved = s.getRangeAt(0).cloneRange();
    }
    function restore() {
      area.focus();
      if (saved) { var s = window.getSelection(); s.removeAllRanges(); s.addRange(saved); }
    }
    function run(cmd, arg, css) {
      restore();
      try { document.execCommand('styleWithCSS', false, !!css); } catch (e) { /* 일부 브라우저 미지원 */ }
      document.execCommand(cmd, false, arg == null ? null : arg);
      save();
    }
    ['keyup', 'mouseup', 'input', 'focus'].forEach(function (ev) { area.addEventListener(ev, save); });
    document.addEventListener('selectionchange', save);
    root.querySelectorAll('.rte-btn').forEach(function (btn) {
      btn.addEventListener('mousedown', function (e) { e.preventDefault(); });
      btn.addEventListener('click', function () {
        var cmd = btn.getAttribute('data-cmd'), arg = btn.getAttribute('data-arg');
        if (cmd === 'formatBlock') arg = '<' + arg + '>';
        if (cmd === 'createLink') {
          var url = prompt('연결할 주소를 넣어 주세요 (https://로 시작)', 'https://');
          if (!url || !/^https?:\/\/\S+$/i.test(url.trim())) return;
          var s = saved;
          if (!s || s.collapsed) { restore(); document.execCommand('insertText', false, url.trim()); return; }
          arg = url.trim();
        }
        run(cmd, arg);
      });
    });
    root.querySelectorAll('.rte-sel').forEach(function (s) {
      s.addEventListener('change', function () {
        if (!s.value) return;
        if (s.getAttribute('data-sel') === 'fore') run('foreColor', s.value, true);
        else run('hiliteColor', s.value, true);
        s.value = '';
      });
    });
    // 다른 곳에서 복사해 온 글은 서식 없이 붙여 넣기 (워드·웹페이지의 지저분한 서식 방지)
    area.addEventListener('paste', function (e) {
      var text = (e.clipboardData || window.clipboardData).getData('text/plain');
      if (text == null) return;
      e.preventDefault();
      document.execCommand('insertText', false, text);
    });
    return {
      value: function () {
        if (!area.textContent.trim()) return '';
        return RICH + cleanHtml(area.innerHTML);
      }
    };
  }

  // 링크로 쓸 주소: http(s) 로 시작할 때만 허용 (javascript: 같은 주소 차단)
  function httpUrl(u) { u = String(u || '').trim(); return /^https?:\/\//i.test(u) ? u : ''; }
  function ytId(url) {
    var m = String(url || '').match(/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|live\/|shorts\/)|youtu\.be\/)([\w-]{11})/);
    return m ? m[1] : null;
  }
  function boardBy(slug) { return S.boards.filter(function (b) { return b.slug === slug; })[0]; }
  function groupName(id) { var g = S.groups.filter(function (x) { return x.id === id; })[0]; return g ? g.name : ''; }
  function levelText(b) {
    var w = b.write_level === 'group' ? (groupName(b.group_id) || '기관') + ' 회원' : D.LEVELS.write[b.write_level];
    var r = b.read_level === 'group' ? (groupName(b.group_id) || '기관') + ' 회원' : D.LEVELS.read[b.read_level];
    return { read: r, write: w };
  }
  function msg(type, text) { return '<div class="msg ' + type + '">' + esc(text) + '</div>'; }
  function loading() { return '<div class="empty">불러오는 중…</div>'; }
  function errBox(e) { return msg('err', (e && e.message) || '오류가 발생했습니다.'); }
  function canManage(u) { return P.isStaff(u); }
  function who(u) { return ((u.name || '') + ' ' + (u.title || '')).trim() || u.email || '회원'; }
  function size(n) { return n >= 1048576 ? (n / 1048576).toFixed(1) + 'MB' : Math.ceil(n / 1024) + 'KB'; }

  /* ---------------- 로그인 표시줄 ---------------- */
  function renderAuthBar() {
    var el = $('#authbar'); if (!el) return;
    var u = S.user, left, right;
    var admin = canManage(u) ? '<a class="linkbtn" href="admin.html">관리자</a>' : '';
    if (D.mode === 'demo') {
      var opts = Object.keys(D.demoUsers).map(function (k) {
        return '<option value="' + k + '"' + (D.demoKey() === k ? ' selected' : '') + '>' + esc(D.demoUsers[k].label) + '</option>';
      }).join('');
      left = '<span class="demo-flag">데모 모드</span> <span class="muted">DB 미연결 · 이 브라우저에만 저장됩니다</span>';
      right = '<label class="demo-pick">사용자 전환 <select id="demo-user">' + opts + '</select></label> ' + admin;
    } else if (u) {
      left = '<b>' + esc(who(u)) + '</b>님' + (u.role === 'admin' || u.role === 'staff' ? ' · ' + esc(D.ROLES[u.role]) : '');
      if (P.needsSignup(u)) left += ' <a class="todo keep" href="login.html">회원가입을 마쳐 주세요</a>';
      else if (P.needsApproval(u)) left += ' <span class="wait-flag">승인 대기 · 교역자 승인 후 글쓰기 · 댓글 가능</span>';
      right = admin + ' <a class="linkbtn" href="login.html">내 정보</a> <button class="linkbtn" id="logout" type="button">로그아웃</button>';
    } else {
      left = '<span class="muted">로그인하면 글쓰기와 댓글을 이용할 수 있습니다</span>';
      right = '<a class="linkbtn" href="login.html">로그인 · 회원가입</a>';
      left = '<span class="muted">구글 · 네이버 · 카카오로 로그인하면 글쓰기와 댓글을 이용할 수 있습니다</span>';
    }
    el.innerHTML = '<div class="wrap"><div>' + left + '</div><div class="authbar-r">' + right + '</div></div>';
    var sel = $('#demo-user', el);
    if (sel) sel.addEventListener('change', function () { D.setDemoUser(sel.value).then(boot); });
    var lo = $('#logout', el);
    if (lo) lo.addEventListener('click', function () { D.signOut().then(boot); });
  }

  /* ====================================================================
   * 커뮤니티 메인 (community.html)
   * ==================================================================== */
  function renderCommunity() {
    var root = $('#community'); if (!root) return;
    var u = S.user;
    var quick = D.CATEGORIES.map(function (cat) {
      var list = S.boards.filter(function (b) { return b.category === cat.key; });
      if (!list.length) return '';
      return '<div class="qrow"><a class="qcat" href="#cat-' + esc(cat.key) + '">' + esc(cat.name) + '</a><div class="qlinks">' +
        list.map(function (b) {
          var locked = !P.canRead(u, b);
          return '<a href="board.html#' + esc(b.slug) + '"' + (locked ? ' class="locked" title="' + esc(levelText(b).read) + ' 게시판"' : '') + '>' + esc(b.name) + '</a>';
        }).join('') + '</div></div>';
    }).join('');
    root.innerHTML = (quick ? '<nav class="quick" aria-label="게시판 바로가기">' + quick + '</nav>' : '') + D.CATEGORIES.map(function (cat) {
      var list = S.boards.filter(function (b) { return b.category === cat.key; });
      if (!list.length) return '';
      return '<div class="cat" id="cat-' + esc(cat.key) + '"><h2 class="serif cat-title">' + esc(cat.name) + '</h2><div class="board-cards">' +
        list.map(function (b) {
          var lv = levelText(b);
          return '<div class="b-card" data-board="' + esc(b.slug) + '">' +
            '<h3><a href="board.html#' + esc(b.slug) + '">' + esc(b.name) + '</a></h3>' +
            '<p class="desc">' + esc(b.description) + '</p>' +
            '<div class="chips"><span class="chip">읽기 · ' + esc(lv.read) + '</span><span class="chip">쓰기 · ' + esc(lv.write) + '</span></div>' +
            (P.canRead(u, b) ? '<ul class="latest"><li class="lock">불러오는 중…</li></ul>'
                             : '<p class="lock">' + esc(lv.read) + ' 게시판입니다.</p>') +
            '<a class="more" href="board.html#' + esc(b.slug) + '">게시판 가기 →</a></div>';
        }).join('') + '</div></div>';
    }).join('');

    S.boards.forEach(function (b) {
      if (!P.canRead(u, b)) return;
      var ul = $('[data-board="' + b.slug + '"] .latest', root);
      D.listPosts(b, { page: 1, size: 3, q: '' }).then(function (r) {
        ul.innerHTML = r.rows.length ? r.rows.map(function (p) {
          return '<li><a href="board.html#' + esc(b.slug) + '/' + p.id + '"><span>' + esc(p.title) + '</span><time>' + fmt(p.created_at) + '</time></a></li>';
        }).join('') : '<li class="lock">아직 글이 없습니다.</li>';
      }).catch(function (e) { ul.innerHTML = '<li class="lock">' + esc(e.message) + '</li>'; });
    });
  }

  /* ====================================================================
   * 게시판 (board.html) — 해시 주소로 목록/보기/쓰기 전환
   * ==================================================================== */
  function parseHash() {
    var h = location.hash.replace(/^#\/?/, '');
    try { h = decodeURIComponent(h); } catch (e) { /* 그대로 */ }
    var qi = h.indexOf('?');
    var path = qi < 0 ? h : h.slice(0, qi);
    var qs = new URLSearchParams(qi < 0 ? '' : h.slice(qi + 1));
    var parts = path.split('/').filter(Boolean);
    return { slug: parts[0] || 'free', id: parts[1] && /^\d+$/.test(parts[1]) ? +parts[1] : null,
      action: parts[1] === 'write' ? 'write' : parts[2] === 'edit' ? 'edit' : null,
      page: Math.max(1, +qs.get('page') || 1), q: qs.get('q') || '' };
  }

  function renderTabs(active) {
    var nav = $('#board-tabs'); if (!nav) return;
    nav.innerHTML = '<div class="wrap">' + S.boards.map(function (b) {
      var locked = !P.canRead(S.user, b);
      return '<a href="#' + esc(b.slug) + '" class="' + (active && b.id === active.id ? 'on' : '') + (locked ? ' locked' : '') + '">' +
        esc(b.name) + (locked ? ' <small>(전용)</small>' : '') + '</a>';
    }).join('') + '</div>';
    var on = $('a.on', nav); if (on && on.scrollIntoView) on.scrollIntoView({ block: 'nearest', inline: 'center' });
  }

  function route() {
    var view = $('#board-view'); if (!view) return;
    var r = parseHash(), b = boardBy(r.slug);
    renderTabs(b);
    if (!b) { view.innerHTML = '<div class="notice-box"><b>게시판을 찾을 수 없습니다.</b><a class="s-more" href="community.html">커뮤니티로 →</a></div>'; return; }
    document.title = b.name + ' | 만석중앙교회';
    var h1 = $('.page-hero h1'), lead = $('.page-hero .wrap > p:last-child'), crumb = $('.page-hero .crumb');
    if (h1) h1.textContent = b.name;
    if (lead) lead.textContent = b.description;
    if (crumb) crumb.innerHTML = '<a href="index.html">홈</a> · <a href="community.html">커뮤니티</a> · ' + esc(b.name);
    if (!P.canRead(S.user, b)) { view.innerHTML = lockedBox(b); return; }
    if (r.action === 'write') return renderForm(view, b, null);
    if (r.action === 'edit' && r.id) return renderForm(view, b, r.id);
    if (r.id) return renderView(view, b, r.id);
    return renderList(view, b, r.page, r.q);
  }

  function pendingIn(b) {
    return !!S.user && !!b.group_id && (S.user.groups || []).some(function (g) { return g.group_id === b.group_id && g.status === 'requested'; });
  }
  function lockedBox(b) {
    var lv = levelText(b);
    var hint = !S.user ? '<a class="btn btn-green btn-sm" href="login.html">로그인</a>'
      : P.needsSignup(S.user) ? '<a class="btn btn-green btn-sm" href="login.html">회원가입 마치기</a>'
      : pendingIn(b) ? '<p>소속 승인 요청 중입니다. 교역자가 승인하면 이용할 수 있습니다.</p>'
      : '<p>기관 소속이 필요하면 <a class="linkbtn" href="login.html">내 정보</a>에서 소속을 추가해 주세요.</p>';
    return '<div class="notice-box"><b>' + esc(b.name) + ' — ' + esc(lv.read) + ' 게시판입니다.</b>' + hint + '</div>';
  }

  function subline(b, p) {
    var m = p.meta || {}, a = [];
    if (b.kind === 'sermon') a = [fmt(m.date), m.service, m.scripture, m.preacher];
    else if (b.kind === 'choir') a = [fmt(m.date), m.team, m.song];
    else if (b.kind === 'bulletin') a = [fmt(m.date)];
    return a.filter(Boolean).join(' · ');
  }

  function mediaIcons(m) {
    m = m || {}; var a = '';
    if (m.photos) a += ' <span class="mi" title="사진 ' + (+m.photos) + '장">사진</span>';
    if (m.videos || ytId(m.video_url)) a += ' <span class="mi" title="영상">영상</span>';
    return a;
  }
  function renderList(view, b, page, q) {
    view.innerHTML = loading();
    var u = S.user, lv = levelText(b);
    D.listPosts(b, { page: page, size: PAGE_SIZE, q: q }).then(function (res) {
      var writeBtn = P.canWrite(u, b) ? '<a class="btn btn-green btn-sm" href="#' + esc(b.slug) + '/write">글쓰기</a>'
        : !u ? '<a class="btn btn-line btn-sm" href="login.html">로그인 후 글쓰기</a>'
        : P.needsSignup(u) ? '<a class="btn btn-line btn-sm" href="login.html">회원가입 마치고 글쓰기</a>'
        : P.needsApproval(u) ? '<span class="lock">교역자 승인 후 글쓰기 가능</span>'
        : '<span class="lock">글쓰기: ' + esc(lv.write) + '</span>';
      var rows = res.rows.map(function (p) {
        var sub = subline(b, p);
        return '<li><a href="#' + esc(b.slug) + '/' + p.id + '"><span class="main">' +
          '<b>' + (p.is_pinned ? '<span class="badge">공지</span> ' : '') + esc(p.title) + mediaIcons(p.meta) +
          (p.comment_count ? '<em class="cc">[' + p.comment_count + ']</em>' : '') + '</b>' +
          (sub ? '<span class="sub">' + esc(sub) + '</span>' : '') + '</span>' +
          '<span class="side">' + esc(p.author_name) + ' · ' + fmt(p.created_at) + '<span class="vc">조회 ' + p.view_count + '</span></span></a></li>';
      }).join('');
      var pages = Math.max(1, Math.ceil(res.total / PAGE_SIZE));
      var start = Math.max(1, Math.min(page - 4, pages - 9)), end = Math.min(pages, start + 9), pager = '';
      if (pages > 1) {
        for (var i = start; i <= end; i++) {
          pager += '<a class="' + (i === page ? 'on' : '') + '" href="#' + esc(b.slug) + '?page=' + i + (q ? '&q=' + encodeURIComponent(q) : '') + '">' + i + '</a>';
        }
      }
      view.innerHTML =
        '<div class="board-head"><div><h2 class="serif">' + esc(b.name) + '</h2><p>' + esc(b.description) + '</p>' +
        '<div class="chips"><span class="chip">읽기 · ' + esc(lv.read) + '</span><span class="chip">쓰기 · ' + esc(lv.write) + '</span>' +
        '<span class="chip">전체 ' + res.total + '건</span></div></div>' + writeBtn + '</div>' +
        '<form class="board-search" id="search"><input name="q" value="' + esc(q) + '" placeholder="제목·내용 검색" aria-label="검색어"><button class="btn btn-line btn-sm" type="submit">검색</button></form>' +
        (rows ? '<ul class="board post-list">' + rows + '</ul>' : '<div class="board empty">' + (q ? '검색 결과가 없습니다.' : '아직 글이 없습니다.') + '</div>') +
        (pager ? '<nav class="pager">' + pager + '</nav>' : '');
      $('#search', view).addEventListener('submit', function (e) {
        e.preventDefault();
        var v = e.target.q.value.trim();
        location.hash = b.slug + (v ? '?q=' + encodeURIComponent(v) : '');
      });
    }).catch(function (e) { view.innerHTML = errBox(e); });
  }

  function metaBox(b, m) {
    m = m || {};
    var rows = [];
    if (b.kind === 'sermon') rows = [['날짜', fmt(m.date)], ['예배', m.service], ['본문', m.scripture], ['설교', m.preacher]];
    else if (b.kind === 'choir') rows = [['날짜', fmt(m.date)], ['찬양', m.song], ['섬김', m.team]];
    else if (b.kind === 'bulletin') rows = [['주일', fmt(m.date)]];
    rows = rows.filter(function (r) { return r[1]; });
    if (!rows.length) return '';
    return '<dl class="meta-box">' + rows.map(function (r) { return '<dt>' + r[0] + '</dt><dd>' + esc(r[1]) + '</dd>'; }).join('') + '</dl>';
  }

  function seenOnce(id) {
    var k = 'manseok-seen-' + id;
    try { if (sessionStorage.getItem(k)) return true; sessionStorage.setItem(k, '1'); } catch (e) { /* 무시 */ }
    return false;
  }

  function renderView(view, b, id) {
    view.innerHTML = loading();
    var u = S.user;
    D.getPost(id).then(function (p) {
      if (!p || p.board_id !== b.id) { view.innerHTML = '<div class="notice-box"><b>글을 찾을 수 없습니다.</b><a class="s-more" href="#' + esc(b.slug) + '">목록으로 →</a></div>'; return; }
      if (!seenOnce(id)) { D.incrementView(id); p.view_count += 1; }
      var yt = ytId(p.meta && p.meta.video_url);
      var video = yt ? '<div class="embed"><iframe src="https://www.youtube-nocookie.com/embed/' + yt + '" title="영상" allowfullscreen loading="lazy" allow="accelerometer; encrypted-media; picture-in-picture"></iframe></div>'
        : (httpUrl(p.meta && p.meta.video_url) ? '<p class="files"><a href="' + esc(httpUrl(p.meta.video_url)) + '" target="_blank" rel="noopener nofollow">영상 링크 열기 →</a></p>' : '');
      var all = p.files || [];
      var imgs = all.filter(function (f) { return /^image\//.test(f.mime) && f.url; });
      var vids = all.filter(function (f) { return /^video\//.test(f.mime) && f.url; });
      var docs = all.filter(function (f) { return imgs.indexOf(f) < 0 && vids.indexOf(f) < 0; });
      var gallery = imgs.length ? '<div class="post-photos' + (imgs.length === 1 ? ' one' : '') + '">' + imgs.map(function (f) {
        return '<a href="' + esc(f.url) + '" target="_blank" rel="noopener"><img src="' + esc(f.url) + '" alt="' + esc(f.name) + '" loading="lazy"></a>';
      }).join('') + '</div>' : '';
      var players = vids.map(function (f) {
        return '<div class="post-video"><video src="' + esc(f.url) + '" controls preload="metadata" playsinline></video></div>';
      }).join('');
      var files = docs.length ? '<div class="files"><b>첨부파일</b><br>' + docs.map(function (f) {
        return '<a href="' + esc(f.url) + '" target="_blank" rel="noopener">' + esc(f.name) + ' <small>(' + size(f.size) + ')</small></a>';
      }).join('') + '</div>' : '';
      var canEdit = P.canEditPost(u, b, p);
      view.innerHTML =
        '<article class="post-view">' +
        '<p class="crumb-in"><a href="#' + esc(b.slug) + '">' + esc(b.name) + '</a></p>' +
        '<h1 class="serif">' + (p.is_pinned ? '<span class="badge">공지</span> ' : '') + esc(p.title) + '</h1>' +
        '<div class="post-info"><span>' + esc(p.author_name) + '</span><span>' + fmt(p.created_at) + '</span><span>조회 ' + p.view_count + '</span></div>' +
        metaBox(b, p.meta) + video +
        '<div class="post-body">' + bodyHtml(p.body) + '</div>' + gallery + players + files +
        '</article>' +
        '<div class="post-actions"><a class="btn btn-line btn-sm" href="#' + esc(b.slug) + '">목록</a>' +
        (canEdit ? '<span><a class="btn btn-line btn-sm" href="#' + esc(b.slug) + '/' + p.id + '/edit">수정</a> <button class="btn btn-danger btn-sm" id="del" type="button">삭제</button></span>' : '') +
        '</div>' +
        (b.comment_enabled ? '<section class="comments" id="comments"></section>' : '');
      var del = $('#del', view);
      if (del) del.addEventListener('click', function () {
        if (!confirm('이 글을 삭제할까요?')) return;
        D.deletePost(p.id).then(function () { location.hash = b.slug; }).catch(function (e) { alert(e.message); });
      });
      if (b.comment_enabled) renderComments($('#comments', view), b, p);
    }).catch(function (e) { view.innerHTML = errBox(e); });
  }

  function renderComments(box, b, p) {
    var u = S.user;
    D.listComments(p.id).then(function (list) {
      var form = P.canComment(u, b)
        ? '<form class="comment-form" id="cform"><textarea name="body" maxlength="2000" required placeholder="댓글을 남겨 주세요" aria-label="댓글"></textarea><button class="btn btn-green btn-sm" type="submit">등록</button></form>'
        : '<p class="lock">' + (!u ? '<a class="linkbtn" href="login.html">로그인</a>하면 댓글을 남길 수 있습니다.' : P.needsApproval(u) ? '교역자 승인 후 댓글을 남길 수 있습니다.' : '<a class="linkbtn" href="login.html">회원가입</a>을 마치면 댓글을 남길 수 있습니다.') + '</p>';
      box.innerHTML = '<h3>댓글 ' + list.length + '</h3>' + list.map(function (c) {
        var mine = u && (c.author_id === u.id || P.canModerate(u, b));
        return '<div class="comment"><div class="who">' + esc(c.author_name) + '<time>' + fmt(c.created_at) + '</time>' +
          (mine ? ' <button class="linkbtn small" data-del="' + c.id + '" type="button">삭제</button>' : '') + '</div><p>' + rich(c.body) + '</p></div>';
      }).join('') + form;
      box.querySelectorAll('[data-del]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          if (!confirm('댓글을 삭제할까요?')) return;
          D.deleteComment(+btn.getAttribute('data-del')).then(function () { renderComments(box, b, p); }).catch(function (e) { alert(e.message); });
        });
      });
      var f = $('#cform', box);
      if (f) f.addEventListener('submit', function (e) {
        e.preventDefault();
        var body = f.body.value.trim(); if (!body) return;
        f.querySelector('button').disabled = true;
        D.addComment(p.id, body).then(function () { renderComments(box, b, p); }).catch(function (err) { alert(err.message); f.querySelector('button').disabled = false; });
      });
    }).catch(function (e) { box.innerHTML = errBox(e); });
  }

  function field(label, name, value, attrs, full) {
    return '<label' + (full ? ' class="full"' : '') + '>' + label + '<input name="' + name + '" value="' + esc(value || '') + '" ' + (attrs || '') + '></label>';
  }

  function renderForm(view, b, id) {
    var u = S.user;
    if (!id && !P.canWrite(u, b)) { view.innerHTML = '<div class="notice-box"><b>' + (P.needsApproval(u) ? '교역자 승인 후 글을 쓸 수 있습니다.' : '이 게시판에 글을 쓸 권한이 없습니다.') + '</b><p>' + (P.needsApproval(u) ? '가입은 완료되었습니다. 교역자가 확인하면 정회원으로 승인되어 글쓰기와 댓글을 이용할 수 있습니다.' : '글쓰기: ' + esc(levelText(b).write)) + '</p></div>'; return; }
    view.innerHTML = loading();
    (id ? D.getPost(id) : Promise.resolve(null)).then(function (p) {
      if (id && (!p || !P.canEditPost(u, b, p))) { view.innerHTML = '<div class="notice-box"><b>수정 권한이 없습니다.</b></div>'; return; }
      var m = (p && p.meta) || {};
      var today = new Date(); var td = today.getFullYear() + '-' + pad(today.getMonth() + 1) + '-' + pad(today.getDate());
      var extra = '';
      if (b.kind === 'sermon') {
        extra = field('설교 날짜', 'date', m.date || td, 'type="date" required') +
          '<label>예배<select name="service">' + D.SERVICES.map(function (s) { return '<option' + (m.service === s ? ' selected' : '') + '>' + s + '</option>'; }).join('') + '</select></label>' +
          field('설교자', 'preacher', m.preacher || '배현준 목사', 'maxlength="30"') +
          field('본문 말씀', 'scripture', m.scripture, 'maxlength="60" placeholder="예) 마태복음 11:28-30"') +
          field('설교 영상 (유튜브 주소)', 'video_url', m.video_url, 'type="url" placeholder="https://youtu.be/..."', true);
      } else if (b.kind === 'choir') {
        extra = field('찬양 날짜', 'date', m.date || td, 'type="date" required') +
          field('섬긴 팀', 'team', m.team || '성가대', 'maxlength="30"') +
          field('찬양곡', 'song', m.song, 'maxlength="60"', true) +
          field('찬양 영상 (유튜브 주소)', 'video_url', m.video_url, 'type="url" placeholder="https://youtu.be/..."', true);
      } else if (b.kind === 'bulletin') {
        extra = field('주일 날짜', 'date', m.date || td, 'type="date" required');
      } else {
        extra = field('유튜브 영상 주소 <small class="muted">(선택 · 긴 영상은 유튜브에 올리고 주소를 넣어 주세요)</small>', 'video_url', m.video_url, 'type="url" placeholder="https://youtu.be/..."', true);
      }
      var pin = P.canModerate(u, b) ? '<label class="check full"><input type="checkbox" name="is_pinned"' + (p && p.is_pinned ? ' checked' : '') + '> 목록 맨 위에 공지로 고정</label>' : '';
      var fileField = D.canUpload
        ? '<label class="full">사진 · 짧은 영상 · 파일 <small class="muted">(파일당 50MB · 사진은 자동으로 줄여 올림 · 영상은 MP4/MOV 1분 내외 권장)</small>' +
          '<input type="file" name="files" multiple accept="image/*,video/mp4,video/quicktime,video/webm,.pdf,.hwp,.hwpx,.docx,.pptx,.mp3,.m4a"></label>' +
          '<div class="full upload-note" id="up-note" hidden></div>' +
          (p && p.files && p.files.length ? '<div class="full files">' + p.files.map(function (f, i) {
            return '<span>' + esc(f.name) + ' <small class="muted">(' + size(f.size) + ')</small> <button class="linkbtn small" type="button" data-rmfile="' + i + '">삭제</button></span>';
          }).join(' · ') + '</div>' : '')
        : '<p class="full lock">파일 첨부는 DB 연결 후 사용할 수 있습니다. (데모 모드)</p>';
      view.innerHTML =
        '<div class="board-head"><div><h2 class="serif">' + esc(b.name) + ' · ' + (id ? '글 수정' : '글쓰기') + '</h2></div></div>' +
        '<div id="form-msg"></div>' +
        '<form class="form wide card" id="pform"><div class="form-grid">' +
        field('제목', 'title', p && p.title, 'required maxlength="200"', true) + extra +
        rteHtml(p ? bodyHtml(p.body) : '') +
        pin + fileField +
        '</div><div class="post-actions"><a class="btn btn-line btn-sm" href="#' + esc(b.slug) + (id ? '/' + id : '') + '">취소</a>' +
        '<button class="btn btn-green btn-sm" type="submit">' + (id ? '수정 완료' : '등록') + '</button></div></form>';

      view.querySelectorAll('[data-rmfile]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var f = p.files[+btn.getAttribute('data-rmfile')];
          if (!confirm(f.name + ' 파일을 삭제할까요?')) return;
          D.deleteFile(f).then(function () { renderForm(view, b, id); }).catch(function (e) { alert(e.message); });
        });
      });

      var form = $('#pform', view);
      var editor = bindRte(view);
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        var fd = new FormData(form), meta = {};
        ['date', 'service', 'preacher', 'scripture', 'video_url', 'team', 'song'].forEach(function (k) {
          var v = fd.get(k); if (v != null && String(v).trim()) meta[k] = String(v).trim();
        });
        var files = form.files && form.files.files ? Array.prototype.slice.call(form.files.files) : [];
        var kept = (p && p.files) || [];
        var nImg = kept.concat(files.map(function (f) { return { mime: f.type }; })).filter(function (f) { return /^image\//.test(f.mime); }).length;
        var nVid = kept.concat(files.map(function (f) { return { mime: f.type }; })).filter(function (f) { return /^video\//.test(f.mime); }).length;
        if (nImg) meta.photos = nImg;
        if (nVid) meta.videos = nVid;
        var big = files.filter(function (f) { return f.size > D.MAX_UPLOAD && !/^image\//.test(f.type); });
        if (big.length) { $('#form-msg', view).innerHTML = msg('err', big[0].name + ' 파일이 50MB를 넘습니다. 긴 영상은 유튜브에 올리고 주소를 넣어 주세요.'); return; }
        var data = { title: String(fd.get('title') || '').trim(), body: editor ? editor.value() : '', meta: meta, is_pinned: !!fd.get('is_pinned') };
        if (!data.title) { $('#form-msg', view).innerHTML = msg('err', '제목을 입력해 주세요.'); return; }
        if (data.body.length > 20000) { $('#form-msg', view).innerHTML = msg('err', '내용이 너무 깁니다. 글을 나누어 올리거나 서식을 줄여 주세요.'); return; }
        if (meta.video_url && !/^https?:\/\//.test(meta.video_url)) { $('#form-msg', view).innerHTML = msg('err', '영상 주소는 http로 시작해야 합니다.'); return; }
        var btn = form.querySelector('button[type=submit]'); btn.disabled = true;
        var note = $('#up-note', view);
        (id ? D.updatePost(id, data).then(function () { return id; }) : D.createPost(b, data)).then(function (pid) {
          return files.reduce(function (pr, f, i) {
            return pr.then(function () {
              if (note) { note.hidden = false; note.textContent = '올리는 중… (' + (i + 1) + '/' + files.length + ') ' + f.name; }
              return D.uploadFile(b, pid, f);
            });
          }, Promise.resolve()).then(function () { return pid; });
        }).then(function (pid) { location.hash = b.slug + '/' + pid; })
          .catch(function (err) { btn.disabled = false; $('#form-msg', view).innerHTML = errBox(err); });
      });
    }).catch(function (e) { view.innerHTML = errBox(e); });
  }

  /* ====================================================================
   * 로그인 · 회원가입 (login.html)
   * ==================================================================== */
  var SOCIAL = [
    { id: 'kakao',        name: '카카오로 시작하기', cls: 'kakao' },
    { id: 'custom:naver', name: '네이버로 시작하기', cls: 'naver' },
    { id: 'google',       name: 'Google로 시작하기', cls: 'google' }
  ];
  var ICON = {
    kakao: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 3C6.5 3 2 6.6 2 11c0 2.8 1.9 5.3 4.7 6.7l-1 3.7c-.1.3.3.6.6.4l4.4-2.9c.4 0 .9.1 1.3.1 5.5 0 10-3.6 10-8S17.5 3 12 3z"/></svg>',
    naver: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M15.6 12.6 8.1 2H2v20h6.4V11.4L15.9 22H22V2h-6.4z"/></svg>',
    google: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5a5.6 5.6 0 0 1-2.4 3.6v3h3.9c2.3-2.1 3.5-5.2 3.5-8.8z"/><path fill="#34A853" d="M12 24c3.2 0 6-1.1 7.9-2.9l-3.9-3c-1.1.7-2.4 1.2-4 1.2-3.1 0-5.7-2.1-6.6-4.9h-4v3.1A12 12 0 0 0 12 24z"/><path fill="#FBBC05" d="M5.4 14.4a7.2 7.2 0 0 1 0-4.7V6.6h-4a12 12 0 0 0 0 10.8l4-3z"/><path fill="#EA4335" d="M12 4.8c1.7 0 3.3.6 4.5 1.8l3.4-3.4A12 12 0 0 0 1.4 6.6l4 3.1C6.3 6.9 8.9 4.8 12 4.8z"/></svg>'
  };

  function socialButtons() {
    return '<div class="social">' + SOCIAL.map(function (s) {
      return '<button type="button" class="sbtn ' + s.cls + '" data-provider="' + s.id + '">' + ICON[s.cls] + '<span>' + s.name + '</span></button>';
    }).join('') + '</div>';
  }

  // 회원가입(처음) / 내 정보 수정 화면: 소속(기관 여러 개) · 직함 · 성명
  function signupForm(u, first) {
    var mine = {};
    (u.groups || []).forEach(function (g) { mine[g.group_id] = g; });
    var titles = D.TITLES.slice();
    if (u.title && titles.indexOf(u.title) < 0) titles.push(u.title);
    var other = u.title && D.TITLES.indexOf(u.title) < 0;
    return '<form class="form" id="f-sign">' +
      '<fieldset class="groups-pick"><legend>소속 <small class="muted">(해당하는 기관을 모두 고르세요 · 없으면 비워 두어도 됩니다)</small></legend>' +
      S.groups.map(function (g) {
        var m = mine[g.id];
        var note = m && m.role === 'leader' ? ' <em>리더</em>' : m && m.status === 'requested' ? ' <em class="req">승인 대기</em>' : g.self_join === false ? ' <em class="appr">승인 필요</em>' : '';
        return '<label class="gchk"><input type="checkbox" name="g" value="' + g.id + '"' + (m ? ' checked' : '') + (m && m.role === 'leader' ? ' disabled' : '') + '> <span>' + esc(g.name) + note + '</span></label>';
      }).join('') + '</fieldset>' +
      '<label>직함<select name="title" required><option value="">선택해 주세요</option>' +
      D.TITLES.map(function (t) { return '<option' + (u.title === t ? ' selected' : '') + '>' + t + '</option>'; }).join('') +
      '<option value="__other"' + (other ? ' selected' : '') + '>직접 입력</option></select></label>' +
      '<label id="title-other"' + (other ? '' : ' hidden') + '>직함 직접 입력<input name="title_other" maxlength="20" value="' + esc(other ? u.title : '') + '"></label>' +
      '<label>성명 <small class="muted">(실명 · 글을 쓰면 "성명 직함"으로 표시됩니다)</small><input name="name" required minlength="2" maxlength="30" autocomplete="name" value="' + esc(u.name) + '"></label>' +
      (first ? '<label class="check"><input type="checkbox" name="agree" required> <span><a href="privacy.html" target="_blank" class="linkbtn">개인정보 수집·이용</a>(성명·직함·소속·로그인 계정 정보)에 동의합니다. (필수)</span></label>' +
               '<label class="check"><input type="checkbox" name="age14" required> <span>만 14세 이상입니다. (필수)</span></label>' : '') +
      (first ? '<p class="join-note"><b>안내</b> 가입하면 게시판 <b>열람</b>은 바로 할 수 있습니다. <b>글쓰기와 댓글</b>은 교역자가 확인해 정회원으로 승인한 뒤에 이용할 수 있습니다.</p>' : '') +
      '<p class="muted small">제직회 · 학생회 · 교사처럼 전용 게시판이 있는 기관은 교역자가 확인한 뒤 열립니다.</p>' +
      '<button class="btn btn-green" type="submit">' + (first ? '회원가입 완료' : '내 정보 저장') + '</button></form>';
  }

  function bindSignup(root, u, first) {
    var f = $('#f-sign', root), box = $('#auth-msg', root);
    f.title.addEventListener('change', function () { $('#title-other', root).hidden = f.title.value !== '__other'; });
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      var title = f.title.value === '__other' ? f.title_other.value.trim() : f.title.value;
      var groups = Array.prototype.slice.call(f.querySelectorAll('input[name=g]:checked')).map(function (x) { return +x.value; });
      // 리더로 지정된 기관(체크 해제 불가)도 함께 보냄
      if (!title) { box.innerHTML = msg('err', '직함을 선택하거나 입력해 주세요.'); return; }
      var btn = f.querySelector('button[type=submit]'); btn.disabled = true;
      D.completeSignup(f.name.value.trim(), title, groups).then(function () {
        if (first) {
          var back = null; try { back = sessionStorage.getItem('manseok-back'); sessionStorage.removeItem('manseok-back'); } catch (x) { /* 무시 */ }
          alert('회원가입이 완료되었습니다.\n\n게시판 열람은 바로 할 수 있고, 글쓰기와 댓글은 교역자 승인 후 이용할 수 있습니다.');
          location.href = back || 'community.html';
          return;
        }
        return boot().then(function () { $('#auth-msg').innerHTML = msg('ok', '저장했습니다.'); });
      }).catch(function (err) { btn.disabled = false; box.innerHTML = errBox(err); });
    });
  }

  function renderLogin() {
    var root = $('#login'); if (!root) return;
    var u = S.user;
    // OAuth 오류로 돌아온 경우 (예: 사용자가 동의 취소)
    var qs = new URLSearchParams(location.search + '&' + location.hash.replace(/^#/, ''));
    var oauthErr = qs.get('error_description') || qs.get('error');

    if (D.mode === 'demo' && !u) {
      root.innerHTML = '<div class="auth-card"><h2 class="serif">로그인</h2>' +
        '<p class="muted" style="margin:6px 0 18px">구글 · 네이버 · 카카오 계정으로 간편하게 로그인합니다.</p>' + socialButtons() +
        '<div id="auth-msg"></div>' + demoPicker() + '</div>';
      bindDemo(root);
      root.querySelectorAll('[data-provider]').forEach(function (btn) {
        btn.addEventListener('click', function () { D.signInWith(btn.getAttribute('data-provider')).catch(function (e) { $('#auth-msg', root).innerHTML = errBox(e); }); });
      });
      return;
    }

    if (!u) {
      root.innerHTML = '<div class="auth-card"><h2 class="serif">로그인 · 회원가입</h2>' +
        '<p class="muted" style="margin:6px 0 20px">평소 쓰시는 계정으로 로그인하세요. 처음이면 로그인 후 소속 · 직함 · 성명만 입력하면 가입이 끝납니다.</p>' +
        '<div id="auth-msg">' + (oauthErr ? msg('err', '로그인이 완료되지 않았습니다. 다시 시도해 주세요.') : '') + '</div>' +
        socialButtons() +
        '<p class="muted small" style="margin-top:18px">로그인하면 <a href="privacy.html" class="linkbtn" target="_blank">개인정보처리방침</a>에 따라 계정 식별값과 이름(이메일은 제공 시)을 받습니다.</p></div>';
      root.querySelectorAll('[data-provider]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          try { if (document.referrer && new URL(document.referrer).origin === location.origin && !/login\.html/.test(document.referrer)) sessionStorage.setItem('manseok-back', document.referrer); } catch (x) { /* 무시 */ }
          root.querySelectorAll('[data-provider]').forEach(function (b) { b.disabled = true; });
          D.signInWith(btn.getAttribute('data-provider')).catch(function (e) {
            root.querySelectorAll('[data-provider]').forEach(function (b) { b.disabled = false; });
            $('#auth-msg', root).innerHTML = errBox(e);
          });
        });
      });
      return;
    }

    if (u.role === 'blocked') {
      root.innerHTML = '<div class="auth-card"><h2 class="serif">이용이 제한된 계정입니다</h2><p class="muted" style="margin:8px 0 18px">교회 사무실로 문의해 주세요.</p>' +
        '<button class="btn btn-line" id="lo2" type="button">로그아웃</button></div>';
      $('#lo2', root).addEventListener('click', function () { D.signOut().then(boot); });
      return;
    }

    var first = P.needsSignup(u);
    var via = D.PROVIDERS[u.provider] ? D.PROVIDERS[u.provider] + ' 계정으로 로그인됨' : '로그인됨';
    root.innerHTML = '<div class="auth-card wide"><h2 class="serif">' + (first ? '회원가입' : '내 정보') + '</h2>' +
      '<p class="muted" style="margin:6px 0 18px">' + esc(via) + (u.email ? ' · ' + esc(u.email) : '') +
      (first ? '<br>아래 정보를 입력하면 가입이 완료됩니다. 글쓰기는 교역자 승인 후 가능합니다.' : '') + '</p>' +
      (P.needsApproval(u) ? '<div class="join-note"><b>승인 대기 중</b> 가입이 완료되어 게시판을 열람할 수 있습니다. 교역자가 확인하면 정회원으로 승인되어 글쓰기와 댓글을 이용할 수 있습니다.</div>' : '') +
      '<div id="auth-msg"></div>' + signupForm(u, first) +
      (D.mode === 'demo' ? demoPicker() : '') +
      (first ? '' : '<p style="margin-top:18px"><a class="btn btn-line btn-sm" href="community.html">커뮤니티로 가기</a></p>') + '</div>';
    bindSignup(root, u, first);
    if (D.mode === 'demo') bindDemo(root);
  }

  function demoPicker() {
    return '<details class="demo-box"' + (S.user ? '' : ' open') + '><summary>데모 모드 · DB 연결 전 화면 확인용 사용자 선택</summary>' +
      '<div class="demo-users">' + Object.keys(D.demoUsers).map(function (k) {
        return '<button type="button" data-k="' + k + '" class="' + (D.demoKey() === k ? 'on' : '') + '">' + esc(D.demoUsers[k].label) + '</button>';
      }).join('') + '</div><button class="linkbtn" id="reset" type="button" style="margin-top:14px">데모 데이터 초기화</button></details>';
  }
  function bindDemo(root) {
    root.querySelectorAll('[data-k]').forEach(function (btn) {
      btn.addEventListener('click', function () { D.setDemoUser(btn.getAttribute('data-k')).then(boot); });
    });
    var r = $('#reset', root);
    if (r) r.addEventListener('click', function () {
      if (confirm('데모로 작성한 글과 댓글을 모두 지우고 처음 상태로 돌릴까요?')) D.resetDemo().then(boot);
    });
  }

  /* ====================================================================
   * 회원·기관 관리 (admin.html) — 교역자·관리자
   * ==================================================================== */
  function renderAdmin() {
    var root = $('#admin'); if (!root) return;
    var u = S.user;
    if (!canManage(u)) {
      root.innerHTML = '<div class="notice-box"><b>교역자·관리자만 이용할 수 있습니다.</b>' + (u ? '' : '<a class="btn btn-green btn-sm" href="login.html">로그인</a>') + '</div>';
      return;
    }
    root.innerHTML = '<section class="block" style="padding-top:40px"><h2 class="serif">회원 관리</h2><div id="a-msg"></div><div id="a-users">' + loading() + '</div></section>' +
      '<section class="block"><h2 class="serif">기관 회원 관리</h2><p class="muted" style="margin-bottom:12px">회원이 가입할 때 고른 소속이 자동 등록됩니다. 제직회 · 학생회 · 교사는 여기서 승인해야 전용 게시판이 열립니다.</p><div id="a-groups"></div></section>' +
      '<section class="block"><h2 class="serif">게시판 권한 현황</h2>' +
      '<p class="muted" style="margin-bottom:14px">게시판 추가나 권한 변경은 Supabase 대시보드의 Table Editor → boards 표에서 합니다. (docs/게시판_DB설계.md 참고)</p>' +
      '<div class="table-wrap"><table class="sched"><tr><th>게시판</th><th>주소</th><th>읽기</th><th>쓰기</th><th>댓글</th></tr>' +
      S.boards.map(function (b) {
        var lv = levelText(b);
        return '<tr><td>' + esc(b.name) + '</td><td>board.html#' + esc(b.slug) + '</td><td>' + esc(lv.read) + '</td><td>' + esc(lv.write) + '</td><td>' + (b.comment_enabled ? '허용' : '-') + '</td></tr>';
      }).join('') + '</table></div></section>';
    loadUsers(); loadGroups();
  }

  var PROFILES = [];
  function loadUsers() {
    var el = $('#a-users'), isAdmin = P.isAdmin(S.user);
    D.listProfiles().then(function (list) {
      PROFILES = list;
      var pending = list.filter(function (p) { return p.role === 'pending'; }).length;
      var waiting = list.filter(function (p) { return p.role === 'associate'; });
      var waitBox = '<div class="appr-box' + (waiting.length ? '' : ' none') + '"><h3>가입 승인 대기 ' + waiting.length + '명</h3>' +
        (waiting.length ? '<p class="muted small">교회 성도인지 확인한 뒤 승인해 주세요. 승인하면 정회원이 되어 글쓰기와 댓글을 이용할 수 있습니다.</p><ul class="appr-list">' + waiting.map(function (p) {
          return '<li><span><b>' + esc(p.name || '(미입력)') + '</b> ' + esc(p.title) + ' <small class="muted">' + esc(D.PROVIDERS[p.provider] || p.provider || '') + (p.email ? ' · ' + esc(p.email) : '') + ' · ' + fmt(p.created_at) + ' 가입</small></span>' +
            '<button class="btn btn-green btn-sm" type="button" data-approve="' + esc(p.id) + '">정회원 승인</button></li>';
        }).join('') + '</ul>' : '<p class="muted small">승인을 기다리는 가입자가 없습니다.</p>') + '</div>';
      el.innerHTML = waitBox + '<p class="muted" style="margin-bottom:12px">전체 ' + list.length + '명 · 승인 대기 ' + waiting.length + '명 · 가입 정보 미입력 ' + pending + '명' + (isAdmin ? '' : ' · 등급 변경은 관리자만 할 수 있습니다') + '</p>' +
        '<div class="table-wrap"><table class="sched"><tr><th>성명</th><th>직함</th><th>로그인</th><th>등급</th><th>가입일</th></tr>' +
        list.map(function (p) {
          var sel = isAdmin ? '<select data-role="' + esc(p.id) + '">' + Object.keys(D.ROLES).map(function (r) {
            return '<option value="' + r + '"' + (p.role === r ? ' selected' : '') + '>' + D.ROLES[r] + '</option>';
          }).join('') + '</select>'
            : esc(D.ROLES[p.role] || p.role) + (p.role === 'member' ? ' <button class="linkbtn" type="button" data-unapprove="' + esc(p.id) + '">승인 취소</button>' : '');
          return '<tr><td>' + esc(p.name || '(미입력)') + '</td><td>' + esc(p.title) + '</td><td>' + esc(D.PROVIDERS[p.provider] || p.provider || '') +
            (p.email ? '<br><small class="muted">' + esc(p.email) + '</small>' : '') + '</td><td>' + sel + '</td><td>' + fmt(p.created_at) + '</td></tr>';
        }).join('') + '</table></div>';
      el.querySelectorAll('[data-approve]').forEach(function (x) {
        x.addEventListener('click', function () { x.disabled = true; approveSignup(x.getAttribute('data-approve'), true); });
      });
      el.querySelectorAll('[data-unapprove]').forEach(function (x) {
        x.addEventListener('click', function () { if (confirm('이 회원의 정회원 승인을 취소할까요? 글쓰기와 댓글을 이용할 수 없게 됩니다.')) approveSignup(x.getAttribute('data-unapprove'), false); });
      });
      el.querySelectorAll('[data-role]').forEach(function (s) {
        s.addEventListener('change', function () { setRole(s.getAttribute('data-role'), s.value); });
      });
    }).catch(function (e) { el.innerHTML = errBox(e); });
  }
  function approveSignup(uid, ok) {
    D.approveSignup(uid, ok).then(function () { $('#a-msg').innerHTML = msg('ok', ok ? '정회원으로 승인했습니다.' : '승인을 취소했습니다.'); loadUsers(); })
      .catch(function (e) { $('#a-msg').innerHTML = errBox(e); loadUsers(); });
  }
  function setRole(uid, role) {
    D.setRole(uid, role).then(function () { $('#a-msg').innerHTML = msg('ok', '등급을 변경했습니다.'); loadUsers(); if (S.user && uid === S.user.id) boot(); })
      .catch(function (e) { $('#a-msg').innerHTML = errBox(e); });
  }

  function loadGroups(gid) {
    var el = $('#a-groups');
    gid = gid || (S.groups[0] && S.groups[0].id);
    el.innerHTML = '<label class="inline">기관 선택 <select id="g-pick">' + S.groups.map(function (g) {
      return '<option value="' + g.id + '"' + (g.id === gid ? ' selected' : '') + '>' + esc(g.name) + '</option>';
    }).join('') + '</select></label><div id="g-msg"></div><div id="g-list">' + loading() + '</div>';
    $('#g-pick', el).addEventListener('change', function (e) { loadGroups(+e.target.value); });
    D.listMembers(gid).then(function (members) {
      var ids = members.map(function (m) { return m.user_id; });
      var candidates = PROFILES.filter(function (p) { return ['member', 'staff', 'admin'].indexOf(p.role) >= 0 && ids.indexOf(p.id) < 0; });
      $('#g-list', el).innerHTML =
        '<div class="table-wrap"><table class="sched"><tr><th>성명</th><th>직함</th><th>역할</th><th></th></tr>' +
        (members.length ? members.slice().sort(function (a, c) { return (a.status === 'requested' ? 0 : 1) - (c.status === 'requested' ? 0 : 1); }).map(function (m) {
          if (m.status === 'requested') {
            return '<tr class="req-row"><td>' + esc(m.name) + '</td><td>' + esc(m.title) + '</td><td><span class="todo">소속 승인 요청</span></td>' +
              '<td><button class="btn btn-green btn-sm" data-ok="' + esc(m.user_id) + '" type="button">승인</button> <button class="linkbtn small" data-rm="' + esc(m.user_id) + '" type="button">거절</button></td></tr>';
          }
          return '<tr><td>' + esc(m.name) + '</td><td>' + esc(m.title) + '</td><td><select data-mrole="' + esc(m.user_id) + '">' +
            '<option value="member"' + (m.role === 'member' ? ' selected' : '') + '>회원</option><option value="leader"' + (m.role === 'leader' ? ' selected' : '') + '>리더(게시판 관리)</option></select></td>' +
            '<td><button class="linkbtn small" data-rm="' + esc(m.user_id) + '" type="button">제외</button></td></tr>';
        }).join('') : '<tr><td colspan="4" class="muted">소속 회원이 없습니다.</td></tr>') + '</table></div>' +
        '<form class="add-member" id="g-add"><select name="uid" required aria-label="추가할 회원"><option value="">추가할 회원 선택</option>' +
        candidates.map(function (p) { return '<option value="' + esc(p.id) + '">' + esc(((p.name || '') + ' ' + (p.title || '')).trim()) + '</option>'; }).join('') +
        '</select><select name="role" aria-label="역할"><option value="member">회원</option><option value="leader">리더</option></select>' +
        '<button class="btn btn-green btn-sm" type="submit">추가</button></form>';
      var done = function () { loadGroups(gid); };
      var fail = function (e) { $('#g-msg', el).innerHTML = errBox(e); };
      el.querySelectorAll('[data-mrole]').forEach(function (s) {
        s.addEventListener('change', function () { D.setMemberRole(gid, s.getAttribute('data-mrole'), s.value).then(done).catch(fail); });
      });
      el.querySelectorAll('[data-ok]').forEach(function (b) {
        b.addEventListener('click', function () { D.approveMember(gid, b.getAttribute('data-ok')).then(done).catch(fail); });
      });
      el.querySelectorAll('[data-rm]').forEach(function (b) {
        b.addEventListener('click', function () { if (confirm('이 회원을 기관 소속에서 뺄까요?')) D.removeMember(gid, b.getAttribute('data-rm')).then(done).catch(fail); });
      });
      $('#g-add', el).addEventListener('submit', function (e) {
        e.preventDefault(); var f = e.target; if (!f.uid.value) return;
        D.addMember(gid, f.uid.value, f.role.value).then(done).catch(fail);
      });
    }).catch(function (e) { $('#g-list', el).innerHTML = errBox(e); });
  }

  /* ---------------- 시작 ---------------- */
  function boot() {
    return D.ready().then(function () {
      return Promise.all([D.getSession(), D.listBoards(), D.listGroups()]);
    }).then(function (r) {
      S.user = r[0]; S.boards = r[1]; S.groups = r[2];
      renderAuthBar();
      var page = document.body.getAttribute('data-page');
      if (page === 'community') renderCommunity();
      else if (page === 'board') route();
      else if (page === 'login') renderLogin();
      else if (page === 'admin') renderAdmin();
    }).catch(function (e) {
      var main = document.querySelector('main .wrap') || document.body;
      main.insertAdjacentHTML('afterbegin', errBox(e));
    });
  }
  window.addEventListener('hashchange', function () { if (document.body.getAttribute('data-page') === 'board') route(); });
  document.addEventListener('DOMContentLoaded', boot);
  window.MSBoard = { reload: boot };
})();
