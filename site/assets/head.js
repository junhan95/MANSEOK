/* 모든 페이지 맨 처음에 실행되는 작은 스크립트 (보안 정책상 HTML 안에 직접 쓰지 않고 파일로 둠) */
(function () {
  var d = document, root = d.documentElement;

  // 다른 사이트가 이 홈페이지를 틀(iframe) 안에 넣어 클릭을 유도하는 것을 막음
  if (window.top !== window.self) {
    root.style.display = 'none';
    try { window.top.location = window.self.location.href; } catch (e) { /* 막히면 화면을 숨긴 채로 둠 */ }
    return;
  }

  // 계절별 메인 사진: 3~5월 봄 · 6~8월 여름 · 9~11월 가을 · 12~2월 겨울
  var m = new Date().getMonth() + 1;
  root.setAttribute('data-season', m >= 3 && m <= 5 ? 'spring' : m >= 6 && m <= 8 ? 'summer' : m >= 9 && m <= 11 ? 'autumn' : 'winter');

  // 검색용 행사 안내 (메인 화면만, 행사가 끝나면 자동으로 빠짐)
  var p = location.pathname;
  if ((p === '/' || /\/index\.html$/.test(p)) && Date.now() < Date.parse('2026-12-20T18:00:00+09:00')) {
    var base = 'https://manseokchurch.org/';
    var s = d.createElement('script');
    s.type = 'application/ld+json';
    s.text = JSON.stringify({
      '@context': 'https://schema.org', '@type': 'Event', name: '만석중앙교회 성탄의 밤',
      startDate: '2026-12-20T15:00:00+09:00',
      eventStatus: 'https://schema.org/EventScheduled',
      eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
      description: '각 기관별 발표와 상품 추첨 등 다양한 행사가 준비된 성탄 행사.',
      image: base + 'assets/img/popup-christmas.jpg',
      location: { '@type': 'Place', name: '만석중앙교회', address: { '@type': 'PostalAddress', streetAddress: '양화로 222 (석수동)', addressLocality: '안양시 만안구', addressRegion: '경기도', postalCode: '13968', addressCountry: 'KR' } },
      organizer: { '@id': base + '#church' }
    });
    d.head.appendChild(s);
  }
})();
