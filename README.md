# 만석중앙교회 홈페이지

대한예수교장로회(백석) 만석중앙교회 · 경기도 안양시 만안구 양화로 222 (석수동)

- 사이트: https://manseokchurch.org (도메인: 클라우드플레어, DNS 전용 → GitHub Pages)
- 예전 주소 https://junhan95.github.io/MANSEOK/ 는 새 주소로 자동 이동
- `site/` — 정적 홈페이지 (GitHub Pages 로 자동 배포, `.github/workflows/pages.yml`)
- `db/schema.sql` — 게시판용 Supabase DB 스키마
- `docs/` — 게시판 DB 설계, 2027년 일정 · 기관 정리

## 자주 하는 수정
| 할 일 | 파일 |
|---|---|
| 헌신예배 · 청소 일정 | `site/assets/schedule.js` |
| 교회 화보 추가 | PDF 를 `site/files/hwabo/` 에 넣고 `site/assets/hwabo.js` 목록에 한 줄 추가 |
| DB 연결 | `site/assets/config.js` (anon 키만, service_role 키는 넣지 않음) |

`main` 브랜치에 `site/` 변경을 푸시하면 몇 분 뒤 사이트에 반영됩니다.
