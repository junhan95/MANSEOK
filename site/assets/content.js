/*
 * 만석중앙교회 홈페이지 내용 불러오기
 *
 * 관리자 화면(admin.html)에서 고친 내용을 Supabase 의 site_settings 표에서 읽어 각 페이지에 채웁니다.
 *  - 페이지 HTML 에 적혀 있는 글은 기본값입니다. 관리자가 한 번이라도 저장한 항목만 DB 내용으로 바뀝니다.
 *  - 마지막으로 받은 내용은 브라우저에 저장해 두었다가 다음 방문 때 바로 보여 줍니다.
 *  - 설교 목록은 "설교말씀" 게시판의 최신 글로 자동 채웁니다.
 */
(function (global) {
  'use strict';
  var CFG = global.MANSEOK_CONFIG || {};
  var CACHE = 'manseok-site-v1';

  /* 관리자 화면이 처음 열 때 보여 줄 값 (지금 홈페이지에 적힌 내용과 같음) */
  var DEFAULTS = {
    church: {
      address: '경기도 안양시 만안구 양화로 222 (석수동)',
      address_note: '(지번) 석수동 293-1 · 우편번호 13968',
      tel: '070-4334-0039',
      pastor: '배현준',
      denomination: '대한예수교장로회(백석)',
      youtube: 'https://www.youtube.com/@만석중앙교회'
    },
    banner: {
      on: true,
      text: '🎄 성탄의 밤 · 12월 20일(주일) 오후 3시 · 기관별 발표와 상품 추첨 등 다양한 행사가 준비되어 있습니다',
      link: '',
      start: '',
      end: '2026-12-20T12:00'
    },
    popup: {
      on: true,
      image: 'assets/img/popup-christmas.jpg',
      tag: '공지사항',
      title: '성탄의 밤',
      when: '12월 20일(주일) 오후 3:00',
      body: '각 기관별 발표, 상품 추첨 등 다양한 행사가 준비되어 있습니다.\n온 성도님과 가족, 이웃을 초대합니다.',
      link: '',
      link_text: '',
      start: '',
      end: '2026-12-20T12:00'
    },
    hero: {
      eyebrow: 'MANSUK JUNGANG CHURCH · SINCE 1982',
      title: '*섬김과 나눔*이\n있는 교회',
      lead: '하나님의 말씀이 살아 숨 쉬는 교회. 1982년부터 석수동에서 함께 예배하고 찬양해 온 만석중앙교회에 오신 여러분을 진심으로 환영합니다.',
      image: ''
    },
    worship: {
      sunday: [
        { name: '주일 1부 예배', time: '오전 9:00', note: '경배와 찬양 · 쉘라 찬양팀', home: true },
        { name: '주일 2부 예배', time: '오전 11:00', note: '성가대 찬양 · 임마누엘 성가대', home: true },
        { name: '주일 오후 찬양 예배', time: '오후 3:00', note: '매월 넷째 주일은 기관 헌신예배', home: true },
        { name: '각 기관 모임', time: '오후 1:00', note: '', home: false }
      ],
      weekday: [
        { name: '수요 저녁 예배', time: '수요일 오후 7:30', note: '찬양 · 말씀 · 주기도문', home: true },
        { name: '금요 심야 기도회', time: '금요일 오후 9:00', note: '찬양 쉘라 찬양팀 · 인도 담임목사', home: true },
        { name: '새벽 기도회', time: '월–금 오전 5:00', note: '예배와 개인기도 · “생명의 삶”으로 말씀을 전합니다', home: false },
        { name: '구역 예배', time: '구역별', note: '구역별로 정해진 시간과 장소에서 드립니다', home: false }
      ],
      nextgen: [
        { name: '주일학교', target: '어린이', time: '주일 오전 10:30' },
        { name: '학생회', target: '중 · 고등학생', time: '주일 오전 11:00' },
        { name: '다니엘 청년부', target: '대학생 · 청년', time: '토요일 오후 4:30' }
      ]
    },
    pastor: {
      photo: 'assets/img/photo-pastor.jpg',
      verse: '수고하고 무거운 짐 진 자들아 다 내게로 오라 내가 너희를 쉬게 하리라',
      verse_ref: '마 11:28',
      body: '만석중앙교회 홈페이지를 찾아주신 여러분을 주님의 이름으로 환영합니다.\n\n' +
        '우리 교회는 말씀과 예배를 중심에 두고, 다음세대와 청년을 세우며, 지역과 열방을 섬기는 공동체입니다. 처음 오시는 분도 편안하게 머물 수 있는 교회, 함께 웃고 함께 기도하는 가족 같은 교회가 되기를 소망합니다.\n\n' +
        '이곳에서 하나님의 풍성한 은혜를 누리시기를 축복합니다.'
    },
    home_news: {
      items: [
        { tag: '교회 화보', title: '행복한 사람들 2026년 12월호', text: '11월 권사회 헌신예배와 감사하는 날 소식을 화보로 만나보세요. (PDF 13쪽)', date: '2026.12.08', link: 'news.html#hwabo' },
        { tag: '2027 일정', title: '2027년 기관 헌신예배 · 청소 담당', text: '매월 넷째 주일 기관 헌신예배 순서와 월별 청소 담당 기관을 확인하세요.', date: '2026.12.08', link: 'news.html#schedule' },
        { tag: '행사', title: '성탄의 밤', text: '12월 20일(주일) 오후 3시. 기관별 발표와 상품 추첨 등 다양한 행사가 준비되어 있습니다.', date: '2026.12.09', link: '' }
      ]
    },
    vision: {
      motto: '“하나님의 말씀이 살아 숨 쉬는 교회”',
      motto_sub: '하나님의 말씀은 흥왕하여 더하더라 (행 12:24) · 섬김과 나눔이 있는 교회',
      vision_title: 'VISION · WEEP “눈물 흘리다”',
      vision_text: '이 세대를 향한 아버지 하나님의 마음을 품고 애통하며, 눈물의 씨앗을 뿌리며 나아가는 만석 공동체가 품은 비전입니다.',
      dreams_title: '만석중앙교회에는 꿈이 있습니다',
      dreams: [
        { title: '예배에 집중하는 교회', text: '말씀과 찬양과 기도를 통해서 주님의 임재와 능력을 체험하고, 삶의 감격과 변화가 일어나는 예배를 지향합니다.' },
        { title: '열방을 선교하는 교회', text: '주님의 지상명령에 순종하여 한 영혼을 사랑하는 주님의 마음으로 수많은 영혼을 구원하는 선교적 사명을 지향합니다.' },
        { title: '상처입은 자를 치유하는 교회', text: '말씀과 성령의 역사로 아픔과 상처를 치유하고, 예수를 닮은 헌신적인 제자로 양육하는 교회교육을 지향합니다.' },
        { title: '평신도가 교회사역의 중심에 서는 교회', text: '평신도들이 가진 역량을 충분히 발휘하여 마음껏 사역할 수 있는 기회를 제공합니다.' }
      ]
    },
    growth: {
      lead: '새가족에서 사역 리더까지, 단계별로 함께 자라갑니다.',
      steps: [
        { name: '새가족반', desc: '교회 새가족 양육 과정', detail: '타교회에서 온 성도 4주 · 새가족 6주' },
        { name: '코람데오', desc: '교사 · 사역 · 직분자 양육 과정', detail: '봄학기 · 가을학기 (1년 2학기제) · 모든 성도' },
        { name: 'FMC', desc: '교회 사역 리더 양육 과정 (평신도 사역)', detail: '2년 4학기제 · 코람데오 수료자' }
      ],
      extras: [
        { name: '성경 대학', desc: '성경 전체에 대한 이해의 폭을 넓힙니다 · 1년 2학기제' },
        { name: '제직 세미나', desc: '교회 제직을 세우기 위한 훈련 · 매년 초 5주' },
        { name: '청년 GBS', desc: '청년들에게 꿈과 비전을 주는 말씀 훈련 · 4개월' }
      ]
    },
    ministry: {
      sunday_school: '어린이들이 하나님의 말씀 안에서 즐겁게 자라도록 예배, 공과, 절기 행사, 여름성경학교를 함께합니다.',
      youth: '"전도하는 학생회" — 학생들이 신앙의 정체성을 세우고, 학교와 친구들에게 복음을 전하는 공동체입니다.',
      young_adult: '예배와 소그룹, 섬김을 통해 청년의 때에 주님을 깊이 만나고, 교회와 세상 속에서 빛으로 살아갑니다.',
      praise: '쉘라 찬양팀은 주일 1부 경배와 찬양과 금요 심야 기도회를, 임마누엘 성가대는 주일 2부 예배 찬양을 섬깁니다. 예배의 자리에서 온 성도가 함께 하나님을 높이도록 찬양으로 섬깁니다. 함께 섬길 보컬·악기 지체를 기다립니다.',
      groups_lead: '각 기관은 매월 넷째 주일 오후 3시 헌신예배와 월별 교회 청소로 함께 섬깁니다.',
      mission_title: '태국 ATC 단기선교',
      mission_text: '만석중앙교회는 매년 태국 현지를 찾아 복음을 전하고 선교사님의 사역을 돕고 있습니다. 2023년 9차 단기선교까지 이어온, 교회가 함께 품어온 선교지입니다.',
      mission_stat: '9차+',
      mission_stat_label: '단기선교 사역',
      mission_join: '단기선교 참여와 기도 후원은 교회 사무실로 문의해 주세요.'
    },
    transport: {
      items: [
        { title: '지하철', text: '1호선 *관악역 1번 출구*에서 도보 약 15분 (약 900m)' },
        { title: '버스', text: '*1-2번* 버스 *석수도서관* 정류장 하차\n광명역 KTX에서는 *마을버스 1-1번* 타고 석수도서관 하차' },
        { title: '자동차 · 주차', text: '관악역 · 광명역에서 차로 약 5분. 주차는 교회 사무실로 문의해 주세요.' }
      ]
    },
    newcomer: {
      steps: [
        { title: '예배 참석', text: '편하신 예배에 참석해 주세요. 안내위원이 자리를 안내해 드립니다.' },
        { title: '새가족 카드 작성', text: '예배 후 안내데스크에서 새가족 카드를 작성합니다.' },
        { title: '새가족 교육', text: '교회와 신앙의 기초를 함께 나누는 시간을 갖습니다.' },
        { title: '등록 · 소그룹 연결', text: '정식 등록 후 소그룹과 부서에 연결해 드립니다.' }
      ],
      faq: [
        { q: '예배 시간은 언제인가요?', a: '주일 1부 예배 오전 9시, 2부 예배 오전 11시, 오후 찬양 예배 오후 3시입니다. 수요 저녁 예배는 오후 7시 30분, 금요 심야 기도회는 오후 9시, 새벽 기도회는 월–금 오전 5시에 드립니다. 자세한 내용은 예배안내 페이지를 참고해 주세요.' },
        { q: '교회는 어디에 있나요?', a: '경기도 안양시 만안구 양화로 222(석수동)에 있습니다. 지하철 1호선 관악역 1번 출구에서 걸어서 약 15분이며, 버스는 1-2번을 타고 석수도서관 정류장에서 내리시면 됩니다.' },
        { q: '어느 교단 교회인가요?', a: '만석중앙교회는 대한예수교장로회(백석) 소속 교회로, 1982년 9월 12일에 설립되었습니다.' },
        { q: '처음 가면 어디로 가야 하나요?', a: '예배 시작 10분 전쯤 오시면 입구의 안내위원이 본당 자리로 안내해 드립니다.' },
        { q: '주차할 수 있나요?', a: '주차 안내는 오시는 길 페이지를 참고해 주세요.' },
        { q: '아이와 함께 가도 되나요?', a: '네, 주일학교가 운영되고 있습니다. 예배 시간은 예배안내 페이지에서 확인하실 수 있습니다.' },
        { q: '교회가 처음인데 괜찮을까요?', a: '물론입니다. 신앙이 처음이신 분도 편안하게 오실 수 있습니다.' }
      ],
      contact_text: '궁금하신 점은 교회 사무실로 편하게 연락 주세요.'
    },
    people: {
      items: [
        { name: '배현준 목사', role: '담임목사 · Senior Pastor', photo: 'assets/img/photo-pastor.jpg' },
        { name: '황영조 목사', role: '원로목사 · Emeritus Pastor', photo: '' },
        { name: '김영학 목사', role: '교육목사', photo: '' },
        { name: '허동호 강도사', role: '강도사', photo: '' }
      ],
      note: '찬양: 쉘라 찬양팀 · 임마누엘 성가대'
    },
    history: {
      items: [
        { when: '1982. 9. 12', what: '만석중앙교회 설립' },
        { when: '2019년~', what: '태국 ATC 단기선교 사역 지속' },
        { when: '2023년', what: '태국 ATC 9차 단기선교' }
      ]
    }
  };

  /* ---------------- 도우미 ---------------- */
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function $$(sel) { return Array.prototype.slice.call(document.querySelectorAll(sel)); }
  // 링크: http(s) 주소, 같은 사이트 안의 페이지 주소(예: news.html#hwabo), 전화번호만 허용
  function safeLink(u) {
    u = String(u || '').trim();
    if (/^https?:\/\//i.test(u) || /^tel:[\d+\-() ]+$/i.test(u) || /^[\w\-]+\.html(#[\w\-\/]*)?$/.test(u) || /^#[\w\-]*$/.test(u)) return u;
    return '';
  }
  // 사진: https 주소 또는 홈페이지 안의 assets/ 사진
  function safeImg(u) {
    u = String(u || '').trim();
    return (/^https:\/\//i.test(u) || /^assets\/[\w\-\/.]+$/.test(u)) ? u : '';
  }
  /* 게시 기간: start / end 는 "2026-12-20T15:00" (한국 시간). 비어 있으면 제한 없음 */
  function kst(v) {
    v = String(v || '').trim(); if (!v) return null;
    if (/^\d{4}-\d{2}-\d{2}$/.test(v)) v += 'T00:00';
    var t = Date.parse(v.slice(0, 16) + ':00+09:00');
    return isNaN(t) ? null : t;
  }
  function periodOf(o) {
    var end = o.end || (o.until ? String(o.until).slice(0, 10) + 'T23:59' : '');   // 예전 "마지막 날" 값도 인정
    return { start: kst(o.start), end: kst(end) };
  }
  // 'before' 시작 전 · 'on' 게시 중 · 'after' 기간 끝남
  function periodState(o, now) {
    var p = periodOf(o || {}); now = now || Date.now();
    if (p.start != null && now < p.start) return 'before';
    if (p.end != null && now > p.end + 59999) return 'after';
    return 'on';
  }
  var POPUP_KEY = 'manseok-popup-hide';
  var BANNER_KEY = 'manseok-banner-hide';
  function localDate() { var d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function telHref(t) { return 'tel:' + String(t || '').replace(/[^\d+]/g, ''); }
  // 메인 제목: 줄바꿈은 그대로, *별표*로 감싼 부분은 금색 강조
  function heroTitle(t) {
    return esc(t).replace(/\*([^*\n]+)\*/g, '<em>$1</em>').replace(/\n/g, '<br>');
  }
  function paras(t) {
    return String(t || '').split(/\n\s*\n/).map(function (p) { return p.trim(); }).filter(Boolean)
      .map(function (p) { return '<p>' + esc(p).replace(/\n/g, '<br>') + '</p>'; }).join('');
  }
  // 짧은 안내 글: 줄바꿈은 그대로, *별표*로 감싼 부분은 굵게
  function rich(t) { return esc(t).replace(/\*([^*\n]+)\*/g, '<b>$1</b>').replace(/\n/g, '<br>'); }
  // 한 항목의 글자 칸들을 한꺼번에 채움 (data-c="항목.칸")
  function texts(key, o, keys) { keys.forEach(function (k) { if (o[k] != null) text('[data-c="' + key + '.' + k + '"]', o[k]); }); }
  function fill(sel, html) { $$(sel).forEach(function (el) { el.innerHTML = html; }); }
  function text(sel, t) { $$(sel).forEach(function (el) { el.textContent = t; }); }

  /* ---------------- 항목별로 페이지에 채우기 ---------------- */
  var RENDER = {
    church: function (c) {
      ['address', 'address_note', 'tel', 'pastor', 'denomination'].forEach(function (k) { if (c[k] != null) text('[data-c="church.' + k + '"]', c[k]); });
      if (c.tel) $$('[data-tel]').forEach(function (a) { a.setAttribute('href', telHref(c.tel)); if (a.hasAttribute('data-tel-text')) a.textContent = c.tel; });
      ['youtube'].forEach(function (k) {
        var u = safeLink(c[k]);
        $$('[data-href="church.' + k + '"]').forEach(function (a) { if (u) { a.setAttribute('href', u); a.hidden = false; } else a.hidden = true; });
      });
    },
    banner: function (b) {
      var old = document.getElementById('site-banner'); if (old) old.parentNode.removeChild(old);
      if (!b.on || !String(b.text || '').trim() || periodState(b) !== 'on') return;
      // 방문자가 X 로 닫은 배너는 문구가 바뀔 때까지 다시 보이지 않음
      var sig = String(b.text).trim();
      try { if (localStorage.getItem(BANNER_KEY) === sig) return; } catch (e) { /* 무시 */ }
      var link = safeLink(b.link);
      var el = document.createElement('div');
      el.id = 'site-banner'; el.className = 'site-banner';
      el.innerHTML = '<div class="wrap">' + (link ? '<a href="' + esc(link) + '">' + esc(b.text) + ' <span aria-hidden="true">→</span></a>' : '<span>' + esc(b.text) + '</span>') + '</div>' +
        '<button type="button" class="site-banner-x" aria-label="배너 닫기" title="닫기">×</button>';
      el.querySelector('.site-banner-x').addEventListener('click', function () {
        try { localStorage.setItem(BANNER_KEY, sig); } catch (e) { /* 무시 */ }
        if (el.parentNode) el.parentNode.removeChild(el);
      });
      var h = document.querySelector('header');
      if (h && h.parentNode) h.parentNode.insertBefore(el, h.nextSibling);
    },
    popup: function (p) {
      var old = document.getElementById('ms-popup'); if (old) old.parentNode.removeChild(old);
      if (document.body.getAttribute('data-home') == null) return;          // 홈 화면에서만
      if (!p.on || !String(p.title || p.body || p.image || '').trim()) return;
      var today = localDate();
      if (periodState(p) !== 'on') return;                                  // 게시 기간이 아님
      var sig = [p.title, p.when, p.image].join('|');
      try { if (localStorage.getItem(POPUP_KEY) === today + '|' + sig) return; } catch (e) { /* 무시 */ }
      var img = safeImg(p.image), link = safeLink(p.link);
      var el = document.createElement('div');
      el.id = 'ms-popup'; el.className = 'ms-popup';
      el.innerHTML = '<div class="ms-pop" role="dialog" aria-modal="true" aria-labelledby="ms-pop-t">' +
        '<button type="button" class="ms-pop-x" aria-label="닫기">×</button>' +
        (img ? '<img src="' + esc(img) + '" alt="">' : '') +
        '<div class="ms-pop-body">' +
          (p.tag ? '<span class="tag">' + esc(p.tag) + '</span>' : '') +
          '<h2 class="serif" id="ms-pop-t">' + esc(p.title) + '</h2>' +
          (p.when ? '<p class="ms-pop-when">' + esc(p.when) + '</p>' : '') +
          (p.body ? '<p class="ms-pop-text">' + esc(p.body).replace(/\n/g, '<br>') + '</p>' : '') +
          (link ? '<a class="btn btn-gold btn-sm" href="' + esc(link) + '">' + esc(p.link_text || '자세히 보기') + ' →</a>' : '') +
        '</div>' +
        '<div class="ms-pop-foot"><label><input type="checkbox" class="ms-pop-today"> 오늘 하루 보지 않기</label>' +
        '<button type="button" class="ms-pop-close">닫기</button></div></div>';
      function close() {
        if (el.querySelector('.ms-pop-today').checked) { try { localStorage.setItem(POPUP_KEY, today + '|' + sig); } catch (e) { /* 무시 */ } }
        if (el.parentNode) el.parentNode.removeChild(el);
        document.removeEventListener('keydown', onKey);
      }
      function onKey(e) { if (e.key === 'Escape') close(); }
      el.addEventListener('click', function (e) { if (e.target === el || e.target.closest('.ms-pop-x, .ms-pop-close')) close(); });
      document.addEventListener('keydown', onKey);
      document.body.appendChild(el);
      var cb = el.querySelector('.ms-pop-close'); if (cb) cb.focus();
    },
    hero: function (h) {
      if (h.eyebrow != null) text('[data-c="hero.eyebrow"]', h.eyebrow);
      if (h.title != null) fill('[data-c="hero.title"]', heroTitle(h.title));
      if (h.lead != null) text('[data-c="hero.lead"]', h.lead);
      var img = safeImg(h.image);
      $$('.hero.has-bg').forEach(function (el) {
        if (img) el.style.setProperty('--hero-img', 'url("' + img.replace(/"/g, '%22') + '")');
        else el.style.removeProperty('--hero-img');
      });
    },
    worship: function (w) {
      var sun = w.sunday || [], wk = w.weekday || [], ng = w.nextgen || [];
      fill('[data-w="home"]', sun.concat(wk).filter(function (r) { return r.home; }).map(function (r) {
        return '<li><b>' + esc(r.name) + '</b><span>' + esc(r.time) + '</span></li>';
      }).join(''));
      function card(title, rows, val) {
        return '<div class="w-card"><h3>' + title + '</h3>' + rows.map(function (r) {
          return '<div class="w-row"><span>' + esc(r.name) + '</span><span>' + esc(val(r)) + '</span></div>';
        }).join('') + '</div>';
      }
      fill('[data-w="grid"]', card('주일 예배', sun, function (r) { return r.time; }) + card('주중 예배', wk, function (r) { return r.time; }) +
        card('다음세대 예배', ng, function (r) { return r.time; }));
      function table(head, rows, cols) {
        return '<table class="sched"><tr>' + head.map(function (h) { return '<th>' + h + '</th>'; }).join('') + '</tr>' +
          rows.map(function (r) { return '<tr>' + cols.map(function (c) { return '<td>' + esc(r[c]) + '</td>'; }).join('') + '</tr>'; }).join('') + '</table>';
      }
      fill('[data-w="sunday"]', table(['예배', '시간', '안내'], sun, ['name', 'time', 'note']));
      fill('[data-w="weekday"]', table(['예배', '시간', '안내'], wk, ['name', 'time', 'note']));
      fill('[data-w="nextgen"]', table(['부서', '대상', '시간'], ng, ['name', 'target', 'time']));
    },
    pastor: function (p) {
      var img = safeImg(p.photo);
      if (img) $$('[data-p="photo"]').forEach(function (el) { el.setAttribute('src', img); });
      if (p.verse != null) fill('[data-p="verse"]', p.verse ? '“' + esc(p.verse) + '”' + (p.verse_ref ? ' <span class="vref">(' + esc(p.verse_ref) + ')</span>' : '') : '');
      if (p.body != null) fill('[data-p="body"]', paras(p.body));
    },
    home_news: function (n) {
      fill('[data-list="home_news"]', (n.items || []).map(function (it) {
        var link = safeLink(it.link), tag = link ? 'a' : 'div';
        return '<' + tag + ' class="n-card"' + (link ? ' href="' + esc(link) + '"' : '') + '>' +
          (it.tag ? '<span class="tag">' + esc(it.tag) + '</span>' : '') + '<h3>' + esc(it.title) + '</h3>' +
          (it.text ? '<p>' + esc(it.text) + '</p>' : '') + (it.date ? '<time>' + esc(it.date) + '</time>' : '') + '</' + tag + '>';
      }).join(''));
    },
    people: function (p) {
      fill('[data-list="people"]', (p.items || []).map(function (it) {
        var img = safeImg(it.photo);
        return '<div class="person"><div class="ph' + (img ? ' photo' : '') + '">' + (img ? '<img src="' + esc(img) + '" alt="" loading="lazy" style="object-position:center 15%">' : '') + '</div>' +
          '<b>' + esc(it.name) + '</b><span>' + esc(it.role) + '</span></div>';
      }).join(''));
      if (p.note != null) text('[data-c="people.note"]', p.note);
    },
    vision: function (v) {
      texts('vision', v, ['motto', 'motto_sub', 'vision_title', 'vision_text', 'dreams_title']);
      fill('[data-list="vision.dreams"]', (v.dreams || []).map(function (it) {
        return '<div><h3>' + esc(it.title) + '</h3><p>' + rich(it.text) + '</p></div>';
      }).join(''));
    },
    growth: function (g) {
      texts('growth', g, ['lead']);
      fill('[data-list="growth.steps"]', (g.steps || []).map(function (it) {
        return '<div><h3>' + esc(it.name) + '</h3>' + (it.desc ? '<p>' + esc(it.desc) + '</p>' : '') + (it.detail ? '<p>' + esc(it.detail) + '</p>' : '') + '</div>';
      }).join(''));
      fill('[data-list="growth.extras"]', (g.extras || []).map(function (it) {
        return '<div><p><b style="color:var(--green)">' + esc(it.name) + '</b><br>' + esc(it.desc) + '</p></div>';
      }).join(''));
    },
    ministry: function (m) {
      texts('ministry', m, ['sunday_school', 'youth', 'young_adult', 'praise', 'groups_lead', 'mission_title', 'mission_text', 'mission_stat', 'mission_stat_label', 'mission_join']);
    },
    transport: function (t) {
      fill('[data-list="transport"]', (t.items || []).map(function (it) {
        return '<div class="card"><h3>' + esc(it.title) + '</h3><p>' + rich(it.text) + '</p></div>';
      }).join(''));
    },
    newcomer: function (n) {
      texts('newcomer', n, ['contact_text']);
      fill('[data-list="newcomer.steps"]', (n.steps || []).map(function (it) {
        return '<div class="card"><h3>' + esc(it.title) + '</h3><p>' + rich(it.text) + '</p></div>';
      }).join(''));
      var faq = (n.faq || []).filter(function (it) { return it.q && it.a; });
      fill('[data-list="newcomer.faq"]', faq.map(function (it) {
        return '<details><summary>' + esc(it.q) + '</summary><p>' + rich(it.a) + '</p></details>';
      }).join(''));
      // 검색용 질문·답변 정보도 같은 내용으로 맞춤
      if (document.querySelector('[data-list="newcomer.faq"]')) $$('script[type="application/ld+json"]').forEach(function (s) {
        if (s.textContent.indexOf('"FAQPage"') < 0) return;
        s.textContent = JSON.stringify({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: faq.map(function (it) {
          return { '@type': 'Question', name: it.q, acceptedAnswer: { '@type': 'Answer', text: String(it.a).replace(/\*/g, '') } };
        }) });
      });
    },
    history: function (h) {
      fill('[data-list="history"]', (h.items || []).map(function (it) {
        return '<li><b>' + esc(it.when) + '</b><span>' + esc(it.what) + '</span></li>';
      }).join(''));
    }
  };

  function apply(settings) {
    Object.keys(settings || {}).forEach(function (k) {
      if (k === 'popup' || !RENDER[k] || !settings[k] || typeof settings[k] !== 'object') return;
      try {
        RENDER[k](settings[k]);
        // 관리자가 고친 항목은 "확인 필요" 표시를 지움
        $$('[data-todo="' + k + '"]').forEach(function (el) { el.parentNode.removeChild(el); });
      } catch (e) { if (global.console) console.warn('내용 표시 오류:', k, e); }
    });
  }

  /* ---------------- 설교말씀 게시판 최신 글 ---------------- */
  function ytId(url) {
    var m = String(url || '').match(/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|live\/|shorts\/)|youtu\.be\/)([\w-]{11})/);
    return m ? m[1] : null;
  }
  function ymd(iso) { var d = new Date(iso); return isNaN(d) ? '' : d.getFullYear() + '.' + ('0' + (d.getMonth() + 1)).slice(-2) + '.' + ('0' + d.getDate()).slice(-2); }
  function sermons() {
    var list = document.querySelector('[data-sermon="list"]');
    if (!list || !hasDb()) return;
    var q = 'posts?select=id,title,meta,created_at,author_name,boards!inner(slug)&boards.slug=eq.sermon&deleted_at=is.null&order=created_at.desc&limit=' + (Math.min(12, +list.getAttribute('data-limit') || 3)) + '';
    get(q).then(function (rows) {
      if (!rows || !rows.length) return;
      list.innerHTML = rows.map(function (p) {
        var m = p.meta || {};
        var sub = [m.scripture, m.preacher, m.date ? m.date.replace(/-/g, '.') : ymd(p.created_at)].filter(Boolean).map(esc).join(' · ');
        return '<li><a href="board.html#sermon/' + p.id + '"><b>' + esc(p.title) + '</b><span>' + sub + '</span></a></li>';
      }).join('');
      var vid = null;
      rows.some(function (p) { vid = ytId(p.meta && p.meta.video_url); return !!vid; });
      var box = document.querySelector('[data-sermon="video"]');
      if (vid && box) {
        box.classList.add('has-video');
        box.innerHTML = '<iframe src="https://www.youtube-nocookie.com/embed/' + vid + '" title="최신 설교 영상" loading="lazy" allow="accelerometer; encrypted-media; gyroscope; picture-in-picture" allowfullscreen></iframe>';
      }
    }).catch(function () { /* 게시판을 못 읽으면 기본 안내를 그대로 둠 */ });
  }

  /* ---------------- 게시판 최신 글 목록 (예: 교회소식의 공지 · 주보) ---------------- */
  function postLists() {
    if (!hasDb()) return;
    $$('[data-posts]').forEach(function (ul) {
      var slugs = String(ul.getAttribute('data-posts') || '').split(',').map(function (s) { return s.trim(); }).filter(function (s) { return /^[a-z0-9_-]+$/.test(s); });
      if (!slugs.length) return;
      var n = Math.min(20, +ul.getAttribute('data-limit') || 6);
      get('posts?select=id,title,created_at,boards!inner(slug,name)&boards.slug=in.(' + slugs.join(',') + ')&deleted_at=is.null&order=created_at.desc&limit=' + n).then(function (rows) {
        if (!rows || !rows.length) return;
        ul.innerHTML = rows.map(function (p) {
          var b = p.boards || {};
          return '<li><a class="t" href="board.html#' + esc(b.slug) + '/' + p.id + '"><span class="badge">' + esc(b.name) + '</span><b>' + esc(p.title) + '</b></a><time>' + ymd(p.created_at) + '</time></li>';
        }).join('');
      }).catch(function () { /* 못 읽으면 기본 안내 유지 */ });
    });
  }

  /* ---------------- DB 읽기 ---------------- */
  function hasDb() { return !!(CFG.supabaseUrl && CFG.supabaseAnonKey); }
  function get(path) {
    return fetch(CFG.supabaseUrl + '/rest/v1/' + path, {
      headers: { apikey: CFG.supabaseAnonKey, Authorization: 'Bearer ' + CFG.supabaseAnonKey }
    }).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); });
  }
  function readCache() { try { return JSON.parse(localStorage.getItem(CACHE) || 'null'); } catch (e) { return null; } }
  function writeCache(s) { try { localStorage.setItem(CACHE, JSON.stringify(s)); } catch (e) { /* 저장 공간 없음 */ } }
  function toMap(rows) { var m = {}; (rows || []).forEach(function (r) { m[r.key] = r.value; }); return m; }

  function load() {
    if (!hasDb()) {
      // 데모 모드: 관리자 화면에서 저장한 값(이 브라우저)만 반영
      apply(readCache());
      return Promise.resolve(readCache() || {});
    }
    return get('site_settings?select=key,value').then(function (rows) {
      var s = toMap(rows);
      writeCache(s);
      return s;
    });
  }

  function start() {
    var cached = readCache();
    if (cached) apply(cached);
    // 띠 배너: 저장된 적 없으면 기본 배너 (게시 기간 안에서만)
    function banner(s) {
      var b = s && s.banner && typeof s.banner === 'object' ? s.banner : DEFAULTS.banner;
      try { RENDER.banner(b); } catch (e) { if (global.console) console.warn('배너 표시 오류:', e); }
    }
    banner(cached);
    // 팝업은 최신 내용을 받은 뒤 한 번만 띄움 (저장된 적 없으면 기본 팝업)
    function popup(s) {
      var p = s && s.popup && typeof s.popup === 'object' ? s.popup : DEFAULTS.popup;
      try { RENDER.popup(p); } catch (e) { if (global.console) console.warn('팝업 표시 오류:', e); }
    }
    if (hasDb()) load().then(function (s) { apply(s); banner(s); popup(s); }).catch(function () { popup(cached); });
    else popup(cached);
    sermons();
    postLists();
  }

  global.MSContent = {
    DEFAULTS: DEFAULTS,
    CACHE: CACHE,
    apply: apply,
    load: load,
    readCache: readCache,
    writeCache: writeCache,
    esc: esc,
    safeLink: safeLink,
    safeImg: safeImg,
    periodState: periodState,
    kst: kst
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})(window);
