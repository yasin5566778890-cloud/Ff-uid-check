// চালাতে: API_KEY="আপনার_key" node server.js   (Node 18+)
const http = require('http');
const fs = require('fs');
const path = require('path');

const BASE = process.env.API_BASE || 'https://api.leakstudiobd.com';
const KEY = process.env.API_KEY;
const REGIONS = ['BD', 'IND', 'SG', 'TH', 'VN', 'TW'];
const cache = new Map(); // কোটা বাঁচাতে ৫ মিনিট ক্যাশ

// প্রতিটি ফিচার: কোন পাথ, আর কী প্যারামিটার যাবে
const routes = {
  info:     (q) => ['/info',     { uid: q.uid, region: q.region }],
  stats:    (q) => ['/stats',    { uid: q.uid, region: q.region, mode: 'br', type: 'CAREER' }],
  bancheck: (q) => ['/bancheck', { uid: q.uid }],
  duo:      (q) => ['/duo',      { uid: q.uid, region: q.region }],
  guild:    (q) => ['/guild',    { id: q.uid, region: q.region }],
  search:   (q) => ['/search',   { keyword: q.keyword, region: q.region }],
  banner:   (q) => ['/banner/' + q.region, {}],
};

function send(res, code, type, body) {
  res.writeHead(code, { 'Content-Type': type + '; charset=utf-8' });
  res.end(body);
}
const json = (res, code, data) => send(res, code, 'application/json', JSON.stringify(data));

http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (!url.pathname.startsWith('/api/')) {
    return send(res, 200, 'text/html', fs.readFileSync(path.join(__dirname, 'index.html')));
  }
  const name = url.pathname.slice(5);
  if (!Object.hasOwn(routes, name)) return json(res, 404, { error: 'পাওয়া যায়নি' });

  const q = {
    uid: (url.searchParams.get('uid') || '').trim(),
    keyword: (url.searchParams.get('keyword') || '').trim(),
    region: url.searchParams.get('region') || 'BD',
  };
  if (!REGIONS.includes(q.region)) return json(res, 400, { error: 'ভুল রিজিয়ন' });
  if (name === 'search') {
    if (q.keyword.length < 3 || q.keyword.length > 20) return json(res, 400, { error: 'নাম ৩ থেকে ২০ অক্ষরের দিন' });
  } else if (name !== 'banner' && !/^\d{6,14}$/.test(q.uid)) {
    return json(res, 400, { error: 'সঠিক আইডি দিন (শুধু সংখ্যা)' });
  }
  if (!KEY) return json(res, 500, { error: 'API_KEY সেট করা হয়নি' });

  const [apiPath, params] = routes[name](q);
  const id = apiPath + JSON.stringify(params);
  const hit = cache.get(id);
  if (hit && Date.now() - hit.at < 300000) return json(res, 200, hit.data);

  try {
    const target = new URL(BASE + apiPath);
    target.search = new URLSearchParams({ ...params, key: KEY });
    const r = await fetch(target, { signal: AbortSignal.timeout(15000) });
    if (!r.ok) return json(res, 502, { error: 'API থেকে তথ্য পাওয়া যায়নি (' + r.status + ')' });
    const data = await r.json();
    delete data.api_usage;
    if (cache.size > 500) cache.clear();
    cache.set(id, { at: Date.now(), data });
    json(res, 200, data);
  } catch {
    json(res, 502, { error: 'API কাজ করছে না, পরে চেষ্টা করুন' });
  }
}).listen(process.env.PORT || 3000, () => console.log('Running'));
