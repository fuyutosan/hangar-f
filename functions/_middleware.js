// 古いアドレス（hangar-f.pages.dev）に来た人を 新しいアドレスへ送る（301・パスと ? 以降を保つ）
export async function onRequest({ request, next }) {
  const u = new URL(request.url);
  if (u.hostname === 'hangar-f.pages.dev') {
    u.hostname = 'sasanoha-land.pages.dev';
    return Response.redirect(u.toString(), 301);
  }
  return next();
}
