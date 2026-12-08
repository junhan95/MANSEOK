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

  /* ---------------- 로그인 표시줄 ---------------- */
  function renderAuthBar() {
    var el = $('#authbar'); if (!el) return;
    var u = S.user, left, right;
    var admin = canManage(u) ? '<a class="linkbtn" href="admin.html">회원·기관 관리</a>' : '';
    if (D.mode === 'demo') {
      var opts = Object.keys(D.demoUsers).map(function (k) {
        return '<option value="' + k + '"' + (D.demoKey() === k ? ' selected' : '') + '>' + esc(D.demoUsers[k].label) + '</option>';
      }).join('');
      left = '<span class="demo-flag">데모 모드</span> <span class="muted">DB 미연결 · 이 브라우저에만 저장됩니다</span>';
      right = '<label class="demo-pick">사용자 전환 <select id="demo-user">' + opts + '</select></label> ' + admin;
    } else if (u) {
      left = '<b>' + esc(u.name || u.email) + '</b>님 · ' + esc(D.ROLES[u.role] || u.role);
      if (u.role === 'pending') left += ' <span class="todo">관리자 승인 후 글쓰기 가능</span>';
      right = admin + ' <button class="linkbtn" id="logout" type="button">로그아웃</button>';
    } else {
      left = '<span class="muted">로그인하면 글쓰기와 댓글을 이용할 수 있습니다</span>';
      right = '<a class="linkbtn" href="login.html">로그인 · 회원가입</a>';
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
    root.innerHTML = D.CATEGORIES.map(function (cat) {
      var list = S.boards.filter(function (b) { return b.category === cat.key; });
      if (!list.length) return '';
      return '<div class="cat"><h2 class="serif cat-title">' + esc(cat.name) + '</h2><div class="board-cards">' +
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

  function lockedBox(b) {
    var lv = levelText(b);
    var hint = !S.user ? '<a class="btn btn-green btn-sm" href="login.html">로그인</a>'
      : S.user.role === 'pending' ? '<p>관리자가 가입을 승인하면 이용할 수 있습니다.</p>'
      : '<p>기관 소속이 필요하면 교회 사무실에 요청해 주세요.</p>';
    return '<div class="notice-box"><b>' + esc(b.name) + ' — ' + esc(lv.read) + ' 게시판입니다.</b>' + hint + '</div>';
  }

  function subline(b, p) {
    var m = p.meta || {}, a = [];
    if (b.kind === 'sermon') a = [fmt(m.date), m.service, m.scripture, m.preacher];
    else if (b.kind === 'choir') a = [fmt(m.date), m.team, m.song];
    else if (b.kind === 'bulletin') a = [fmt(m.date)];
    return a.filter(Boolean).join(' · ');
  }

  function renderList(view, b, page, q) {
    view.innerHTML = loading();
    var u = S.user, lv = levelText(b);
    D.listPosts(b, { page: page, size: PAGE_SIZE, q: q }).then(function (res) {
      var writeBtn = P.canWrite(u, b) ? '<a class="btn btn-green btn-sm" href="#' + esc(b.slug) + '/write">글쓰기</a>'
        : !u ? '<a class="btn btn-line btn-sm" href="login.html">로그인 후 글쓰기</a>'
        : '<span class="lock">글쓰기: ' + esc(lv.write) + '</span>';
      var rows = res.rows.map(function (p) {
        var sub = subline(b, p);
        return '<li><a href="#' + esc(b.slug) + '/' + p.id + '"><span class="main">' +
          '<b>' + (p.is_pinned ? '<span class="badge">공지</span> ' : '') + esc(p.title) +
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
        : (p.meta && p.meta.video_url ? '<p class="files"><a href="' + esc(p.meta.video_url) + '" target="_blank" rel="noopener nofollow">영상 링크 열기 →</a></p>' : '');
      var files = (p.files || []).length ? '<div class="files"><b>첨부파일</b><br>' + p.files.map(function (f) {
        return '<a href="' + esc(f.url) + '" target="_blank" rel="noopener">' + esc(f.name) + ' <small>(' + Math.ceil(f.size / 1024) + 'KB)</small></a>';
      }).join('') + '</div>' : '';
      var canEdit = P.canEditPost(u, b, p);
      view.innerHTML =
        '<article class="post-view">' +
        '<p class="crumb-in"><a href="#' + esc(b.slug) + '">' + esc(b.name) + '</a></p>' +
        '<h1 class="serif">' + (p.is_pinned ? '<span class="badge">공지</span> ' : '') + esc(p.title) + '</h1>' +
        '<div class="post-info"><span>' + esc(p.author_name) + '</span><span>' + fmt(p.created_at) + '</span><span>조회 ' + p.view_count + '</span></div>' +
        metaBox(b, p.meta) + video +
        '<div class="post-body">' + rich(p.body) + '</div>' + files +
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
        : '<p class="lock">' + (!u ? '<a class="linkbtn" href="login.html">로그인</a>하면 댓글을 남길 수 있습니다.' : '승인된 성도만 댓글을 남길 수 있습니다.') + '</p>';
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
    if (!id && !P.canWrite(u, b)) { view.innerHTML = '<div class="notice-box"><b>이 게시판에 글을 쓸 권한이 없습니다.</b><p>글쓰기: ' + esc(levelText(b).write) + '</p></div>'; return; }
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
      }
      var pin = P.canModerate(u, b) ? '<label class="check full"><input type="checkbox" name="is_pinned"' + (p && p.is_pinned ? ' checked' : '') + '> 목록 맨 위에 공지로 고정</label>' : '';
      var fileField = D.canUpload
        ? '<label class="full">첨부파일 <small class="muted">(파일당 20MB · PDF, 이미지, 한글, 워드, MP3)</small><input type="file" name="files" multiple accept=".pdf,.jpg,.jpeg,.png,.webp,.gif,.hwp,.hwpx,.docx,.pptx,.mp3,.m4a"></label>' +
          (p && p.files && p.files.length ? '<div class="full files">' + p.files.map(function (f, i) {
            return '<span>' + esc(f.name) + ' <button class="linkbtn small" type="button" data-rmfile="' + i + '">삭제</button></span>';
          }).join(' · ') + '</div>' : '')
        : '<p class="full lock">파일 첨부는 DB 연결 후 사용할 수 있습니다. (데모 모드)</p>';
      view.innerHTML =
        '<div class="board-head"><div><h2 class="serif">' + esc(b.name) + ' · ' + (id ? '글 수정' : '글쓰기') + '</h2></div></div>' +
        '<div id="form-msg"></div>' +
        '<form class="form wide card" id="pform"><div class="form-grid">' +
        field('제목', 'title', p && p.title, 'required maxlength="200"', true) + extra +
        '<label class="full">내용<textarea name="body" maxlength="20000" rows="12">' + esc(p ? p.body : '') + '</textarea></label>' +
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
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        var fd = new FormData(form), meta = {};
        ['date', 'service', 'preacher', 'scripture', 'video_url', 'team', 'song'].forEach(function (k) {
          var v = fd.get(k); if (v != null && String(v).trim()) meta[k] = String(v).trim();
        });
        var data = { title: String(fd.get('title') || '').trim(), body: String(fd.get('body') || ''), meta: meta, is_pinned: !!fd.get('is_pinned') };
        if (!data.title) { $('#form-msg', view).innerHTML = msg('err', '제목을 입력해 주세요.'); return; }
        if (meta.video_url && !/^https?:\/\//.test(meta.video_url)) { $('#form-msg', view).innerHTML = msg('err', '영상 주소는 http로 시작해야 합니다.'); return; }
        var btn = form.querySelector('button[type=submit]'); btn.disabled = true;
        var files = form.files && form.files.files ? Array.prototype.slice.call(form.files.files) : [];
        (id ? D.updatePost(id, data).then(function () { return id; }) : D.createPost(b, data)).then(function (pid) {
          return files.reduce(function (pr, f) { return pr.then(function () { return D.uploadFile(b, pid, f); }); }, Promise.resolve()).then(function () { return pid; });
        }).then(function (pid) { location.hash = b.slug + '/' + pid; })
          .catch(function (err) { btn.disabled = false; $('#form-msg', view).innerHTML = errBox(err); });
      });
    }).catch(function (e) { view.innerHTML = errBox(e); });
  }

  /* ====================================================================
   * 로그인 · 회원가입 (login.html)
   * ==================================================================== */
  function renderLogin() {
    var root = $('#login'); if (!root) return;
    if (D.mode === 'demo') {
      root.innerHTML = '<div class="auth-card"><h2 class="serif">데모 사용자 선택</h2>' +
        '<p class="muted" style="margin:6px 0 18px">DB가 아직 연결되지 않아 데모 모드로 동작합니다. 사용자를 골라 권한별 화면을 확인해 보세요.</p>' +
        '<div class="demo-users">' + Object.keys(D.demoUsers).map(function (k) {
          return '<button type="button" data-k="' + k + '" class="' + (D.demoKey() === k ? 'on' : '') + '">' + esc(D.demoUsers[k].label) + '</button>';
        }).join('') + '</div>' +
        '<button class="linkbtn" id="reset" type="button" style="margin-top:18px">데모 데이터 초기화</button></div>';
      root.querySelectorAll('[data-k]').forEach(function (btn) {
        btn.addEventListener('click', function () { D.setDemoUser(btn.getAttribute('data-k')).then(function () { location.href = 'community.html'; }); });
      });
      $('#reset', root).addEventListener('click', function () {
        if (confirm('데모로 작성한 글과 댓글을 모두 지우고 처음 상태로 돌릴까요?')) D.resetDemo().then(boot);
      });
      return;
    }
    if (S.user) {
      root.innerHTML = '<div class="auth-card"><h2 class="serif">' + esc(S.user.name || S.user.email) + '님, 환영합니다</h2>' +
        '<p class="muted" style="margin:8px 0 18px">현재 등급: ' + esc(D.ROLES[S.user.role]) + '</p>' +
        '<a class="btn btn-green" href="community.html">커뮤니티로 가기</a></div>';
      return;
    }
    root.innerHTML = '<div class="auth-card"><div class="tabs"><button class="on" data-tab="in" type="button">로그인</button><button data-tab="up" type="button">회원가입</button></div>' +
      '<div id="auth-msg"></div>' +
      '<form class="form" id="f-in"><label>이메일<input type="email" name="email" required autocomplete="email"></label>' +
      '<label>비밀번호<input type="password" name="password" required autocomplete="current-password"></label>' +
      '<button class="btn btn-green" type="submit">로그인</button></form>' +
      '<form class="form" id="f-up" hidden><label>이름 (실명)<input name="name" required maxlength="30" autocomplete="name"></label>' +
      '<label>이메일<input type="email" name="email" required autocomplete="email"></label>' +
      '<label>비밀번호 <small class="muted">(8자 이상)</small><input type="password" name="password" required minlength="8" autocomplete="new-password"></label>' +
      '<label class="check"><input type="checkbox" name="agree" required> <span><a href="privacy.html" target="_blank" class="linkbtn">개인정보 수집·이용</a>에 동의합니다. (필수)</span></label>' +
      '<label class="check"><input type="checkbox" name="age14" required> <span>만 14세 이상입니다. (필수)</span></label>' +
      '<button class="btn btn-green" type="submit">가입 신청</button>' +
      '<p class="muted small">가입 후 교회 관리자가 승인하면 글쓰기·댓글을 이용할 수 있습니다.</p></form></div>';
    var box = $('#auth-msg', root);
    root.querySelectorAll('[data-tab]').forEach(function (t) {
      t.addEventListener('click', function () {
        root.querySelectorAll('[data-tab]').forEach(function (x) { x.classList.toggle('on', x === t); });
        $('#f-in', root).hidden = t.getAttribute('data-tab') !== 'in';
        $('#f-up', root).hidden = t.getAttribute('data-tab') !== 'up';
        box.innerHTML = '';
      });
    });
    $('#f-in', root).addEventListener('submit', function (e) {
      e.preventDefault(); var f = e.target;
      D.signIn(f.email.value.trim(), f.password.value).then(function () { location.href = 'community.html'; })
        .catch(function () { box.innerHTML = msg('err', '이메일 또는 비밀번호를 확인해 주세요.'); });
    });
    $('#f-up', root).addEventListener('submit', function (e) {
      e.preventDefault(); var f = e.target;
      D.signUp(f.email.value.trim(), f.password.value, f.name.value.trim()).then(function (r) {
        box.innerHTML = msg('ok', r && r.needsConfirm ? '가입 신청이 접수되었습니다. 이메일로 받은 확인 링크를 눌러 주세요.' : '가입 신청이 접수되었습니다. 관리자 승인 후 이용할 수 있습니다.');
        f.reset();
      }).catch(function (err) { box.innerHTML = errBox(err); });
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
      '<section class="block"><h2 class="serif">기관 회원 관리</h2><div id="a-groups"></div></section>' +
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
      list.sort(function (a, b) { return (a.role === 'pending' ? 0 : 1) - (b.role === 'pending' ? 0 : 1); });
      var pending = list.filter(function (p) { return p.role === 'pending'; }).length;
      el.innerHTML = '<p class="muted" style="margin-bottom:12px">승인 대기 ' + pending + '명 · 전체 ' + list.length + '명' + (isAdmin ? '' : ' · 등급 변경은 관리자만 할 수 있습니다') + '</p>' +
        '<div class="table-wrap"><table class="sched"><tr><th>이름</th><th>이메일</th><th>등급</th><th>가입일</th></tr>' +
        list.map(function (p) {
          var sel = isAdmin ? '<select data-role="' + esc(p.id) + '">' + Object.keys(D.ROLES).map(function (r) {
            return '<option value="' + r + '"' + (p.role === r ? ' selected' : '') + '>' + D.ROLES[r] + '</option>';
          }).join('') + '</select>' + (p.role === 'pending' ? ' <button class="btn btn-green btn-sm" data-approve="' + esc(p.id) + '" type="button">승인</button>' : '')
            : esc(D.ROLES[p.role]);
          return '<tr><td>' + esc(p.name) + '</td><td>' + esc(p.email) + '</td><td>' + sel + '</td><td>' + fmt(p.created_at) + '</td></tr>';
        }).join('') + '</table></div>';
      el.querySelectorAll('[data-role]').forEach(function (s) {
        s.addEventListener('change', function () { setRole(s.getAttribute('data-role'), s.value); });
      });
      el.querySelectorAll('[data-approve]').forEach(function (b) {
        b.addEventListener('click', function () { setRole(b.getAttribute('data-approve'), 'member'); });
      });
    }).catch(function (e) { el.innerHTML = errBox(e); });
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
        '<div class="table-wrap"><table class="sched"><tr><th>이름</th><th>이메일</th><th>역할</th><th></th></tr>' +
        (members.length ? members.map(function (m) {
          return '<tr><td>' + esc(m.name) + '</td><td>' + esc(m.email) + '</td><td><select data-mrole="' + esc(m.user_id) + '">' +
            '<option value="member"' + (m.role === 'member' ? ' selected' : '') + '>회원</option><option value="leader"' + (m.role === 'leader' ? ' selected' : '') + '>리더(게시판 관리)</option></select></td>' +
            '<td><button class="linkbtn small" data-rm="' + esc(m.user_id) + '" type="button">제외</button></td></tr>';
        }).join('') : '<tr><td colspan="4" class="muted">소속 회원이 없습니다.</td></tr>') + '</table></div>' +
        '<form class="add-member" id="g-add"><select name="uid" required aria-label="추가할 회원"><option value="">추가할 회원 선택</option>' +
        candidates.map(function (p) { return '<option value="' + esc(p.id) + '">' + esc(p.name) + ' (' + esc(p.email) + ')</option>'; }).join('') +
        '</select><select name="role" aria-label="역할"><option value="member">회원</option><option value="leader">리더</option></select>' +
        '<button class="btn btn-green btn-sm" type="submit">추가</button></form>';
      var done = function () { loadGroups(gid); };
      var fail = function (e) { $('#g-msg', el).innerHTML = errBox(e); };
      el.querySelectorAll('[data-mrole]').forEach(function (s) {
        s.addEventListener('change', function () { D.setMemberRole(gid, s.getAttribute('data-mrole'), s.value).then(done).catch(fail); });
      });
      el.querySelectorAll('[data-rm]').forEach(function (b) {
        b.addEventListener('click', function () { if (confirm('이 회원을 기관에서 제외할까요?')) D.removeMember(gid, b.getAttribute('data-rm')).then(done).catch(fail); });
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
})();
