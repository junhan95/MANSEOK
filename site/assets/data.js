/*
 * 만석중앙교회 게시판 데이터 계층
 *  - config.js 에 Supabase 주소/키가 있으면 실제 DB(Supabase) 사용
 *  - 비어 있으면 데모 모드: 브라우저 localStorage 에 저장 (테스트용)
 * 화면 코드(board.js)는 두 모드를 구분하지 않고 같은 함수를 호출합니다.
 * 실제 권한 검사는 DB(RLS)가 하며, 여기의 권한 함수는 화면 표시용입니다.
 */
(function (global) {
  'use strict';

  var CFG = global.MANSEOK_CONFIG || {};
  var CONFIGURED = !!(CFG.supabaseUrl && CFG.supabaseAnonKey);
  var SB_CDN = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.js';
  // 위 파일의 지문(sha384). 파일이 한 글자라도 바뀌면 브라우저가 실행을 거부함. 버전을 올릴 때 함께 바꿔야 함
  var SB_SRI = 'sha384-0w2KAL2YHP6wKOkUDzkCDGgVvfmHnj02DHeQ6XcHOgTfFsGyonKOpShMH1x6nk9o';
  var BUCKET = 'board-files';

  // associate = 가입은 마쳤지만 교역자 승인 전 (열람만 가능) · member = 교역자가 승인한 정회원 (글쓰기 가능)
  var ROLES = { admin: '관리자', staff: '교역자', member: '정회원', associate: '승인 대기', pending: '가입 정보 입력 전', blocked: '이용 제한' };
  var TITLES = ['담임목사', '목사', '강도사', '전도사', '장로', '권사', '안수집사', '집사', '성도', '청년', '학생', '교사'];
  var PROVIDERS = { google: '구글', kakao: '카카오', 'custom:naver': '네이버', email: '아이디' };
  var MAX_UPLOAD = 50 * 1024 * 1024;   // 파일당 50MB (Supabase 무료 요금제 최대)
  var LEVELS = {
    read:  { public: '전체 공개', member: '회원 전용', group: '기관 회원 전용' },
    write: { staff: '교역자', group: '기관 회원(정회원)', member: '정회원' }
  };
  var CATEGORIES = [
    { key: 'worship',   name: '예배 · 찬양' },
    { key: 'community', name: '성도 소통' },
    { key: 'news',      name: '공지 · 주보' },
    { key: 'group',     name: '기관별 게시판' }
  ];
  var SERVICES = ['주일 1부 예배', '주일 2부 예배', '주일 오후 예배', '수요 예배', '금요 기도회', '새벽 기도회', '특별 예배'];

  /* ---------------- 권한 (화면 표시용, DB 의 RLS 와 같은 규칙) ---------------- */
  var P = {
    isAdmin:  function (u) { return !!u && u.role === 'admin'; },
    isStaff:  function (u) { return !!u && (u.role === 'admin' || u.role === 'staff'); },
    isMember: function (u) { return !!u && (u.role === 'admin' || u.role === 'staff' || u.role === 'member'); },
    // 열람 가능: 정회원 + 승인 대기 회원
    isReader: function (u) { return P.isMember(u) || (!!u && u.role === 'associate'); },
    needsApproval: function (u) { return !!u && u.role === 'associate'; },
    inGroup:  function (u, gid) { return !!u && !!gid && (u.groups || []).some(function (g) { return g.group_id === gid && g.status !== 'requested'; }); },
    isLeader: function (u, gid) { return !!u && !!gid && (u.groups || []).some(function (g) { return g.group_id === gid && g.role === 'leader' && g.status !== 'requested'; }); },
    needsSignup: function (u) { return !!u && !u.onboarded && u.role !== 'blocked'; },
    canRead: function (u, b) {
      if (b.read_level === 'public') return true;
      if (b.read_level === 'member') return P.isReader(u);
      return P.isStaff(u) || (P.isReader(u) && P.inGroup(u, b.group_id));
    },
    canWrite: function (u, b) {
      if (b.write_level === 'staff') return P.isStaff(u);
      if (b.write_level === 'member') return P.isMember(u);
      return P.isStaff(u) || (P.isMember(u) && P.inGroup(u, b.group_id));
    },
    canModerate: function (u, b) { return P.isStaff(u) || (P.isMember(u) && P.isLeader(u, b.group_id)); },
    canEditPost: function (u, b, p) { return !!u && (p.author_id === u.id || P.canModerate(u, b)); },
    canComment:  function (u, b) { return b.comment_enabled && P.isMember(u) && P.canRead(u, b); }
  };

  function cleanSearch(q) { return String(q || '').replace(/[,()%_*\\]/g, ' ').trim().slice(0, 50); }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  /* ---------------- 초기 데이터 (db/schema.sql 의 8번과 동일) ---------------- */
  var SEED_GROUPS = [
    { id: 1,  slug: 'choir',    name: '성가대',              description: '주일 예배 찬양으로 섬기는 성가대', sort: 1 },
    { id: 2,  slug: 'praise',   name: '찬양팀',              description: '예배 찬양 인도', sort: 2 },
    { id: 3,  slug: 'council',  name: '제직회',              description: '교회 제직 모임', sort: 3, self_join: false },
    { id: 4,  slug: 'kwonsa',   name: '권사회',              description: '권사 모임', sort: 4 },
    { id: 5,  slug: 'men1',     name: '제1남전도회',         description: '남전도회', sort: 5 },
    { id: 6,  slug: 'men2',     name: '제2남전도회',         description: '남전도회', sort: 6 },
    { id: 7,  slug: 'caleb',    name: '제3남전도회(갈렙)',   description: '남전도회', sort: 7 },
    { id: 8,  slug: 'esther',   name: '에스더회',            description: '여전도회', sort: 8 },
    { id: 9,  slug: 'hannah',   name: '한나회',              description: '여전도회', sort: 9 },
    { id: 10, slug: 'maria',    name: '마리아회',            description: '여전도회', sort: 10 },
    { id: 11, slug: 'jochebed', name: '요게벳회',            description: '여전도회', sort: 11 },
    { id: 12, slug: 'daniel',   name: '다니엘 청년부',       description: '대학생 · 청년', sort: 12 },
    { id: 13, slug: 'youth',    name: '학생회',              description: '중 · 고등학생', sort: 13, self_join: false },
    { id: 14, slug: 'teachers', name: '주일학교·학생회 교사', description: '교사 모임', sort: 14, self_join: false }
  ];
  function B(id, slug, name, description, category, kind, group_id, read_level, write_level, comment_enabled) {
    return { id: id, slug: slug, name: name, description: description, category: category, kind: kind,
      group_id: group_id, read_level: read_level, write_level: write_level, comment_enabled: comment_enabled, sort: id };
  }
  var SEED_BOARDS = [
    B(1,  'notice',     '공지사항',      '교회 공지와 행사 안내',             'news',      'notice',   null, 'public', 'staff',  false),
    B(2,  'bulletin',   '주보',          '매주 주보 (PDF · 이미지)',          'news',      'bulletin', null, 'public', 'staff',  false),
    B(3,  'sermon',     '설교말씀',      '주일 · 수요 설교 영상과 말씀 요약',  'worship',   'sermon',   null, 'public', 'staff',  true),
    B(4,  'choir',      '성가대 찬양',   '성가대 찬양 영상과 연습 안내',       'worship',   'choir',    1,    'public', 'group',  true),
    B(5,  'free',       '자유게시판',    '성도 간 자유로운 나눔',             'community', 'general',  null, 'public', 'member', true),
    B(6,  'prayer',     '기도제목',      '함께 기도할 제목 (성도 전용)',       'community', 'general',  null, 'member', 'member', true),
    B(7,  'g-council',  '제직회',        '제직회 공지 (제직 전용)',            'group',     'general',  3,    'group',  'group',  true),
    B(8,  'g-kwonsa',   '권사회',        '권사회 소식과 나눔',                'group',     'general',  4,    'member', 'group',  true),
    B(9,  'g-men1',     '제1남전도회',   '제1남전도회 소식과 나눔',           'group',     'general',  5,    'member', 'group',  true),
    B(10, 'g-men2',     '제2남전도회',   '제2남전도회 소식과 나눔',           'group',     'general',  6,    'member', 'group',  true),
    B(11, 'g-caleb',    '제3남전도회(갈렙)', '갈렙 남전도회 소식과 나눔',      'group',     'general',  7,    'member', 'group',  true),
    B(12, 'g-esther',   '에스더회',      '에스더회 소식과 나눔',              'group',     'general',  8,    'member', 'group',  true),
    B(13, 'g-hannah',   '한나회',        '한나회 소식과 나눔',                'group',     'general',  9,    'member', 'group',  true),
    B(14, 'g-maria',    '마리아회',      '마리아회 소식과 나눔',              'group',     'general',  10,   'member', 'group',  true),
    B(15, 'g-jochebed', '요게벳회',      '요게벳회 소식과 나눔',              'group',     'general',  11,   'member', 'group',  true),
    B(16, 'g-daniel',   '다니엘 청년부', '청년부 소식과 나눔',                'group',     'general',  12,   'member', 'group',  true),
    B(17, 'g-youth',    '학생회',        '학생회 전용 (회원만 열람)',          'group',     'general',  13,   'group',  'group',  true),
    B(18, 'g-teachers', '주일학교·학생회 교사', '교사 공지 · 공과 자료 (교사 전용)', 'group', 'general', 14, 'group',  'group',  true),
    B(19, 'g-praise',   '찬양팀',        '찬양팀 콘티 · 연습 일정',            'group',     'general',  2,    'member', 'group',  true)
  ];

  /* ====================================================================
   * 데모 모드 (localStorage)
   * ==================================================================== */
  var mem = {};
  function sget(k) { try { return global.localStorage.getItem(k); } catch (e) { return Object.prototype.hasOwnProperty.call(mem, k) ? mem[k] : null; } }
  function sset(k, v) { try { global.localStorage.setItem(k, v); } catch (e) { mem[k] = v; } }

  var DKEY = 'manseok-demo-db-v4', UKEY = 'manseok-demo-user';
  var DEMO_USERS = {
    guest:   { label: '비회원 (로그인 안 함)' },
    pending: { id: 'u-pending', name: '정새가족', title: '',     role: 'pending', label: '정새가족 · 소셜 로그인 직후 (가입 정보 입력 전)' },
    newbie:  { id: 'u-newbie',  name: '최가입',   title: '성도', role: 'associate', label: '최가입 성도 · 가입 완료, 교역자 승인 대기 (열람만)' },
    member:  { id: 'u-member',  name: '김성도',   title: '집사', role: 'member',  label: '김성도 집사 · 정회원' },
    young:   { id: 'u-young',   name: '이청년',   title: '청년', role: 'member',  label: '이청년 · 다니엘 청년부 회원' },
    choir:   { id: 'u-choir',   name: '박찬양',   title: '권사', role: 'member',  label: '박찬양 권사 · 성가대 리더' },
    staff:   { id: 'u-staff',   name: '교역자',   title: '전도사', role: 'staff', label: '교역자 · 글쓰기·관리' },
    admin:   { id: 'u-admin',   name: '관리자',   title: '',     role: 'admin',   label: '관리자 · 전체 권한' }
  };

  function demoSeed() {
    var profiles = Object.keys(DEMO_USERS).filter(function (k) { return DEMO_USERS[k].id; }).map(function (k) {
      var d = DEMO_USERS[k];
      return { id: d.id, name: d.name, title: d.title, email: k + '@demo.local', provider: k === 'young' ? 'kakao' : 'google',
        role: d.role, onboarded: d.role !== 'pending', created_at: '2026-11-01T00:00:00Z' };
    });
    var gm = [
      { group_id: 12, user_id: 'u-young', role: 'member', status: 'active' },
      { group_id: 1, user_id: 'u-choir', role: 'leader', status: 'active' },
      { group_id: 3, user_id: 'u-member', role: 'member', status: 'requested' }
    ];
    var seq = 0;
    function post(board_id, author, title, body, meta, date, extra) {
      seq += 1;
      var a = DEMO_USERS[author];
      return Object.assign({ id: seq, board_id: board_id, author_id: a.id, author_name: (a.name + ' ' + (a.title || '')).trim(), title: title, body: body,
        meta: meta || {}, is_pinned: false, view_count: Math.floor(Math.random() * 60) + 3, comment_count: 0,
        created_at: date + 'T10:00:00+09:00', updated_at: date + 'T10:00:00+09:00', deleted_at: null }, extra || {});
    }
    var posts = [
      post(1, 'staff', '성탄 축하 예배 안내', '12월 25일(금) 오전 11시 성탄 축하 예배를 드립니다.\n예배 후 온 성도가 함께하는 애찬이 있습니다.', {}, '2026-12-08', { is_pinned: true }),
      post(1, 'staff', '송구영신 예배 안내', '12월 31일(목) 밤 11시, 한 해를 감사로 마무리하는 송구영신 예배를 드립니다.', {}, '2026-12-01'),
      post(2, 'staff', '12월 둘째 주 주보', '이번 주 주보입니다. (실제 운영 시 PDF 파일이 첨부됩니다)', { date: '2026-12-06' }, '2026-12-06'),
      post(3, 'staff', '수고하고 무거운 짐 진 자들아', '예수님은 지친 우리를 부르십니다. 주님의 멍에를 메고 배울 때 참된 쉼을 얻습니다.\n\n(설교 요약 예시 — 실제 운영 시 교역자가 작성합니다)',
        { date: '2026-12-06', service: '주일 2부 예배', preacher: '배현준 목사', scripture: '마태복음 11:28-30', video_url: '' }, '2026-12-06'),
      post(3, 'staff', '빛과 소금의 삶', '세상 속에서 맛을 내고 빛을 비추는 그리스도인의 삶에 대한 말씀입니다.',
        { date: '2026-11-29', service: '주일 2부 예배', preacher: '배현준 목사', scripture: '마태복음 5:13-16', video_url: '' }, '2026-11-29'),
      post(3, 'staff', '감사로 드리는 예배', '추수감사주일, 받은 은혜를 세어 보며 감사로 예배합니다.',
        { date: '2026-11-15', service: '주일 2부 예배', preacher: '배현준 목사', scripture: '시편 100:1-5', video_url: '' }, '2026-11-15'),
      post(4, 'choir', '12월 6일 주일 2부 찬양', '이번 주 성가대 찬양 영상입니다. 함께 은혜 나눠요.',
        { date: '2026-12-06', team: '성가대', song: '찬양곡 제목', video_url: '' }, '2026-12-06'),
      post(4, 'choir', '성탄 칸타타 연습 일정 안내', '12월 매주 토요일 오후 3시, 본당에서 칸타타 연습이 있습니다.',
        { date: '2026-12-01', team: '성가대', song: '성탄 칸타타', video_url: '' }, '2026-12-01', { is_pinned: true }),
      post(5, 'member', '새벽기도 함께 하실 분 계신가요?', '12월 한 달 새벽기도에 함께 도전해요!', {}, '2026-12-05'),
      post(5, 'young', '청년부 김장 봉사 후기', '지난 토요일 지역 어르신들께 김장 나눔을 했습니다. 함께해 주신 분들 감사합니다.', {}, '2026-11-30'),
      post(6, 'member', '어머니 수술을 위해 기도 부탁드립니다', '다음 주 화요일 수술이 잘 진행되도록 기도해 주세요.', {}, '2026-12-03'),
      post(9, 'staff', '제1남전도회 2월 헌신예배 준비 모임', '2월 28일 헌신예배를 위해 1월 셋째 주일 오후 준비 모임이 있습니다.', {}, '2026-12-02'),
      post(16, 'young', '다니엘 청년부 연말 수련회 신청', '12월 28–29일 연말 수련회 신청을 받습니다.', {}, '2026-12-04'),
      post(17, 'staff', '학생회 기말고사 기도회', '시험 기간 학생들을 위한 기도회가 있습니다. (학생회 회원 전용 게시판 예시)', {}, '2026-12-02'),
      post(1, 'staff', '2027년 각 기관 헌신예배 순서', '매월 넷째 주일 각 기관 헌신예배가 있습니다.\n\n1월 24일 제직회 / 2월 28일 제1남전도회 / 3월 28일 에스더회 / 4월 25일 제2남전도회 / 5월 23일 한나회 / 6월 27일 제3남전도회(갈렙) / 7월 25일 마리아회 / 8월 22일 주일학교·학생회 교사 / 9월 26일 요게벳회 / 10월 24일 다니엘 청년부 / 11월 28일 권사회 / 12월 미정', {}, '2026-12-08', { is_pinned: true }),
      post(1, 'staff', '2027년 교회 청소 담당기관', '1월 권사회 / 2월 제1남전도회 / 3월 한나 / 4월 마리아 / 5월 에스더 / 6월 제2남전도회 / 7월 한나 / 8월 마리아 / 9월 요게벳·갈렙 / 10월 한나 / 11월 마리아 / 12월 요게벳·갈렙\n토·주일 분리수거: 다니엘 청년부 / 식당 청결: 식사 담당 구역\n\n각 기관장님은 담당 기간을 숙지하시고 회원들에게 미리 공지해 주시기 바랍니다.', {}, '2026-12-08')
    ];
    var comments = [
      { id: 1, post_id: 9, author_id: 'u-young', author_name: '이청년', body: '저 할게요! 같이 해요.', created_at: '2026-12-05T12:00:00+09:00', deleted_at: null },
      { id: 2, post_id: 11, author_id: 'u-staff', author_name: '교역자', body: '함께 기도하겠습니다.', created_at: '2026-12-03T13:00:00+09:00', deleted_at: null }
    ];
    posts.forEach(function (p) { p.comment_count = comments.filter(function (c) { return c.post_id === p.id; }).length; });
    return { groups: clone(SEED_GROUPS), boards: clone(SEED_BOARDS), profiles: profiles, group_members: gm,
      posts: posts, comments: comments, seq: { post: seq, comment: comments.length } };
  }

  function dload() {
    var raw = sget(DKEY);
    if (raw) { try { return JSON.parse(raw); } catch (e) { /* 손상 시 초기화 */ } }
    var db = demoSeed(); dsave(db); return db;
  }
  function dsave(db) { sset(DKEY, JSON.stringify(db)); }
  function demoKey() { var k = sget(UKEY); return DEMO_USERS[k] ? k : 'guest'; }
  function demoUser(db) {
    var d = DEMO_USERS[demoKey()];
    if (!d.id) return null;
    var prof = db.profiles.filter(function (p) { return p.id === d.id; })[0] || d;
    return { id: d.id, email: prof.email, name: prof.name, title: prof.title || '', role: prof.role,
      onboarded: !!prof.onboarded, provider: prof.provider || '',
      groups: db.group_members.filter(function (m) { return m.user_id === d.id; }).map(function (m) { return { group_id: m.group_id, role: m.role, status: m.status || 'active' }; }) };
  }
  function fail(msg) { return Promise.reject(new Error(msg)); }
  function boardOf(db, id) { return db.boards.filter(function (b) { return b.id === id; })[0]; }
  function postOf(db, id) { return db.posts.filter(function (p) { return p.id === id && !p.deleted_at; })[0]; }
  function dispName(u) { return ((u.name || '') + ' ' + (u.title || '')).trim(); }
  function checkSignup(name, title, groups) {
    name = String(name || '').trim(); title = String(title || '').trim();
    if (name.length < 2 || name.length > 30) return '성명을 2~30자로 입력해 주세요.';
    if (!title || title.length > 20) return '직함을 선택해 주세요.';
    if ((groups || []).length > 20) return '소속은 20개까지 고를 수 있습니다.';
    return '';
  }

  var Demo = {
    mode: 'demo',
    ready: function () { return Promise.resolve(); },
    demoKey: demoKey,
    demoUsers: DEMO_USERS,
    setDemoUser: function (k) { sset(UKEY, k); return Promise.resolve(); },
    resetDemo: function () { dsave(demoSeed()); return Promise.resolve(); },
    getSession: function () { return Promise.resolve(demoUser(dload())); },
    signInWith: function () { return fail('데모 모드에서는 소셜 로그인이 동작하지 않습니다. 아래 데모 사용자를 골라 주세요.'); },
    completeSignup: function (name, title, groups) {
      var db = dload(), u = demoUser(db), bad = checkSignup(name, title, groups);
      if (!u) return fail('로그인이 필요합니다.');
      if (bad) return fail(bad);
      db.profiles.forEach(function (p) {
        if (p.id !== u.id) return;
        p.name = String(name).trim(); p.title = String(title).trim(); p.onboarded = true;
        if (p.role === 'pending') p.role = 'associate';
      });
      db.group_members = db.group_members.filter(function (m) { return !(m.user_id === u.id && m.role === 'member' && groups.indexOf(m.group_id) < 0); });
      groups.forEach(function (gid) {
        if (db.group_members.some(function (m) { return m.user_id === u.id && m.group_id === gid; })) return;
        var g = db.groups.filter(function (x) { return x.id === gid; })[0]; if (!g) return;
        db.group_members.push({ group_id: gid, user_id: u.id, role: 'member', status: g.self_join === false ? 'requested' : 'active' });
      });
      dsave(db); return Promise.resolve();
    },
    signOut: function () { sset(UKEY, 'guest'); return Promise.resolve(); },
    signInPassword: function () { return fail('데모 모드에서는 아이디 로그인이 동작하지 않습니다. 위의 "사용자 전환"에서 관리자를 골라 주세요.'); },
    // 홈페이지 내용: 데모 모드에서는 이 브라우저에만 저장 (content.js 의 저장값과 같은 곳)
    getSettings: function () {
      var c = (global.MSContent && global.MSContent.readCache()) || {};
      return Promise.resolve(Object.keys(c).map(function (k) { return { key: k, value: c[k], updated_at: null }; }));
    },
    saveSetting: function (key, value) {
      if (!global.MSContent) return fail('content.js 가 없습니다.');
      var c = global.MSContent.readCache() || {};
      if (value == null) delete c[key]; else c[key] = value;
      global.MSContent.writeCache(c);
      return Promise.resolve();
    },
    uploadSiteImage: function () { return fail('데모 모드에서는 사진을 올릴 수 없습니다. 사진 주소(https://…)를 직접 넣어 주세요.'); },

    listGroups: function () { return Promise.resolve(clone(dload().groups)); },
    listBoards: function () { return Promise.resolve(clone(dload().boards).sort(function (a, b) { return a.sort - b.sort; })); },

    listPosts: function (b, o) {
      var db = dload(), u = demoUser(db);
      if (!P.canRead(u, b)) return fail('읽기 권한이 없습니다.');
      var rows = db.posts.filter(function (p) { return p.board_id === b.id && !p.deleted_at; });
      var q = cleanSearch(o.q).toLowerCase();
      if (q) rows = rows.filter(function (p) { return (p.title + ' ' + p.body).toLowerCase().indexOf(q) >= 0; });
      rows.sort(function (a, c) { return (c.is_pinned - a.is_pinned) || (c.created_at > a.created_at ? 1 : c.created_at < a.created_at ? -1 : c.id - a.id); });
      var from = (o.page - 1) * o.size;
      return Promise.resolve({ rows: clone(rows.slice(from, from + o.size)), total: rows.length });
    },
    getPost: function (id) {
      var db = dload(), u = demoUser(db), p = postOf(db, id);
      if (!p) return Promise.resolve(null);
      if (!P.canRead(u, boardOf(db, p.board_id))) return fail('읽기 권한이 없습니다.');
      var c = clone(p); c.files = []; return Promise.resolve(c);
    },
    createPost: function (b, data) {
      var db = dload(), u = demoUser(db);
      if (!P.canWrite(u, b)) return fail('이 게시판에 글을 쓸 권한이 없습니다.');
      db.seq.post += 1;
      var t = new Date().toISOString();
      db.posts.push({ id: db.seq.post, board_id: b.id, author_id: u.id, author_name: dispName(u), title: data.title, body: data.body,
        meta: data.meta || {}, is_pinned: !!data.is_pinned && P.canModerate(u, b), view_count: 0, comment_count: 0,
        created_at: t, updated_at: t, deleted_at: null });
      dsave(db); return Promise.resolve(db.seq.post);
    },
    updatePost: function (id, data) {
      var db = dload(), u = demoUser(db), p = postOf(db, id);
      if (!p) return fail('글을 찾을 수 없습니다.');
      var b = boardOf(db, p.board_id);
      if (!P.canEditPost(u, b, p)) return fail('수정 권한이 없습니다.');
      p.title = data.title; p.body = data.body; p.meta = data.meta || {};
      if (P.canModerate(u, b)) p.is_pinned = !!data.is_pinned;
      p.updated_at = new Date().toISOString();
      dsave(db); return Promise.resolve();
    },
    deletePost: function (id) {
      var db = dload(), u = demoUser(db), p = postOf(db, id);
      if (!p) return fail('글을 찾을 수 없습니다.');
      if (!P.canEditPost(u, boardOf(db, p.board_id), p)) return fail('삭제 권한이 없습니다.');
      p.deleted_at = new Date().toISOString(); dsave(db); return Promise.resolve();
    },
    incrementView: function (id) { var db = dload(), p = postOf(db, id); if (p) { p.view_count += 1; dsave(db); } return Promise.resolve(); },

    listComments: function (pid) {
      var db = dload();
      return Promise.resolve(clone(db.comments.filter(function (c) { return c.post_id === pid && !c.deleted_at; })));
    },
    addComment: function (pid, body) {
      var db = dload(), u = demoUser(db), p = postOf(db, pid);
      if (!p || !P.canComment(u, boardOf(db, p.board_id))) return fail('댓글을 쓸 권한이 없습니다.');
      db.seq.comment += 1;
      db.comments.push({ id: db.seq.comment, post_id: pid, author_id: u.id, author_name: dispName(u), body: body, created_at: new Date().toISOString(), deleted_at: null });
      p.comment_count += 1; dsave(db); return Promise.resolve();
    },
    deleteComment: function (cid) {
      var db = dload(), u = demoUser(db);
      var c = db.comments.filter(function (x) { return x.id === cid && !x.deleted_at; })[0];
      if (!c) return fail('댓글을 찾을 수 없습니다.');
      var p = postOf(db, c.post_id), b = p && boardOf(db, p.board_id);
      if (!u || !(c.author_id === u.id || (b && P.canModerate(u, b)))) return fail('삭제 권한이 없습니다.');
      c.deleted_at = new Date().toISOString(); if (p) p.comment_count = Math.max(0, p.comment_count - 1);
      dsave(db); return Promise.resolve();
    },

    canUpload: false,
    uploadFile: function () { return fail('데모 모드에서는 파일 첨부를 지원하지 않습니다.'); },
    deleteFile: function () { return fail('데모 모드에서는 파일 첨부를 지원하지 않습니다.'); },

    listProfiles: function () {
      var db = dload(), u = demoUser(db);
      if (!P.isStaff(u)) return fail('권한이 없습니다.');
      return Promise.resolve(clone(db.profiles));
    },
    setRole: function (uid, role) {
      var db = dload(), u = demoUser(db);
      if (!P.isAdmin(u)) return fail('회원 등급은 관리자만 변경할 수 있습니다.');
      db.profiles.forEach(function (p) { if (p.id === uid) p.role = role; }); dsave(db); return Promise.resolve();
    },
    approveSignup: function (uid, ok) {
      var db = dload(), u = demoUser(db);
      if (!P.isStaff(u)) return fail('교역자·관리자만 승인할 수 있습니다.');
      db.profiles.forEach(function (p) {
        if (p.id !== uid) return;
        if (ok && p.role === 'associate') p.role = 'member';
        else if (!ok && p.role === 'member') p.role = 'associate';
      });
      dsave(db); return Promise.resolve();
    },
    listMembers: function (gid) {
      var db = dload(), u = demoUser(db);
      if (!P.isStaff(u)) return fail('권한이 없습니다.');
      return Promise.resolve(db.group_members.filter(function (m) { return m.group_id === gid; }).map(function (m) {
        var p = db.profiles.filter(function (x) { return x.id === m.user_id; })[0] || {};
        return { user_id: m.user_id, role: m.role, status: m.status || 'active', name: p.name, title: p.title, email: p.email };
      }));
    },
    addMember: function (gid, uid, role) {
      var db = dload(), u = demoUser(db);
      if (!P.isStaff(u)) return fail('권한이 없습니다.');
      if (db.group_members.some(function (m) { return m.group_id === gid && m.user_id === uid; })) return fail('이미 소속된 회원입니다.');
      db.group_members.push({ group_id: gid, user_id: uid, role: role, status: 'active' }); dsave(db); return Promise.resolve();
    },
    approveMember: function (gid, uid) {
      var db = dload(), u = demoUser(db);
      if (!P.isStaff(u)) return fail('권한이 없습니다.');
      db.group_members.forEach(function (m) { if (m.group_id === gid && m.user_id === uid) m.status = 'active'; }); dsave(db); return Promise.resolve();
    },
    setMemberRole: function (gid, uid, role) {
      var db = dload(), u = demoUser(db);
      if (!P.isStaff(u)) return fail('권한이 없습니다.');
      db.group_members.forEach(function (m) { if (m.group_id === gid && m.user_id === uid) m.role = role; }); dsave(db); return Promise.resolve();
    },
    removeMember: function (gid, uid) {
      var db = dload(), u = demoUser(db);
      if (!P.isStaff(u)) return fail('권한이 없습니다.');
      db.group_members = db.group_members.filter(function (m) { return !(m.group_id === gid && m.user_id === uid); }); dsave(db); return Promise.resolve();
    }
  };

  /* ====================================================================
   * Supabase 모드 (실제 DB)
   * ==================================================================== */
  var sb = null;
  function chk(r) { if (r.error) throw new Error(r.error.message); return r.data; }
  function loadScript(src, sri) {
    return new Promise(function (res, rej) {
      var s = document.createElement('script');
      if (sri) { s.integrity = sri; s.crossOrigin = 'anonymous'; }
      s.src = src; s.onload = res;
      s.onerror = function () { rej(new Error('Supabase 라이브러리를 불러오지 못했습니다. 인터넷 연결을 확인해 주세요.')); };
      document.head.appendChild(s);
    });
  }
  var MIME = { pdf: 'application/pdf', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif',
    mp4: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm', mp3: 'audio/mpeg', m4a: 'audio/mp4', hwp: 'application/x-hwp', hwpx: 'application/vnd.hancom.hwpx',
    docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' };

  // 사진은 올리기 전에 긴 변 1920px JPEG 로 줄여 저장 용량을 아낌 (GIF 는 움직임 유지를 위해 그대로)
  function shrinkImage(file) {
    if (!/^image\/(jpeg|png|webp)$/.test(file.type) || !global.createImageBitmap) return Promise.resolve(file);
    var MAX = 1920;
    return createImageBitmap(file).then(function (bmp) {
      var k = Math.min(1, MAX / Math.max(bmp.width, bmp.height));
      if (k === 1 && file.size < 1.5 * 1024 * 1024) return file;
      var c = document.createElement('canvas');
      c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
      var g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(bmp, 0, 0, c.width, c.height);
      return new Promise(function (res) { c.toBlob(function (b) { res(b && b.size < file.size ? new File([b], file.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' }) : file); }, 'image/jpeg', 0.85); });
    }).catch(function () { return file; });
  }
  function loginUrl() { return location.origin + location.pathname.replace(/[^/]*$/, '') + 'login.html'; }

  var SB = {
    mode: 'supabase',
    ready: function () {
      if (sb) return Promise.resolve();
      return (global.supabase ? Promise.resolve() : loadScript(SB_CDN, SB_SRI)).then(function () {
        sb = global.supabase.createClient(CFG.supabaseUrl, CFG.supabaseAnonKey);
      });
    },
    getSession: async function () {
      var s = chk(await sb.auth.getSession()).session;
      if (!s) return null;
      var uid = s.user.id;
      var r = await Promise.all([
        sb.from('profiles').select('name,title,role,email,provider,onboarded').eq('id', uid).maybeSingle(),
        sb.from('group_members').select('group_id,role,status').eq('user_id', uid)
      ]);
      var p = chk(r[0]) || {};
      return { id: uid, email: s.user.email || p.email || '', name: p.name || '', title: p.title || '', role: p.role || 'pending',
        onboarded: !!p.onboarded, provider: p.provider || (s.user.app_metadata && s.user.app_metadata.provider) || '', groups: chk(r[1]) || [] };
    },
    // provider: 'google' | 'kakao' | 'custom:naver'  → 해당 로그인 화면으로 이동했다가 login.html 로 돌아옴
    signInWith: async function (provider) {
      chk(await sb.auth.signInWithOAuth({ provider: provider, options: { redirectTo: loginUrl() } }));
    },
    completeSignup: async function (name, title, groups) {
      chk(await sb.rpc('complete_signup', { p_name: name, p_title: title, p_groups: groups || [] }));
    },
    signOut: async function () { chk(await sb.auth.signOut()); },
    // 관리자 아이디 로그인: 아이디(MANSEOK) → Supabase 이메일 계정(manseok@manseokchurch.org)
    signInPassword: async function (id, password) {
      id = String(id || '').trim();
      var email = id.indexOf('@') >= 0 ? id : id.toLowerCase() + '@manseokchurch.org';
      var r = await sb.auth.signInWithPassword({ email: email, password: password });
      if (r.error) throw new Error(/invalid/i.test(r.error.message) ? '아이디 또는 비밀번호가 맞지 않습니다.' : r.error.message);
    },
    getSettings: async function () { return chk(await sb.from('site_settings').select('key,value,updated_at')); },
    saveSetting: async function (key, value) {
      if (value == null) chk(await sb.from('site_settings').delete().eq('key', key));
      else chk(await sb.from('site_settings').upsert({ key: key, value: value }, { onConflict: 'key' }));
    },
    // 홈페이지 사진: 공개 버킷 site-media 에 올리고 공개 주소를 돌려줌
    uploadSiteImage: async function (file, folder) {
      if (!/^image\/(jpeg|png|webp|gif)$/.test(file.type)) throw new Error('JPG · PNG · WEBP · GIF 사진만 올릴 수 있습니다.');
      file = await shrinkImage(file);
      if (file.size > 10 * 1024 * 1024) throw new Error('사진은 10MB까지 올릴 수 있습니다.');
      var ext = file.type === 'image/jpeg' ? 'jpg' : file.type.split('/')[1];
      var id = (global.crypto && crypto.randomUUID) ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(16).slice(2);
      var path = String(folder || 'misc').replace(/[^a-z_]/g, '') + '/' + id + '.' + ext;
      chk(await sb.storage.from('site-media').upload(path, file, { contentType: file.type, upsert: false }));
      return sb.storage.from('site-media').getPublicUrl(path).data.publicUrl;
    },

    listGroups: async function () { return chk(await sb.from('groups').select('*').order('sort')); },
    listBoards: async function () { return chk(await sb.from('boards').select('*').order('sort')); },

    listPosts: async function (b, o) {
      var from = (o.page - 1) * o.size;
      var q = sb.from('posts')
        .select('id,board_id,author_id,author_name,title,meta,is_pinned,view_count,comment_count,created_at', { count: 'exact' })
        .eq('board_id', b.id).is('deleted_at', null);
      var t = cleanSearch(o.q);
      if (t) q = q.or('title.ilike.%' + t + '%,body.ilike.%' + t + '%');
      var r = await q.order('is_pinned', { ascending: false }).order('created_at', { ascending: false }).range(from, from + o.size - 1);
      chk(r);
      return { rows: r.data, total: r.count || 0 };
    },
    getPost: async function (id) {
      var p = chk(await sb.from('posts').select('*').eq('id', id).maybeSingle());
      if (!p) return null;
      var files = chk(await sb.from('post_files').select('*').eq('post_id', id).order('id')) || [];
      for (var i = 0; i < files.length; i++) {
        var media = /^(image|video)\//.test(files[i].mime);
        var u = await sb.storage.from(BUCKET).createSignedUrl(files[i].path, 3600, media ? undefined : { download: files[i].name });
        files[i].url = u.data ? u.data.signedUrl : '';
      }
      p.files = files;
      return p;
    },
    createPost: async function (b, data) {
      var row = chk(await sb.from('posts').insert({ board_id: b.id, title: data.title, body: data.body,
        meta: data.meta || {}, is_pinned: !!data.is_pinned }).select('id').single());
      return row.id;
    },
    updatePost: async function (id, data) {
      chk(await sb.from('posts').update({ title: data.title, body: data.body, meta: data.meta || {}, is_pinned: !!data.is_pinned }).eq('id', id));
    },
    deletePost: async function (id) { chk(await sb.rpc('delete_post', { pid: id })); },
    incrementView: async function (id) { await sb.rpc('increment_view', { pid: id }); },

    listComments: async function (pid) {
      return chk(await sb.from('comments').select('id,post_id,author_id,author_name,body,created_at').eq('post_id', pid).order('created_at'));
    },
    addComment: async function (pid, body) { chk(await sb.from('comments').insert({ post_id: pid, body: body })); },
    deleteComment: async function (cid) { chk(await sb.rpc('delete_comment', { cid: cid })); },

    canUpload: true,
    maxUpload: MAX_UPLOAD,
    uploadFile: async function (b, postId, file) {
      file = await shrinkImage(file);
      if (file.size > MAX_UPLOAD) throw new Error(file.name + ': 파일당 50MB까지 올릴 수 있습니다. 긴 영상은 유튜브에 올리고 주소를 넣어 주세요.');
      var ext = (file.name.split('.').pop() || '').toLowerCase().replace(/[^a-z0-9]/g, '');
      var id = (global.crypto && crypto.randomUUID) ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(16).slice(2);
      var path = b.id + '/' + postId + '/' + id + (ext ? '.' + ext : '');
      var type = MIME[ext] || file.type || 'application/octet-stream';
      chk(await sb.storage.from(BUCKET).upload(path, file, { contentType: type, upsert: false }));
      chk(await sb.from('post_files').insert({ post_id: postId, path: path, name: file.name.slice(0, 200), size: file.size, mime: type }));
    },
    deleteFile: async function (f) {
      chk(await sb.storage.from(BUCKET).remove([f.path]));
      chk(await sb.from('post_files').delete().eq('id', f.id));
    },

    listProfiles: async function () { return chk(await sb.from('profiles').select('id,name,title,email,provider,role,onboarded,created_at').order('created_at', { ascending: false })); },
    setRole: async function (uid, role) { chk(await sb.from('profiles').update({ role: role }).eq('id', uid)); },
    approveSignup: async function (uid, ok) { chk(await sb.rpc('approve_member', { p_user: uid, p_approve: ok !== false })); },
    listMembers: async function (gid) {
      var rows = chk(await sb.from('group_members').select('user_id,role,status,profiles(name,title,email)').eq('group_id', gid));
      return rows.map(function (r) { var p = r.profiles || {}; return { user_id: r.user_id, role: r.role, status: r.status, name: p.name, title: p.title, email: p.email }; });
    },
    addMember: async function (gid, uid, role) { chk(await sb.from('group_members').insert({ group_id: gid, user_id: uid, role: role, status: 'active' })); },
    approveMember: async function (gid, uid) { chk(await sb.from('group_members').update({ status: 'active' }).eq('group_id', gid).eq('user_id', uid)); },
    setMemberRole: async function (gid, uid, role) { chk(await sb.from('group_members').update({ role: role }).eq('group_id', gid).eq('user_id', uid)); },
    removeMember: async function (gid, uid) { chk(await sb.from('group_members').delete().eq('group_id', gid).eq('user_id', uid)); }
  };

  var api = CONFIGURED ? SB : Demo;
  api.P = P; api.ROLES = ROLES; api.LEVELS = LEVELS; api.CATEGORIES = CATEGORIES; api.SERVICES = SERVICES;
  api.TITLES = TITLES; api.PROVIDERS = PROVIDERS; api.MAX_UPLOAD = MAX_UPLOAD;
  global.MSData = api;
})(window);
