/*
 * 만석중앙교회 관리자 화면 (admin.html)
 *  - 아이디/비밀번호 로그인 (아이디 MANSEOK → Supabase 계정 manseok@manseokchurch.org)
 *  - 홈페이지 내용 편집: site_settings 표에 항목별로 저장 → 각 페이지의 assets/content.js 가 읽어서 표시
 *  - 회원·기관·게시판 관리: board.js 의 기존 관리 화면을 그대로 사용
 */
(function (global) {
  'use strict';
  var D = global.MSData, P = D.P, C = global.MSContent;
  var root, user = null, saved = {};

  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  var esc = C.esc;
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function when(iso) {
    if (!iso) return '';
    var d = new Date(iso); if (isNaN(d)) return '';
    function p(n) { return (n < 10 ? '0' : '') + n; }
    return d.getFullYear() + '.' + p(d.getMonth() + 1) + '.' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
  }
  function note(el, kind, text) { el.innerHTML = '<div class="msg ' + kind + '">' + esc(text) + '</div>'; }

  /* ====================================================================
   * 편집 항목 정의
   *   f: 한 칸짜리 입력, list: 여러 줄 목록
   * ==================================================================== */
  var SECTIONS = [
    { key: 'banner', title: '공지 띠 배너', hint: '모든 페이지 맨 위(메뉴 아래)에 한 줄로 보이는 알림입니다. 행사·일정 변경 안내에 쓰세요. 게시 기간(시작·종료 일시)을 정해 두면 그 사이에만 보입니다.', page: 'index.html',
      fields: [
        { k: 'on', label: '배너 보이기', type: 'check' },
        { k: 'text', label: '알림 문구', ph: '예) 12월 25일 성탄 감사 예배는 오전 11시 한 번 드립니다', max: 120 },
        { k: 'link', label: '누르면 갈 주소', ph: '선택 · 예) board.html#notice 또는 https://…', max: 300 },
        { k: 'start', label: '게시 시작', type: 'datetime', hint: '비워 두면 저장하는 즉시 보입니다.' },
        { k: 'end', label: '게시 종료', type: 'datetime', hint: '비워 두면 끌 때까지 계속 보입니다. 종료 시각이 지나면 자동으로 사라집니다.' }
      ], period: true },
    { key: 'popup', title: '공지 팝업', hint: '홈 첫 화면에 뜨는 알림 창입니다. 방문자는 "오늘 하루 보지 않기"로 닫을 수 있고, 게시 기간(시작·종료 일시)을 정해 두면 그 사이에만 뜹니다.', page: 'index.html',
      fields: [
        { k: 'on', label: '팝업 띄우기', type: 'check' },
        { k: 'image', label: '사진', type: 'img', folder: 'popup', hint: '가로 4:3 비율 사진이 가장 잘 맞습니다. 비워 두면 글만 보입니다.' },
        { k: 'tag', label: '작은 머리글', ph: '예) 공지사항 · 행사 안내', max: 30 },
        { k: 'title', label: '제목', ph: '예) 성탄의 밤', max: 60 },
        { k: 'when', label: '일시 · 장소', ph: '예) 12월 20일(주일) 오후 3:00 · 본당', max: 80 },
        { k: 'body', label: '안내 문구', type: 'area', max: 500 },
        { k: 'link', label: '버튼 주소', ph: '선택 · 예) board.html#notice 또는 https://…', max: 300 },
        { k: 'link_text', label: '버튼 글자', ph: '선택 · 비워 두면 "자세히 보기"', max: 20 },
        { k: 'start', label: '게시 시작', type: 'datetime', hint: '비워 두면 저장하는 즉시 뜹니다.' },
        { k: 'end', label: '게시 종료', type: 'datetime', hint: '비워 두면 끌 때까지 계속 뜹니다. 종료 시각이 지나면 자동으로 사라집니다.' }
      ], period: true },
    { key: 'hero', title: '메인 화면', hint: '첫 화면 큰 글씨와 배경 사진입니다. 제목에서 *별표*로 감싼 글자는 금색으로 강조되고, 줄을 바꾸면 그대로 줄이 바뀝니다.', page: 'index.html',
      fields: [
        { k: 'eyebrow', label: '윗줄 작은 글씨', max: 80 },
        { k: 'title', label: '큰 제목', type: 'area', max: 80 },
        { k: 'lead', label: '소개 문장', type: 'area', max: 300 },
        { k: 'image', label: '배경 사진', type: 'img', folder: 'hero', hint: '가로로 긴 사진 (1920×1080 정도). 비워 두면 계절마다 자동으로 바뀌는 교회 그림(봄·여름·가을·겨울)이 보입니다. 사진을 넣으면 계절과 상관없이 이 사진이 보입니다.' }
      ] },
    { key: 'worship', title: '예배 시간', hint: '메인 화면과 예배안내 페이지의 예배 시간표입니다. "메인 카드"에 체크한 예배만 첫 화면 오른쪽 상자에 나옵니다.', page: 'worship.html',
      lists: [
        { k: 'sunday', label: '주일 예배', cols: [{ k: 'name', ph: '예배 이름' }, { k: 'time', ph: '시간' }, { k: 'note', ph: '안내 (선택)' }, { k: 'home', label: '메인 카드', type: 'check' }] },
        { k: 'weekday', label: '주중 예배', cols: [{ k: 'name', ph: '예배 이름' }, { k: 'time', ph: '시간' }, { k: 'note', ph: '안내 (선택)' }, { k: 'home', label: '메인 카드', type: 'check' }] },
        { k: 'nextgen', label: '다음세대 예배', cols: [{ k: 'name', ph: '부서' }, { k: 'target', ph: '대상' }, { k: 'time', ph: '시간' }] }
      ] },
    { key: 'church', title: '교회 정보 · 연락처', hint: '모든 페이지 아래쪽(푸터)과 오시는 길에 보이는 정보입니다.', page: 'location.html',
      fields: [
        { k: 'address', label: '주소', max: 100 },
        { k: 'address_note', label: '주소 보충 (지번·우편번호)', max: 100 },
        { k: 'tel', label: '전화번호', max: 30 },
        { k: 'pastor', label: '담임목사 성함', max: 20 },
        { k: 'denomination', label: '교단', max: 40 },
        { k: 'youtube', label: '유튜브 채널 주소', ph: 'https://www.youtube.com/@…', max: 300 }
      ] },
    { key: 'pastor', title: '담임목사 인사말', hint: '메인 화면과 교회소개 페이지에 보입니다. 문단 사이는 빈 줄 하나로 나눕니다.', page: 'about.html#greeting',
      fields: [
        { k: 'photo', label: '목사님 사진', type: 'img', folder: 'pastor', hint: '세로 사진 (4:5 비율 정도).' },
        { k: 'verse', label: '인용 말씀', type: 'area', max: 200 },
        { k: 'verse_ref', label: '말씀 출처', ph: '예) 마 11:28', max: 30 },
        { k: 'body', label: '인사말 본문', type: 'area', tall: true, max: 4000 }
      ] },
    { key: 'people', title: '섬기는 사람들 (교역자 소개)', hint: '교회소개 페이지 아래쪽 교역자 사진과 직분입니다.', page: 'about.html#people',
      lists: [
        { k: 'items', label: '교역자', cols: [{ k: 'name', ph: '성함 (예: 배현준 목사)' }, { k: 'role', ph: '직분 (예: 담임목사)' }, { k: 'photo', type: 'img', folder: 'people' }] }
      ],
      fields: [{ k: 'note', label: '아래 안내 한 줄', max: 120 }] },
    { key: 'history', title: '교회 연혁', hint: '교회소개 페이지의 연혁입니다. 위에서부터 차례로 보입니다.', page: 'about.html#history',
      lists: [{ k: 'items', label: '연혁', cols: [{ k: 'when', ph: '때 (예: 1982. 9. 12)' }, { k: 'what', ph: '내용' }] }] },
    { key: 'home_news', title: '메인 화면 교회 소식 카드', hint: '첫 화면 "교회 소식"의 카드 3개 정도. 주소는 board.html#notice 처럼 홈페이지 안 주소나 https:// 주소를 넣습니다.', page: 'index.html#news',
      lists: [{ k: 'items', label: '소식', cols: [{ k: 'tag', ph: '꼬리표' }, { k: 'title', ph: '제목' }, { k: 'text', ph: '짧은 설명' }, { k: 'date', ph: '날짜' }, { k: 'link', ph: '주소 (선택)' }] }] },
    { key: 'vision', title: '교회 표어 · 비전', hint: '교회소개 페이지의 표어와 비전, "꿈" 카드입니다. (W·E·E·P 네 글자 그림은 고정입니다.)', page: 'about.html#vision',
      fields: [
        { k: 'motto', label: '교회 표어', max: 80 },
        { k: 'motto_sub', label: '표어 아래 한 줄', max: 160 },
        { k: 'vision_title', label: '비전 제목', max: 80 },
        { k: 'vision_text', label: '비전 설명', type: 'area', max: 400 },
        { k: 'dreams_title', label: '꿈 카드 제목', max: 80 }
      ],
      lists: [{ k: 'dreams', label: '꿈 카드', cols: [{ k: 'title', ph: '제목' }, { k: 'text', ph: '설명', type: 'area' }] }] },
    { key: 'growth', title: '양육 체계', hint: '교회소개 페이지의 양육 과정입니다. 위 목록은 단계 순서대로, 아래 목록은 그 밖의 훈련입니다.', page: 'about.html#growth',
      fields: [{ k: 'lead', label: '소개 한 줄', max: 160 }],
      lists: [
        { k: 'steps', label: '양육 단계', cols: [{ k: 'name', ph: '과정 이름' }, { k: 'desc', ph: '설명' }, { k: 'detail', ph: '기간 · 대상' }] },
        { k: 'extras', label: '그 밖의 훈련', cols: [{ k: 'name', ph: '이름' }, { k: 'desc', ph: '설명' }] }
      ] },
    { key: 'ministry', title: '사역 소개', hint: '사역 페이지의 부서별 소개 글과 선교 안내입니다. 부서의 대상 · 예배 시간은 "예배 시간" 항목과 따로이니 함께 확인해 주세요.', page: 'ministry.html',
      fields: [
        { k: 'sunday_school', label: '주일학교 소개', type: 'area', max: 500 },
        { k: 'youth', label: '학생회 소개', type: 'area', max: 500 },
        { k: 'young_adult', label: '청년부 소개', type: 'area', max: 500 },
        { k: 'praise', label: '찬양팀 · 성가대 소개', type: 'area', max: 600 },
        { k: 'groups_lead', label: '교회 기관 안내 한 줄', max: 200 },
        { k: 'mission_title', label: '선교 제목', max: 60 },
        { k: 'mission_text', label: '선교 소개', type: 'area', max: 600 },
        { k: 'mission_stat', label: '선교 숫자 (큰 글씨)', ph: '예) 9차+', max: 12 },
        { k: 'mission_stat_label', label: '선교 숫자 설명', ph: '예) 단기선교 사역', max: 30 },
        { k: 'mission_join', label: '함께하기 안내', type: 'area', max: 300 }
      ] },
    { key: 'transport', title: '오시는 길 교통편', hint: '오시는 길 페이지 아래쪽의 교통편 카드입니다. *별표*로 감싼 글자는 굵게 보이고, 줄을 바꾸면 그대로 줄이 바뀝니다. 주소 · 전화는 "교회 정보 · 연락처" 항목에서 고칩니다.', page: 'location.html',
      lists: [{ k: 'items', label: '교통편', cols: [{ k: 'title', ph: '제목 (예: 지하철)' }, { k: 'text', ph: '안내', type: 'area' }] }] },
    { key: 'newcomer', title: '새가족 안내', hint: '새가족 안내 페이지의 등록 절차와 자주 묻는 질문입니다. 질문과 답변은 검색 엔진에도 그대로 전달됩니다.', page: 'newcomer.html',
      lists: [
        { k: 'steps', label: '등록 절차', cols: [{ k: 'title', ph: '단계 이름' }, { k: 'text', ph: '설명', type: 'area' }] },
        { k: 'faq', label: '자주 묻는 질문', cols: [{ k: 'q', ph: '질문' }, { k: 'a', ph: '답변', type: 'area' }] }
      ],
      fields: [{ k: 'contact_text', label: '문의 안내 한 줄', max: 200 }] }
  ];

  /* ---------------- 입력칸 만들기 ---------------- */
  function imgBox(name, value, folder, round) {
    var src = C.safeImg(value);
    return '<div class="adm-img" data-img="' + esc(folder) + '">' +
      '<img' + (round ? ' class="sq"' : '') + ' src="' + esc(src || 'data:image/gif;base64,R0lGODlhAQABAAAAACw=') + '" alt="">' +
      '<input type="hidden" data-n="' + esc(name) + '" value="' + esc(value || '') + '">' +
      '<button class="btn btn-line btn-sm" type="button" data-act="pick">사진 선택</button>' +
      '<button class="linkbtn small" type="button" data-act="clear">사진 빼기</button>' +
      '<input type="file" accept="image/jpeg,image/png,image/webp,image/gif" hidden></div>';
  }
  function fieldHtml(f, v) {
    var lab = '<span>' + esc(f.label) + '</span>';
    if (f.type === 'check') return '<label class="adm-f">' + lab + '<span style="padding-top:9px"><input type="checkbox" data-n="' + f.k + '"' + (v ? ' checked' : '') + '> 켜기</span></label>';
    if (f.type === 'datetime') return '<label class="adm-f">' + lab + '<div><input type="datetime-local" class="adm-dt" data-n="' + f.k + '" value="' + esc(dtValue(v)) + '">' +
      '<button class="linkbtn small" type="button" data-act="dt-clear" style="margin-left:8px">비우기</button>' +
      (f.hint ? '<p class="meta" style="margin-top:6px">' + esc(f.hint) + '</p>' : '') + '</div></label>';
    if (f.type === 'img') return '<div class="adm-f">' + lab + '<div>' + imgBox(f.k, v, f.folder) + (f.hint ? '<p class="meta" style="margin-top:6px">' + esc(f.hint) + '</p>' : '') + '</div></div>';
    var attrs = ' data-n="' + f.k + '"' + (f.max ? ' maxlength="' + f.max + '"' : '') + (f.ph ? ' placeholder="' + esc(f.ph) + '"' : '');
    if (f.type === 'area') return '<label class="adm-f">' + lab + '<textarea' + attrs + (f.tall ? ' class="tall"' : '') + '>' + esc(v || '') + '</textarea></label>';
    return '<label class="adm-f">' + lab + '<input type="text"' + attrs + ' value="' + esc(v || '') + '"></label>';
  }
  function dtValue(v) {
    v = String(v || '').trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return v + 'T23:59';
    return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(v) ? v.slice(0, 16) : '';
  }
  function dtText(v) {
    var m = String(v || '').match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
    return m ? m[1] + '년 ' + (+m[2]) + '월 ' + (+m[3]) + '일 ' + m[4] + ':' + m[5] : '';
  }
  // 게시 기간 상태 한 줄
  function periodHtml(v) {
    v = v || {};
    var end = v.end || (v.until ? dtValue(v.until) : '');
    var st = C.periodState({ start: v.start, end: end });
    var range = (v.start ? dtText(v.start) : '저장 즉시') + ' ~ ' + (end ? dtText(end) : '끌 때까지');
    var txt = !v.on ? '꺼져 있음' :
      st === 'before' ? '예약됨 · 시작 일시가 되면 보입니다' :
      st === 'after' ? '게시 기간이 끝나 보이지 않습니다' : '지금 홈페이지에 보이는 중';
    return '<b class="adm-st ' + (v.on ? st : 'off') + '">' + esc(txt) + '</b><span class="muted">게시 기간 · ' + esc(range) + '</span>';
  }
  function rowHtml(cols, r) {
    r = r || {};
    return '<div class="adm-row">' + cols.map(function (c) {
      if (c.type === 'check') return '<label class="chk"><input type="checkbox" data-n="' + c.k + '"' + (r[c.k] ? ' checked' : '') + '> ' + esc(c.label) + '</label>';
      if (c.type === 'img') return imgBox(c.k, r[c.k], c.folder, true);
      if (c.type === 'area') return '<textarea data-n="' + c.k + '" maxlength="800" rows="2" placeholder="' + esc(c.ph || '') + '" aria-label="' + esc(c.ph || c.k) + '">' + esc(r[c.k] || '') + '</textarea>';
      return '<input type="text" data-n="' + c.k + '" maxlength="200" placeholder="' + esc(c.ph || '') + '" aria-label="' + esc(c.ph || c.k) + '" value="' + esc(r[c.k] || '') + '">';
    }).join('') +
      '<button class="ib" type="button" data-act="up" title="위로" aria-label="위로">↑</button>' +
      '<button class="ib" type="button" data-act="down" title="아래로" aria-label="아래로">↓</button>' +
      '<button class="ib del" type="button" data-act="del" title="지우기" aria-label="지우기">✕</button></div>';
  }
  function listHtml(l, rows) {
    return '<div class="adm-f"><span>' + esc(l.label) + '</span><div><div class="adm-rows" data-list="' + l.k + '">' +
      (rows || []).map(function (r) { return rowHtml(l.cols, r); }).join('') + '</div>' +
      '<button class="btn btn-line btn-sm" type="button" data-act="add" data-for="' + l.k + '">+ 줄 추가</button></div></div>';
  }

  function sectionHtml(sec) {
    var row = saved[sec.key];
    var v = row ? row.value : clone(C.DEFAULTS[sec.key] || {});
    // 기본 배너 · 팝업의 게시 기간이 이미 끝났으면 빈 양식으로 시작
    if (!row && sec.period && C.periodState(v) === 'after') { v = { on: false }; }
    return '<section class="adm-sec" data-sec="' + sec.key + '"><h3>' + esc(sec.title) + '</h3>' +
      '<p class="hint">' + esc(sec.hint) + ' <a href="' + esc(sec.page) + '" target="_blank" rel="noopener">페이지 보기 ↗</a></p>' +
      (sec.lists || []).map(function (l) { return listHtml(l, v[l.k]); }).join('') +
      (sec.fields || []).map(function (f) { return fieldHtml(f, f.k === 'end' && !v.end && v.until ? v.until : v[f.k]); }).join('') +
      (sec.period ? '<p class="adm-period" data-period>' + periodHtml(v) + '</p>' : '') +
      '<div class="adm-save"><span class="muted">' + (row ? '마지막 저장 ' + esc(when(row.updated_at) || '이 브라우저') : '아직 저장한 적 없음 · 지금 홈페이지에 적힌 기본 내용') + '</span>' +
      (row ? '<button class="linkbtn small" type="button" data-act="reset">기본 내용으로 되돌리기</button>' : '') +
      '<button class="btn btn-green btn-sm" type="button" data-act="save">저장</button></div><div data-msg></div></section>';
  }

  /* ---------------- 입력값 모으기 ---------------- */
  function readInputs(scope) {
    var o = {};
    $$('[data-n]', scope).forEach(function (el) {
      if (el.closest('.adm-rows') && !scope.classList.contains('adm-row')) return; // 목록 안의 칸은 목록에서 따로 읽음
      o[el.getAttribute('data-n')] = el.type === 'checkbox' ? el.checked : el.value.trim();
    });
    return o;
  }
  function collect(sec, box) {
    var v = readInputs(box);
    (sec.lists || []).forEach(function (l) {
      v[l.k] = $$('.adm-row', $('[data-list="' + l.k + '"]', box)).map(readInputs).filter(function (r) {
        return l.cols.some(function (c) { return c.type !== 'check' && r[c.k]; });
      });
    });
    return v;
  }
  function check(sec, v) {
    if (sec.key === 'banner' && v.on && !v.text) return '배너를 켜려면 알림 문구를 적어 주세요.';
    if (sec.key === 'popup' && v.on && !v.title && !v.body && !v.image) return '팝업을 띄우려면 제목이나 안내 문구를 적어 주세요.';
    if (sec.period && v.start && v.end && C.kst(v.end) <= C.kst(v.start)) return '게시 종료 일시는 시작 일시보다 뒤여야 합니다.';
    var links = [];
    if ((sec.key === 'banner' || sec.key === 'popup') && v.link) links.push(v.link);
    if (sec.key === 'church') ['youtube'].forEach(function (k) { if (v[k]) links.push(v[k]); });
    if (sec.key === 'home_news') v.items.forEach(function (it) { if (it.link) links.push(it.link); });
    for (var i = 0; i < links.length; i++) {
      if (!C.safeLink(links[i])) return '주소 "' + links[i] + '" 를 쓸 수 없습니다. https:// 로 시작하는 주소나 board.html#notice 같은 홈페이지 안 주소를 넣어 주세요.';
    }
    return '';
  }

  /* ---------------- 홈페이지 내용 탭 ---------------- */
  function renderContent(panel) {
    panel.innerHTML = '<div class="empty">불러오는 중…</div>';
    D.getSettings().then(function (rows) {
      saved = {};
      (rows || []).forEach(function (r) { saved[r.key] = r; });
      panel.innerHTML = '<p class="muted" style="margin-bottom:18px">고친 뒤 항목마다 <b>저장</b>을 누르면 홈페이지에 바로 반영됩니다. (방문자 화면은 새로고침하면 보입니다)</p>' +
        SECTIONS.map(sectionHtml).join('');
      bindContent(panel);
    }).catch(function (e) {
      panel.innerHTML = '<div class="msg err">' + esc(e.message) + '</div>' +
        (/site_settings|relation|schema cache/i.test(e.message) ? '<p class="muted">DB에 site_settings 표가 아직 없습니다. Supabase SQL Editor 에서 db/site_admin.sql 을 실행해 주세요.</p>' : '');
    });
  }

  /* 저장하지 않은 변경이 있으면 페이지를 떠나기 전에 한 번 물어봄 */
  var dirty = {};
  function markDirty(box, on) {
    if (!box) return;
    var k = box.getAttribute('data-sec');
    if (on) dirty[k] = 1; else delete dirty[k];
    box.classList.toggle('dirty', !!on);
  }
  window.addEventListener('beforeunload', function (e) {
    if (Object.keys(dirty).length) { e.preventDefault(); e.returnValue = ''; }
  });

  function bindContent(panel) {
    panel.addEventListener('input', function (e) { markDirty(e.target.closest && e.target.closest('[data-sec]'), true); });
    panel.addEventListener('change', function (e) { if (e.target.type !== 'file') markDirty(e.target.closest && e.target.closest('[data-sec]'), true); });
    panel.addEventListener('click', function (e) {
      var btn = e.target.closest('[data-act]'); if (!btn) return;
      var box = btn.closest('[data-sec]'), act = btn.getAttribute('data-act');
      var sec = SECTIONS.filter(function (s) { return s.key === box.getAttribute('data-sec'); })[0];
      var row = btn.closest('.adm-row'), msgEl = $('[data-msg]', box);
      if (/^(add|del|up|down|clear|dt-clear)$/.test(act)) markDirty(box, true);
      if (act === 'add') {
        var l = sec.lists.filter(function (x) { return x.k === btn.getAttribute('data-for'); })[0];
        var rows = $('[data-list="' + l.k + '"]', box);
        rows.insertAdjacentHTML('beforeend', rowHtml(l.cols, {}));
        var first = rows.lastElementChild.querySelector('input[type=text]'); if (first) first.focus();
      } else if (act === 'del') {
        row.parentNode.removeChild(row);
      } else if (act === 'up' && row.previousElementSibling) {
        row.parentNode.insertBefore(row, row.previousElementSibling);
      } else if (act === 'down' && row.nextElementSibling) {
        row.parentNode.insertBefore(row.nextElementSibling, row);
      } else if (act === 'pick') {
        btn.parentNode.querySelector('input[type=file]').click();
      } else if (act === 'clear') {
        var wrap = btn.parentNode;
        $('input[type=hidden]', wrap).value = '';
        $('img', wrap).src = 'data:image/gif;base64,R0lGODlhAQABAAAAACw=';
      } else if (act === 'dt-clear') {
        e.preventDefault();
        btn.parentNode.querySelector('input').value = '';
        updatePeriod(sec, box);
      } else if (act === 'save') {
        var v = collect(sec, box), bad = check(sec, v);
        if (bad) { note(msgEl, 'err', bad); return; }
        btn.disabled = true;
        D.saveSetting(sec.key, v).then(function () {
          saved[sec.key] = { key: sec.key, value: v, updated_at: new Date().toISOString() };
          delete dirty[sec.key];
          box.outerHTML = sectionHtml(sec);
          note($('[data-sec="' + sec.key + '"] [data-msg]', panel), 'ok', '저장했습니다. 홈페이지에 반영되었습니다.');
          refreshCache();
        }).catch(function (err) { btn.disabled = false; note(msgEl, 'err', err.message); });
      } else if (act === 'reset') {
        if (!confirm('"' + sec.title + '"을(를) 처음 홈페이지에 적혀 있던 기본 내용으로 되돌릴까요?')) return;
        D.saveSetting(sec.key, null).then(function () {
          delete saved[sec.key];
          delete dirty[sec.key];
          box.outerHTML = sectionHtml(sec);
          note($('[data-sec="' + sec.key + '"] [data-msg]', panel), 'ok', '기본 내용으로 되돌렸습니다.');
          refreshCache();
        }).catch(function (err) { note(msgEl, 'err', err.message); });
      }
    });
    function updatePeriod(sec, box) {
      var p = $('[data-period]', box); if (p) p.innerHTML = periodHtml(collect(sec, box));
    }
    function onPeriodInput(e) {
      var box = e.target.closest && e.target.closest('[data-sec]'); if (!box) return;
      var sec = SECTIONS.filter(function (s) { return s.key === box.getAttribute('data-sec'); })[0];
      if (sec && sec.period) updatePeriod(sec, box);
    }
    panel.addEventListener('input', onPeriodInput);
    panel.addEventListener('change', onPeriodInput);
    panel.addEventListener('change', function (e) {
      var inp = e.target;
      if (inp.type !== 'file' || !inp.files || !inp.files[0]) return;
      var wrap = inp.closest('[data-img]'), box = inp.closest('[data-sec]'), msgEl = $('[data-msg]', box);
      var pick = $('[data-act="pick"]', wrap);
      pick.disabled = true; pick.textContent = '올리는 중…';
      D.uploadSiteImage(inp.files[0], wrap.getAttribute('data-img')).then(function (url) {
        $('input[type=hidden]', wrap).value = url;
        markDirty(box, true);
        $('img', wrap).src = url;
        note(msgEl, 'ok', '사진을 올렸습니다. 아래 저장을 눌러야 홈페이지에 반영됩니다.');
      }).catch(function (err) { note(msgEl, 'err', err.message); })
        .then(function () { pick.disabled = false; pick.textContent = '사진 선택'; inp.value = ''; });
    });
  }
  // 이 브라우저에 저장된 홈페이지 내용도 새로 받아 둠
  function refreshCache() {
    if (D.mode === 'demo') return;
    var m = {}; Object.keys(saved).forEach(function (k) { m[k] = saved[k].value; });
    C.writeCache(m);
  }

  /* ---------------- 회원·기관·게시판 탭 ---------------- */
  function renderMembers(panel) {
    panel.innerHTML = '<section class="adm-sec"><h3>게시판 바로가기</h3><p class="hint">공지·주보·설교 등은 각 게시판에서 글쓰기로 올립니다. 관리자는 모든 게시판의 글을 고치거나 지울 수 있습니다.</p>' +
      '<div class="facts" id="adm-boards"></div></section><div id="admin"><div class="empty">불러오는 중…</div></div>';
    D.listBoards().then(function (bs) {
      $('#adm-boards', panel).innerHTML = bs.map(function (b) {
        return '<a class="chip" href="board.html#' + esc(b.slug) + '" target="_blank" rel="noopener">' + esc(b.name) + '</a>';
      }).join(' ');
    }).catch(function () {});
    if (global.MSBoard) global.MSBoard.reload();   // board.js 가 #admin 에 회원·기관 관리를 그림
  }

  /* ---------------- 로그인 ---------------- */
  function renderLogin(errText) {
    root.innerHTML = '<form class="adm-login" id="adm-login" autocomplete="on"><h2 class="serif">관리자 로그인</h2>' +
      '<p class="muted" style="font-size:14px">홈페이지 내용과 회원을 관리합니다.</p>' +
      '<div id="adm-msg">' + (errText ? '<div class="msg err">' + esc(errText) + '</div>' : '') + '</div>' +
      '<label for="adm-id">아이디</label><input id="adm-id" name="username" autocomplete="username" required autocapitalize="characters" spellcheck="false">' +
      '<label for="adm-pw">비밀번호</label><input id="adm-pw" name="password" type="password" autocomplete="current-password" required>' +
      '<button class="btn btn-green" type="submit">로그인</button>' +
      '<p class="alt">교역자 계정은 <a href="login.html" style="color:var(--green);font-weight:700">구글 · 카카오 · 네이버 로그인</a>으로도 들어올 수 있습니다.</p></form>';
    var f = $('#adm-login');
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      var b = $('button[type=submit]', f); b.disabled = true; b.textContent = '확인 중…';
      D.signInPassword(f['adm-id'].value, f['adm-pw'].value).then(function () { return start(); })
        .catch(function (err) { renderLogin(err.message); });
    });
  }

  function renderDenied() {
    root.innerHTML = '<div class="notice-box"><b>관리자 권한이 없는 계정입니다.</b><p class="muted" style="margin:10px 0 16px">' +
      esc((user.name || user.email || '') + ' · ' + (D.ROLES[user.role] || user.role)) + '</p>' +
      '<button class="btn btn-line btn-sm" type="button" id="adm-out">로그아웃하고 다른 계정으로</button></div>';
    $('#adm-out').addEventListener('click', function () { D.signOut().then(start); });
  }

  /* ---------------- 관리 화면 ---------------- */
  var TABS = [
    { k: 'content', label: '홈페이지 내용', render: renderContent },
    { k: 'members', label: '회원 · 기관 · 게시판', render: renderMembers }
  ];
  function renderDashboard() {
    var cur = (location.hash || '').replace('#', '') || 'content';
    if (!TABS.some(function (t) { return t.k === cur; })) cur = 'content';
    root.innerHTML = '<div class="adm-top"><div><b>' + esc(user.name || '관리자') + '</b> <span class="muted">' + esc(D.ROLES[user.role] || '') + '</span></div>' +
      '<div><a class="linkbtn" href="index.html" target="_blank" rel="noopener">홈페이지 보기 ↗</a> &nbsp; <button class="linkbtn" type="button" id="adm-out">로그아웃</button></div></div>' +
      '<div class="adm-tabs" role="tablist">' + TABS.map(function (t) {
        return '<button type="button" role="tab" data-tab="' + t.k + '" aria-selected="' + (t.k === cur) + '">' + esc(t.label) + '</button>';
      }).join('') + '</div><div id="adm-panel" role="tabpanel"></div>';
    $('#adm-out').addEventListener('click', function () { D.signOut().then(function () { location.hash = ''; return start(); }); });
    $$('[data-tab]', root).forEach(function (b) {
      b.addEventListener('click', function () { location.hash = b.getAttribute('data-tab'); });
    });
    TABS.filter(function (t) { return t.k === cur; })[0].render($('#adm-panel'));
  }

  function start() {
    return D.ready().then(function () { return D.getSession(); }).then(function (u) {
      user = u;
      if (global.MSBoard) global.MSBoard.reload();       // 위쪽 로그인 표시줄 갱신
      if (!u) return renderLogin();
      if (!P.isStaff(u)) return renderDenied();
      renderDashboard();
    }).catch(function (e) { root.innerHTML = '<div class="msg err">' + esc(e.message) + '</div>'; });
  }

  global.addEventListener('hashchange', function () { if (user && P.isStaff(user)) renderDashboard(); });
  document.addEventListener('DOMContentLoaded', function () {
    root = $('#adm'); if (root) start();
  });
})(window);
