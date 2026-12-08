/*
 * 2027년 교회 일정 (교회 게시물 사진 기준, 2026-12-08 확인)
 *  - 각 기관 헌신예배 순서
 *  - 교회 청소 담당기관
 * 해마다 이 파일의 값만 바꾸면 홈페이지 표가 함께 바뀝니다.
 * 페이지에서 <div data-schedule="devotion | cleaning | next-devotion"></div> 자리에 그려집니다.
 */
(function () {
  'use strict';
  var YEAR = 2027;

  // 헌신예배: 매월 넷째 주일 오후 3시 오후 예배 (12월은 미정)
  var DEVOTION = [
    { date: '2027-01-24', group: '제직회' },
    { date: '2027-02-28', group: '제1남전도회' },
    { date: '2027-03-28', group: '에스더회' },
    { date: '2027-04-25', group: '제2남전도회' },
    { date: '2027-05-23', group: '한나회' },
    { date: '2027-06-27', group: '제3남전도회 (갈렙)' },
    { date: '2027-07-25', group: '마리아회' },
    { date: '2027-08-22', group: '주일학교 · 학생회 교사' },
    { date: '2027-09-26', group: '요게벳회' },
    { date: '2027-10-24', group: '다니엘 청년부' },
    { date: '2027-11-28', group: '권사회' },
    { date: null,         group: '미정', month: 12 }
  ];

  // 청소 담당기관 (월별)
  var CLEANING = ['권사회', '제1남전도회', '한나회', '마리아회', '에스더회', '제2남전도회',
                  '한나회', '마리아회', '요게벳회 · 갈렙', '한나회', '마리아회', '요게벳회 · 갈렙'];
  var CLEANING_ETC = [
    { what: '토 · 주일 분리수거', who: '다니엘 청년부' },
    { what: '식당 청결', who: '식사 담당 구역' }
  ];

  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function md(d) { var x = new Date(d + 'T00:00:00'); return (x.getMonth() + 1) + '월 ' + x.getDate() + '일'; }
  function today() { var n = new Date(); return new Date(n.getFullYear(), n.getMonth(), n.getDate()); }
  function nextDevotion() {
    var t = today();
    return DEVOTION.filter(function (d) { return d.date && new Date(d.date + 'T00:00:00') >= t; })[0] || null;
  }

  function devotionTable() {
    var nx = nextDevotion();
    return '<div class="table-wrap"><table class="sched"><tr><th>월</th><th>날짜 (주일 오후 3시)</th><th>헌신 기관</th></tr>' +
      DEVOTION.map(function (d, i) {
        var on = nx && d === nx;
        return '<tr' + (on ? ' class="row-next"' : '') + '><td>' + (i + 1) + '월</td><td>' + (d.date ? md(d.date) : '-') + '</td><td>' +
          esc(d.group) + (on ? ' <span class="chip">다가오는 예배</span>' : '') + '</td></tr>';
      }).join('') + '</table></div>';
  }
  function cleaningTable() {
    var m = today().getFullYear() === YEAR ? today().getMonth() : -1;
    return '<div class="table-wrap"><table class="sched"><tr><th>월</th><th>청소 담당 기관</th></tr>' +
      CLEANING.map(function (g, i) {
        return '<tr' + (i === m ? ' class="row-next"' : '') + '><td>' + (i + 1) + '월</td><td>' + esc(g) + (i === m ? ' <span class="chip">이번 달</span>' : '') + '</td></tr>';
      }).join('') +
      CLEANING_ETC.map(function (e) { return '<tr><td>' + esc(e.what) + '</td><td>' + esc(e.who) + '</td></tr>'; }).join('') +
      '</table></div><p class="note">각 기관장님은 담당 기간을 숙지하시고 회원들에게 미리 알려 주세요.</p>';
  }
  function nextLine() {
    var d = nextDevotion();
    return d ? '다가오는 헌신예배 · <b>' + md(d.date) + ' 오후 3시 · ' + esc(d.group) + '</b>' : '';
  }

  window.MSSchedule = { YEAR: YEAR, DEVOTION: DEVOTION, CLEANING: CLEANING, next: nextDevotion };
  function render() {
    document.querySelectorAll('[data-schedule]').forEach(function (el) {
      var k = el.getAttribute('data-schedule');
      el.innerHTML = k === 'devotion' ? devotionTable() : k === 'cleaning' ? cleaningTable() : k === 'next-devotion' ? nextLine() : '';
      if (k === 'next-devotion' && !el.innerHTML) el.hidden = true;
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', render); else render();
})();
