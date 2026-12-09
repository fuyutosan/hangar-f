// /ads.txt を ads-config.json の client から作る（IDは1か所だけに置くため）。
// client が空・形ちがいのあいだは 404 を返す（中身の無い ads.txt を出さない）。
export async function onRequestGet({ request, env }) {
  try {
    const r = await env.ASSETS.fetch(new URL('/ads-config.json', request.url));
    if (r.ok) {
      const c = await r.json();
      const client = String(c.client || '').trim();
      if (/^ca-pub-\d{10,20}$/.test(client)) {
        const pub = client.replace(/^ca-/, '');
        return new Response(`google.com, ${pub}, DIRECT, f08c47fec0942fa0\n`, {
          headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'public, max-age=3600' },
        });
      }
    }
  } catch (e) {}
  return new Response('not found\n', { status: 404, headers: { 'content-type': 'text/plain; charset=utf-8' } });
}
