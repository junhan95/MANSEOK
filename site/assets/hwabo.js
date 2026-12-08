/*
 * 교회 화보 「행복한 사람들」 (발행: 만석중앙교회 남전도회)
 * 새 호를 올릴 때:
 *   1) 사진을 PDF로 묶어 site/files/hwabo/YYYY-MM.pdf 로 넣고, 표지 썸네일을 YYYY-MM-cover.jpg 로 넣습니다.
 *   2) 아래 ISSUES 맨 위에 한 줄을 추가합니다. (최신 호가 맨 위)
 * 페이지의 <div data-hwabo></div> 자리에 그려지고, data-hwabo="latest" 는 최신 호 하나만 그립니다.
 */
(function () {
  'use strict';
  var ISSUES = [
    {
      id: '2026-11',
      title: '행복한 사람들 2026년 12월호',
      sub: '11월 화보 · 권사회 헌신예배, 감사하는 날',
      pages: 13,
      pdf: 'files/hwabo/2026-11.pdf',
      cover: 'files/hwabo/2026-11-cover.jpg',
      date: '2026.12.08'
    }
  ];

  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function card(x) {
    return '<article class="hb-card">' +
      '<a class="hb-cover" href="' + esc(x.pdf) + '" target="_blank" rel="noopener" aria-label="' + esc(x.title) + ' PDF 보기">' +
        '<img src="' + esc(x.cover) + '" alt="' + esc(x.title) + ' 표지" loading="lazy" width="400" height="566"></a>' +
      '<div class="hb-body"><h3>' + esc(x.title) + '</h3><p>' + esc(x.sub) + '</p>' +
        '<p class="hb-meta">' + x.pages + '쪽 · PDF · ' + esc(x.date) + '</p>' +
        '<div class="hb-btns"><a class="btn btn-green" href="' + esc(x.pdf) + '" target="_blank" rel="noopener">화보 보기</a>' +
        '<a class="btn btn-line" href="' + esc(x.pdf) + '" download>내려받기</a></div></div></article>';
  }
  function render() {
    document.querySelectorAll('[data-hwabo]').forEach(function (el) {
      var list = el.getAttribute('data-hwabo') === 'latest' ? ISSUES.slice(0, 1) : ISSUES;
      el.innerHTML = list.length ? '<div class="hb-grid">' + list.map(card).join('') + '</div>' : '<p class="empty">등록된 화보가 없습니다.</p>';
    });
  }
  window.MSHwabo = { ISSUES: ISSUES };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', render); else render();
})();
