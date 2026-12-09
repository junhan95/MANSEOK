// 네이버 로그인 ↔ Supabase 연결용 다리 (Supabase Edge Function)
//
// 왜 필요한가
//   Supabase 는 네이버를 기본 로그인으로 지원하지 않아 "사용자 지정 OAuth2 제공자(custom:naver)"로 등록합니다.
//   그런데 네이버는 표준과 두 군데가 달라서 이 함수가 중간에서 맞춰 줍니다.
//     1) 토큰 발급(/token): 네이버는 state 값을 요구하고, PKCE(code_verifier)를 쓰지 않음
//     2) 회원 정보(/userinfo): 네이버는 { response: { id, name, email, ... } } 형태로 주는데
//        Supabase 는 표준 OIDC 형태 { sub, name, email, ... } 를 기대함
//
// 이 함수는 비밀값을 저장하지 않습니다. Supabase 가 보낸 client_id / client_secret 을 네이버에 그대로 전달만 합니다.
//
// 배포:  npx supabase functions deploy naver-bridge --no-verify-jwt --project-ref <프로젝트ID>
// Supabase 대시보드의 custom:naver 설정
//   Authorization URL : https://nid.naver.com/oauth2.0/authorize
//   Token URL         : https://<프로젝트ID>.supabase.co/functions/v1/naver-bridge/token
//   UserInfo URL      : https://<프로젝트ID>.supabase.co/functions/v1/naver-bridge/userinfo

const NAVER_TOKEN = "https://nid.naver.com/oauth2.0/token";
const NAVER_ME = "https://openapi.naver.com/v1/nid/me";

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
}

async function readForm(req: Request): Promise<URLSearchParams> {
  const type = req.headers.get("content-type") ?? "";
  if (type.includes("application/json")) {
    const o = (await req.json()) as Record<string, string>;
    return new URLSearchParams(o);
  }
  return new URLSearchParams(await req.text());
}

// Supabase → (이 함수) → 네이버 토큰 발급
async function token(req: Request): Promise<Response> {
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  const inp = await readForm(req);

  // client_id/secret 은 본문 또는 Basic 인증 헤더로 올 수 있음
  let clientId = inp.get("client_id") ?? "";
  let clientSecret = inp.get("client_secret") ?? "";
  const auth = req.headers.get("authorization") ?? "";
  if ((!clientId || !clientSecret) && auth.toLowerCase().startsWith("basic ")) {
    const [id, secret] = atob(auth.slice(6)).split(":");
    clientId ||= decodeURIComponent(id ?? "");
    clientSecret ||= decodeURIComponent(secret ?? "");
  }

  const grant = inp.get("grant_type") ?? "authorization_code";
  const out = new URLSearchParams({ grant_type: grant, client_id: clientId, client_secret: clientSecret });
  if (grant === "authorization_code") {
    out.set("code", inp.get("code") ?? "");
    // 네이버는 state 를 필수로 받음. Supabase 가 이미 자체 state 로 위조 요청을 검사하므로 고정값 전달.
    out.set("state", inp.get("state") ?? "supabase");
  } else if (grant === "refresh_token") {
    out.set("refresh_token", inp.get("refresh_token") ?? "");
  }
  // code_verifier(PKCE) 는 네이버가 지원하지 않아 전달하지 않음

  const r = await fetch(NAVER_TOKEN, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded;charset=utf-8" },
    body: out,
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok || data.error) {
    return json({ error: data.error ?? "naver_token_failed", error_description: data.error_description ?? "" }, 400);
  }
  return json({
    access_token: data.access_token,
    refresh_token: data.refresh_token,
    token_type: "Bearer",
    expires_in: Number(data.expires_in) || 3600,
  });
}

// Supabase → (이 함수) → 네이버 회원 정보, 표준 OIDC 형태로 바꿔서 돌려줌
async function userinfo(req: Request): Promise<Response> {
  const auth = req.headers.get("authorization") ?? "";
  if (!auth.toLowerCase().startsWith("bearer ")) return json({ error: "missing_token" }, 401);
  const r = await fetch(NAVER_ME, { headers: { authorization: auth } });
  const data = await r.json().catch(() => ({}));
  const p = data?.response;
  if (!r.ok || data.resultcode !== "00" || !p?.id) {
    return json({ error: "naver_userinfo_failed", message: data?.message ?? "" }, 401);
  }
  return json({
    sub: String(p.id),
    name: p.name ?? p.nickname ?? "",
    nickname: p.nickname ?? "",
    email: p.email ?? undefined,
    // 네이버는 확인된 계정 이메일만 제공
    email_verified: Boolean(p.email),
    picture: p.profile_image ?? undefined,
  });
}

Deno.serve((req: Request) => {
  const path = new URL(req.url).pathname.replace(/\/+$/, "");
  if (path.endsWith("/token")) return token(req);
  if (path.endsWith("/userinfo")) return userinfo(req);
  return json({ ok: true, service: "naver-bridge", endpoints: ["/token", "/userinfo"] });
});
