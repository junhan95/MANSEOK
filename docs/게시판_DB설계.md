# 만석중앙교회 홈페이지 — 게시판 설계 · DB 연동 · 구성 안내

작성일: 2026-12-08 · 수정: 2026-12-09 (소셜 로그인 · 사진/영상 업로드 반영)

---

## 1. 한눈에 보기

| 구분 | 선택 | 이유 |
|---|---|---|
| 홈페이지 | 지금 만든 정적 HTML (`site/`) | 서버 관리가 필요 없고, 무료 호스팅에 그대로 올릴 수 있음 |
| DB · 로그인 · 파일 | **Supabase** (PostgreSQL + 인증 + 파일 저장소) | 관리 화면이 있고, DB가 직접 권한을 검사(RLS)해서 안전함. 소규모 교회는 무료 요금제로 시작 가능 |
| 로그인 | **구글 · 네이버 · 카카오** 간편 로그인 | 비밀번호를 받지 않아 관리 부담·유출 위험이 적음 |
| 영상 | 긴 영상은 **유튜브** 주소, 짧은 영상은 직접 업로드(50MB까지) | 저장 용량 절약 |
| 호스팅 | GitHub Pages (무료) · https://manseokchurch.org | 저장소에 올리면 자동 배포 |

```
[방문자 브라우저] ──▶ 홈페이지 (GitHub Pages, site 폴더)
        │
        └──▶ Supabase
              ├─ Auth      : 구글 · 카카오 · 네이버 로그인
              │              (네이버는 Edge Function `naver-bridge` 를 거침)
              ├─ Database  : 게시판 · 글 · 댓글 · 회원 · 기관
              │              (RLS: 읽기/쓰기 권한을 DB가 직접 검사)
              └─ Storage   : 주보 PDF · 사진 · 짧은 영상 · 첨부파일
[유튜브 채널] ──▶ 설교·찬양 영상 (게시글에 주소만 넣으면 자동으로 화면에 재생됨)
```

### 다른 방법과 비교

| | Supabase + 정적 홈페이지 (추천) | 그누보드 (PHP + MySQL 호스팅) | Firebase |
|---|---|---|---|
| 비용 | 무료로 시작, 커지면 월 25달러~ | 국내 웹호스팅 월 수천 원~ | 무료로 시작 |
| 지금 디자인 유지 | 그대로 사용 | 그누보드 테마로 다시 만들어야 함 | 그대로 사용 |
| 관리 화면 | Supabase 대시보드 + 홈페이지 관리 페이지 | 한국어 관리자 화면이 잘 갖춰짐 | 영어 콘솔 |
| 보안 업데이트 | Supabase가 관리 | 교회가 직접 PHP·그누보드 업데이트 | Google이 관리 |
| 권한 규칙 | SQL로 명확하게 (이 문서의 표 그대로) | 게시판 설정 화면에서 | 별도 규칙 언어 |

> 교회에 PHP 호스팅을 직접 관리할 사람이 있고 한국어 관리자 화면이 꼭 필요하면 그누보드도 괜찮은 선택입니다. 이 문서와 코드는 Supabase 기준입니다.

---

## 2. 게시판 구성과 권한

| 분류 | 게시판 | 주소 | 읽기 | 쓰기 | 댓글 | 추가 입력 항목 |
|---|---|---|---|---|---|---|
| 예배·찬양 | **설교말씀** | `board.html#sermon` | 전체 공개 | 교역자 | O | 날짜, 예배, 설교자, 본문, 유튜브 주소 |
| 예배·찬양 | **성가대 찬양** | `board.html#choir` | 전체 공개 | 성가대 회원 | O | 날짜, 섬긴 팀, 찬양곡, 유튜브 주소 |
| 성도 소통 | **자유게시판** | `board.html#free` | 전체 공개 | 가입한 성도 | O | 유튜브 주소 (선택) |
| 성도 소통 | 기도제목 | `board.html#prayer` | 성도 전용 | 가입한 성도 | O | 유튜브 주소 (선택) |
| 공지·주보 | 공지사항 | `board.html#notice` | 전체 공개 | 교역자 | X | — |
| 공지·주보 | 주보 | `board.html#bulletin` | 전체 공개 | 교역자 | X | 주일 날짜 + PDF 첨부 |
| **기관별** | 제직회 | `board.html#g-council` | **제직만** | 제직 | O | — |
| 기관별 | 권사회 | `board.html#g-kwonsa` | 성도 전용 | 권사회 회원 | O | — |
| 기관별 | 제1남전도회 | `board.html#g-men1` | 성도 전용 | 회원 | O | — |
| 기관별 | 제2남전도회 | `board.html#g-men2` | 성도 전용 | 회원 | O | — |
| 기관별 | 제3남전도회(갈렙) | `board.html#g-caleb` | 성도 전용 | 회원 | O | — |
| 기관별 | 에스더회 | `board.html#g-esther` | 성도 전용 | 회원 | O | — |
| 기관별 | 한나회 | `board.html#g-hannah` | 성도 전용 | 회원 | O | — |
| 기관별 | 마리아회 | `board.html#g-maria` | 성도 전용 | 회원 | O | — |
| 기관별 | 요게벳회 | `board.html#g-jochebed` | 성도 전용 | 회원 | O | — |
| 기관별 | 다니엘 청년부 | `board.html#g-daniel` | 성도 전용 | 청년부 회원 | O | — |
| 기관별 | 학생회 | `board.html#g-youth` | **학생회 회원만** | 학생회 회원 | O | — |
| 기관별 | 주일학교·학생회 교사 | `board.html#g-teachers` | **교사만** | 교사 | O | — |
| 기관별 | 찬양팀 | `board.html#g-praise` | 성도 전용 | 찬양팀 회원 | O | — |

> 기관 목록은 교회의 「2027년 각 기관 헌신예배 순서」·「2027년 교회 청소 담당기관」 게시물을 기준으로 했습니다 ([docs/2027_교회일정_기관.md](2027_교회일정_기관.md)).

- 공개 범위는 교회 확인이 필요한 **초안**입니다. 바꿀 때는 DB의 `boards` 표에서 값만 고치면 됩니다 (6장).
- 교역자·관리자는 모든 게시판을 읽고 쓸 수 있습니다.
- **기관 리더**는 자기 기관 게시판에서 글 상단 고정, 다른 사람 글·댓글 삭제를 할 수 있습니다.
- 글 삭제는 실제로 지우지 않고 "삭제됨"으로 표시만 합니다. 실수로 지운 글은 DB에서 되살릴 수 있습니다.

### 회원 등급

| 등급 | 값 | 할 수 있는 일 |
|---|---|---|
| 비회원 | — | 전체 공개 게시판 읽기 |
| 가입 정보 입력 전 | `pending` | 소셜 로그인만 하고 소속·직함·성명을 아직 넣지 않은 상태. 비회원과 같음 |
| 성도 | `member` | 가입을 마친 회원. 성도 전용 게시판 읽기, 자유게시판·기도제목 글쓰기·사진·영상 올리기, 댓글, **자기 글 수정·삭제**. 소속 기관 게시판 이용 |
| 교역자 | `staff` | 모든 게시판 읽기·쓰기, 설교·공지·주보 작성, 모든 글 관리, 기관 소속 승인 |
| 관리자 | `admin` | 교역자 권한 + 회원 등급 변경 + 게시판·기관 설정 |
| 이용 제한 | `blocked` | 로그인해도 비회원과 같음 (문제 회원 차단용) |

**가입 흐름**

```
login.html → [카카오 / 네이버 / Google로 시작하기] → 해당 서비스에서 동의
   → login.html 로 돌아옴 → 회원가입 화면: 소속(기관, 여러 개) · 직함 · 성명 · 개인정보 동의 · 만 14세 이상
   → [회원가입 완료] → 바로 '성도' 등급, 글쓰기 가능
```

- 글·댓글의 작성자는 DB가 자동으로 **"성명 직함"** (예: 홍길동 집사) 으로 넣습니다. 다른 이름으로 쓸 수 없습니다.
- 소속은 `groups` 기관 목록에서 고릅니다. 대부분 기관은 고르는 즉시 기관 회원이 되지만,
  **제직회 · 학생회 · 주일학교·학생회 교사**(전용 게시판이 있는 기관, `groups.self_join = false`)는
  "승인 요청" 상태로 들어가고, 교역자가 `admin.html → 기관 회원 관리`에서 [승인]해야 열립니다.
- 소속·직함·성명은 로그인 후 `login.html`(화면 위 **내 정보**)에서 언제든 바꿀 수 있습니다. 바꾼 이름은 그 뒤에 쓰는 글부터 적용됩니다.
- 별도 가입 승인 없이 바로 글을 쓸 수 있게 한 대신, 문제가 생기면 관리자가 등급을 `이용 제한`으로 바꿔 막습니다.

---

## 3. DB 구조

```mermaid
erDiagram
  profiles ||--o{ group_members : "소속"
  groups   ||--o{ group_members : "회원"
  groups   |o--o{ boards : "기관 게시판"
  boards   ||--o{ posts : "글"
  profiles |o--o{ posts : "작성"
  posts    ||--o{ comments : "댓글"
  posts    ||--o{ post_files : "첨부"
```

| 표 | 내용 | 주요 칸 |
|---|---|---|
| `profiles` | 회원 (첫 로그인 때 자동 생성) | 성명(`name`), 직함(`title`), 이메일(제공 시), 로그인 수단(`provider`), 등급(`role`), 가입 완료 여부(`onboarded`) |
| `groups` | 기관 (`self_join`: 가입 때 바로 소속 가능 여부) | 제직회, 권사회, 제1·2·3(갈렙)남전도회, 에스더회, 한나회, 마리아회, 요게벳회, 다니엘 청년부, 학생회, 주일학교·학생회 교사, 성가대, 찬양팀 |
| `group_members` | 기관 소속 | 기관, 회원, 역할(리더/회원), 상태(`active` 소속 / `requested` 승인 요청) |
| `boards` | 게시판 설정 | 이름, 분류, 종류, 기관, 읽기 권한, 쓰기 권한, 댓글 허용 |
| `posts` | 게시글 | 제목, 내용, 추가 정보(`meta`), 상단 고정, 조회수, 댓글수, 작성자 |
| `comments` | 댓글 | 글, 내용, 작성자 |
| `post_files` | 첨부파일 정보 | 파일 이름, 크기, 저장 위치 |

**게시판 종류별 추가 정보 (`posts.meta`)**

| 종류 | 저장 항목 |
|---|---|
| 설교말씀 (`sermon`) | `date` 날짜, `service` 예배, `preacher` 설교자, `scripture` 본문, `video_url` 유튜브 주소 |
| 성가대 찬양 (`choir`) | `date` 날짜, `team` 섬긴 팀, `song` 찬양곡, `video_url` 유튜브 주소 |
| 주보 (`bulletin`) | `date` 주일 날짜 |
| 일반 게시판 (`general`) | `video_url` 유튜브 주소(선택), `photos` 사진 수, `videos` 영상 수 (목록의 [사진]·[영상] 표시용) |

전체 SQL: [db/schema.sql](../db/schema.sql)

### 보안 원칙

1. **권한은 DB가 검사합니다 (RLS).** 홈페이지 화면에서 버튼을 숨기는 것과 별개로, 누군가 화면을 우회해 직접 요청해도 DB가 거절합니다.
2. 작성자 이름·시각·조회수·댓글수는 DB가 자동으로 기록합니다. 다른 사람 이름으로 글을 쓸 수 없습니다.
3. 회원 등급은 관리자만 바꿀 수 있습니다 (권한 규칙과 트리거로 이중 검사).
4. 글과 댓글은 화면에 표시할 때 HTML을 막아 악성 코드를 넣을 수 없습니다.
5. 첨부파일 저장소는 비공개입니다. 게시판을 읽을 권한이 있는 사람에게만 1시간짜리 임시 주소를 발급합니다. 사진·영상은 글 안에 바로 보이고, 그 밖의 파일은 내려받기 링크로 표시됩니다.
6. 가입 완료(`complete_signup`)는 DB 함수가 처리하며, 자기 계정만, 정해진 칸만 바꿀 수 있습니다. 승인이 필요한 기관에 스스로 '소속'으로 들어갈 수 없습니다.
7. 홈페이지에 들어가는 키는 공개용(`anon`) 키뿐입니다. **`service_role` 키는 절대 홈페이지 파일에 넣지 마세요.**

---

## 4. 파일 구성

```
만석중앙교회/
├─ db/schema.sql            ← Supabase에 실행할 DB 설계 전체 (다시 실행해도 안전)
├─ docs/게시판_DB설계.md     ← 이 문서
├─ supabase/functions/naver-bridge/index.ts  ← 네이버 로그인 연결 함수
└─ site/                    ← 홈페이지 (이 폴더만 배포)
   ├─ community.html        커뮤니티 첫 화면 (게시판 모아보기)
   ├─ board.html            게시판 (목록 · 글 보기 · 글쓰기 · 댓글)
   ├─ login.html            소셜 로그인 · 회원가입(소속·직함·성명) · 내 정보
   ├─ admin.html            회원 등급 · 기관 소속 승인 · 기관 회원 관리
   ├─ privacy.html          개인정보처리방침 (초안)
   └─ assets/
      ├─ config.js          ★ Supabase 주소·키 입력하는 곳
      ├─ data.js            DB 연동 (Supabase 모드 / 데모 모드)
      └─ board.js           게시판 화면
```

**데모 모드:** `config.js`가 비어 있으면 DB 없이 브라우저 안에 저장하는 데모 모드로 동작합니다. 화면 위쪽 "사용자 전환"에서 비회원·가입 정보 입력 전·성도·청년부·성가대 리더·교역자·관리자를 골라 권한별 화면을 미리 볼 수 있습니다. 소셜 로그인과 사진·영상 업로드는 DB를 연결해야 동작합니다.

---

## 5. 설치 순서 (처음 한 번)

> 아래 단계의 **비밀번호 · Client Secret · 키 입력은 교회 담당자가 직접** 합니다. 이 값들은 홈페이지 파일이나 메신저·메일에 붙여넣지 말고 비밀번호 관리자에 보관하세요.
> 각 서비스의 메뉴 이름은 화면 개편으로 조금 다를 수 있습니다.

**준비물:** 교회 공용 Google 계정(예: 교회 대표 Gmail) 하나. Supabase · Google Cloud · 카카오 · 네이버 개발자 등록을 모두 이 계정(또는 교회 명의 계정)으로 하면 담당자가 바뀌어도 이어받기 쉽습니다.

### 5-1. Supabase 프로젝트 만들기
1. https://supabase.com → 교회 공용 계정으로 가입 → **New project**
   - Name: `manseok-church`
   - Database Password: 길고 복잡하게 만들고 비밀번호 관리자에 보관
   - Region: **Northeast Asia (Seoul)**
2. 1~2분 뒤 프로젝트가 만들어지면 **Project Settings → General**의 **Project ID**(영문 20자 정도)를 메모합니다. 아래에서 `ijkpxrhwmjjvisqtkccu`로 씁니다.
3. 앞으로 계속 쓰는 **콜백 주소**:
   ```
   https://ijkpxrhwmjjvisqtkccu.supabase.co/auth/v1/callback
   ```

### 5-2. DB 만들기
1. 왼쪽 **SQL Editor → New query**
2. `db/schema.sql` 내용을 전부 붙여넣고 **Run** (다시 실행해도 안전하게 만들었습니다)
3. **Table Editor**에서 `boards` 19개, `groups` 14개가 보이면 성공입니다.

### 5-3. 주소 설정
**Authentication → URL Configuration**
- **Site URL**: `https://manseokchurch.org`
- **Redirect URLs**에 추가:
  - `https://manseokchurch.org/login.html`
  - (내 컴퓨터에서 시험할 때만) `http://localhost:8765/login.html`

**Authentication → Sign In / Providers**
- **Allow new users to sign up**: 켜기
- **Email**: 끄기 (이 홈페이지는 소셜 로그인만 씁니다)

### 5-4. 구글 로그인
1. https://console.cloud.google.com → 새 프로젝트 `manseok-church`
2. **Google 인증 플랫폼(OAuth 동의 화면)** → 시작하기
   - 앱 이름: `만석중앙교회`, 사용자 지원 이메일: 교회 메일
   - 대상: **외부(External)**
   - 승인된 도메인: `manseokchurch.org`, `supabase.co`
   - 범위는 기본(`email`, `profile`, `openid`)만 — 추가 심사가 필요 없습니다
   - 게시 상태를 **프로덕션(In production)** 으로 바꿔야 아무 구글 계정이나 로그인할 수 있습니다 (테스트 상태면 등록한 테스트 사용자만 가능)
3. **클라이언트 → 클라이언트 만들기** → 유형 **웹 애플리케이션**
   - 승인된 JavaScript 원본: `https://manseokchurch.org`
   - 승인된 리디렉션 URI: `https://ijkpxrhwmjjvisqtkccu.supabase.co/auth/v1/callback`
4. 만들어진 **클라이언트 ID**와 **클라이언트 보안 비밀번호**를
   Supabase **Authentication → Sign In / Providers → Google**에 넣고 **Enable** → Save

### 5-5. 카카오 로그인
1. https://developers.kakao.com → 로그인 → **내 애플리케이션 → 애플리케이션 추가하기**
   - 앱 이름: `만석중앙교회`, 회사명: `만석중앙교회`, 아이콘: `site/assets/icons/icon-512.png`
2. **앱 키**의 **REST API 키**를 메모 (= Client ID)
3. **플랫폼 → Web** → 사이트 도메인 `https://manseokchurch.org`
4. **카카오 로그인** → 활성화 **ON** → **Redirect URI**에 `https://ijkpxrhwmjjvisqtkccu.supabase.co/auth/v1/callback`
5. **카카오 로그인 → 보안 → Client Secret** → 코드 생성 → 활성화 상태 **사용함** → 코드 메모 (= Client Secret)
6. **카카오 로그인 → 동의항목**
   - 닉네임: **필수 동의**
   - 프로필 사진: 선택 동의 (또는 사용 안 함)
   - 카카오계정(이메일): **선택 동의** — 이 항목은 **비즈 앱**이어야 켤 수 있습니다.
     **앱 설정 → 비즈니스 → 개인 개발자 비즈 앱 전환**(본인 인증)으로 무료 전환할 수 있습니다.
   > Supabase의 카카오 로그인은 이메일 권한을 함께 요청합니다. 이메일 동의항목을 켜지 않으면 카카오 화면에서 `KOE205` 오류가 날 수 있으니 위 비즈 앱 전환을 먼저 하세요.
7. Supabase **Authentication → Sign In / Providers → Kakao**
   - Client ID = REST API 키, Client Secret = 5번 코드
   - **Allow users without an email**: 켜기 (이메일 동의를 거부한 성도도 가입 가능)
   - **Enable** → Save

### 5-6. 네이버 로그인
네이버는 Supabase 기본 목록에 없어서 **연결 함수(`naver-bridge`) + 사용자 지정 제공자**로 붙입니다.

**① 연결 함수 올리기** (둘 중 편한 방법)
- 대시보드: **Edge Functions → Deploy a new function → Via Editor** → 이름 `naver-bridge` →
  `supabase/functions/naver-bridge/index.ts` 내용을 붙여넣기 → Deploy →
  함수 **Details(설정)** 에서 **Verify JWT(Enforce JWT verification)** 를 **끄기**
- 또는 명령어 (Node.js 설치된 PC, 프로젝트 폴더에서):
  ```powershell
  npx supabase login
  npx supabase functions deploy naver-bridge --no-verify-jwt --project-ref ijkpxrhwmjjvisqtkccu
  ```
- 확인: 브라우저로 `https://ijkpxrhwmjjvisqtkccu.supabase.co/functions/v1/naver-bridge` 를 열어
  `{"ok":true,"service":"naver-bridge",...}` 가 보이면 성공입니다.

**② 네이버 개발자 센터에 앱 등록**
1. https://developers.naver.com → **Application → 애플리케이션 등록**
   - 애플리케이션 이름: `만석중앙교회` (로그인 화면에 보이는 이름)
   - 사용 API: **네이버 로그인**
   - 제공 정보: **회원이름 필수**, 이메일 주소 선택 (그 밖은 선택하지 않음)
   - 로그인 오픈 API 서비스 환경: **PC 웹** (모바일 웹도 같은 주소로 추가)
     - 서비스 URL: `https://manseokchurch.org`
     - Callback URL: `https://ijkpxrhwmjjvisqtkccu.supabase.co/auth/v1/callback`
2. 등록 후 **Client ID**, **Client Secret** 메모
3. 처음에는 **개발 중** 상태라 **멤버관리**에 등록한 네이버 아이디만 로그인됩니다.
   시험이 끝나면 **검수 요청**을 해야 모든 성도가 로그인할 수 있습니다 (로고·서비스 화면 캡처 필요).

**③ Supabase에 네이버 제공자 추가**
**Authentication → Sign In / Providers → (Custom OAuth Providers) New Provider → Manual configuration (OAuth2)**

| 칸 | 값 |
|---|---|
| Identifier | `custom:naver` (정확히 이 값 — 홈페이지 코드가 이 이름을 씀) |
| Name | `네이버` |
| Client ID / Client Secret | ②에서 받은 값 |
| Authorization URL | `https://nid.naver.com/oauth2.0/authorize` |
| Token URL | `https://ijkpxrhwmjjvisqtkccu.supabase.co/functions/v1/naver-bridge/token` |
| UserInfo URL | `https://ijkpxrhwmjjvisqtkccu.supabase.co/functions/v1/naver-bridge/userinfo` |
| Scopes | 비워 둠 |
| Email optional | **켜기** (이메일 제공을 거부한 성도도 가입 가능) |
| PKCE | 설정이 보이면 **끄기** (네이버가 지원하지 않음) |

**Create and enable provider**를 누릅니다. 화면에 보이는 Callback URL이 ②의 Callback URL과 같은지 확인하세요.

> 네이버 연결은 문서 기준으로 만들었고 실제 로그인 왕복은 아직 시험 전입니다. 시험에서 오류가 나면 화면 주소창의 `error_description` 내용과
> **Edge Functions → naver-bridge → Logs** 를 알려 주세요.

### 5-7. 홈페이지에 키 넣기
**Project Settings → API Keys** 에서 두 값을 복사해 `site/assets/config.js`에 넣습니다.

```js
window.MANSEOK_CONFIG = {
  supabaseUrl: 'https://ijkpxrhwmjjvisqtkccu.supabase.co',
  supabaseAnonKey: 'eyJhbGciOi...'   // anon public 키 (Legacy API Keys 탭) — 공개용이라 넣어도 됩니다
};
```
**`service_role` / `secret` 키는 절대 넣지 마세요.** 저장 후 커밋·푸시하면 GitHub Pages에 자동 배포됩니다.

### 5-8. 시험 · 첫 관리자 지정
1. https://manseokchurch.org/login.html 에서 카카오 · 네이버 · 구글로 각각 로그인 → 회원가입 화면에서 소속·직함·성명 입력
2. 자유게시판에 글을 쓰고, 사진 한 장 · 짧은 영상 하나를 올려 글 안에 보이는지 확인 → 삭제까지 확인
3. Supabase **SQL Editor**에서 담당자를 관리자로 지정합니다 (카카오·네이버는 이메일이 없을 수 있어 성명으로 찾습니다).
   ```sql
   select id, name, title, email, provider, created_at from public.profiles order by created_at desc;
   update public.profiles set role = 'admin' where name = '담당자성명';   -- 동명이인이 있으면 where id = '...'
   ```
4. 다시 접속하면 화면 위에 **회원·기관 관리** 링크가 생깁니다. 담임목사님·교역자는 가입 후 `admin.html`에서 등급을 `교역자`로 바꿉니다.

---

## 6. 운영 안내

| 하고 싶은 일 | 방법 |
|---|---|
| 기관 소속 승인 (제직회·학생회·교사) | `admin.html` → 기관 회원 관리 → 기관 선택 → [승인] |
| 문제 회원 막기 | `admin.html` → 회원 관리 → 등급을 `이용 제한`으로 (관리자만) |
| 교역자 지정 | `admin.html` → 등급을 `교역자`로 (관리자만 가능) |
| 기관에 회원 추가 · 리더 지정 | `admin.html` → 기관 회원 관리 |
| 설교 올리기 | 유튜브에 영상 업로드 → `board.html#sermon` → 글쓰기 → 유튜브 주소 붙여넣기 |
| 주보 올리기 | `board.html#bulletin` → 글쓰기 → PDF 첨부 |
| 게시판 공개 범위 바꾸기 | Supabase **Table Editor → boards** → `read_level` / `write_level` 값 수정 |
| 게시판 새로 만들기 | **Table Editor → boards → Insert row** (slug는 영문 소문자, 예: `g-senior`) |
| 새 기관 만들기 | **Table Editor → groups → Insert row** 후, 그 기관의 게시판을 boards에 추가 |
| 지운 글 되살리기 | **Table Editor → posts** → 해당 글의 `deleted_at` 칸을 비움 (NULL) |

`read_level` 값: `public` 전체 공개 · `member` 성도 전용 · `group` 기관 회원 전용
`write_level` 값: `staff` 교역자 · `member` 가입한 성도 · `group` 기관 회원
`groups.self_join` 값: `true` 가입 때 바로 소속 · `false` 교역자 승인 후 소속

### 백업
- 무료 요금제에는 자동 백업이 포함되지 않습니다. 매달 한 번 **Table Editor**에서 `posts`, `comments`, `profiles`를 CSV로 내려받아 보관하거나, 유료 요금제(자동 일일 백업)를 검토하세요.

---

## 7. 비용과 용량 (확인 필요)

아래는 작성 시점에 알려진 Supabase 무료 요금제 기준이며, 요금 정책은 바뀔 수 있으니 가입 전에 https://supabase.com/pricing 에서 확인하세요.

- 무료: DB 500MB, 파일 저장소 1GB 수준 — 글·댓글만으로는 교회 규모에서 수년간 충분합니다.
- **주의:** 무료 프로젝트는 일정 기간(약 1주) 사용이 없으면 일시 정지될 수 있습니다. 홈페이지 방문이 꾸준하면 대개 문제없지만, 정지되면 대시보드에서 다시 켜야 합니다. 안정적으로 운영하려면 유료(Pro, 월 25달러 수준)를 검토하세요.
- 파일 저장소 1GB를 아끼기 위해: **긴 영상은 유튜브**, 주보는 PDF(1~3MB). 사진은 올릴 때 홈페이지가 자동으로 긴 변 1920px로 줄입니다.
- 직접 올리는 영상은 파일당 50MB까지입니다(무료 요금제 한도). 휴대폰 영상은 1분에 수십~백 MB가 넘을 수 있으니 **30초 내외** 또는 낮은 화질로 올리도록 안내하세요. 영상이 많아지면 1GB가 금방 찹니다 — 사용량은 대시보드 **Storage**에서 확인합니다.

---

## 8. 개인정보 · 저작권 체크리스트

- [ ] **개인정보처리방침** 공개 — `privacy.html` 초안의 "교회 확인 필요" 부분(책임자, 시행일, 저장 지역) 채우기
- [ ] 회원가입 시 수집 항목은 **성명·직함·소속 + 소셜 로그인 계정 정보(식별값, 이름, 이메일은 동의 시)** 만 (전화번호·주소·생년월일은 받지 않음). `privacy.html` 1·4항에 반영함
- [ ] **만 14세 미만은 가입 불가**로 설계했습니다 (14세 미만은 법정대리인 동의가 필요). 학생회 게시판은 교사와 14세 이상 학생만 이용하도록 안내
- [ ] 기도제목 게시판은 질병·가정사 등 민감한 내용이 올라올 수 있어 **성도 전용**으로 설정. 실명·병명은 본인 동의 후 올리도록 안내
- [ ] 사진 게시 시 얼굴이 나온 사람, 특히 어린이는 보호자 동의 받기
- [ ] **찬양 영상 저작권:** 성가대·찬양팀 영상을 유튜브에 올릴 때 곡 저작권(국내 음악저작권협회, CCLI 등) 확인 필요 — 교회가 가입한 라이선스 범위를 확인하세요
- [ ] 설교 영상·주보에 성도 개인정보(연락처, 병원 정보 등)가 들어가지 않았는지 확인

---

## 9. 남은 작업

| 작업 | 설명 |
|---|---|
| Supabase · 구글 · 카카오 · 네이버 설정 | 5장 순서대로 (교회 담당자가 직접 — 비밀키 입력 포함) |
| 네이버 로그인 실제 확인 | `naver-bridge`는 네이버·Supabase 문서 기준으로 만들었고 실제 왕복은 아직 확인 전입니다. 오류가 나면 화면 메시지와 함수 Logs를 알려 주세요 |
| 네이버 · 카카오 검수 | 네이버는 검수 통과 전엔 등록한 멤버 계정만 로그인됩니다 |
| 게시판 공개 범위 · 직함 목록 확정 | 2장 표와 직함 목록(`site/assets/data.js`의 `TITLES`)을 교회와 검토 |
| 메인 · 설교 페이지 연동 | DB 연결 후 `설교말씀` 최신 글이 메인 화면에 자동으로 나오도록 연결 |
| 회원 탈퇴 | 지금은 관리자가 Supabase **Authentication → Users**에서 삭제(글은 작성자 이름과 함께 남음). 자동 탈퇴 버튼은 필요 시 추가 |
| 갤러리형 게시판 | 사진 썸네일로 보이는 앨범 게시판 (필요 시) |
