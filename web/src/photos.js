// Real-world photos from free, key-less Wikimedia APIs (needs internet; silently does nothing offline):
//  - Wikimedia Commons geosearch: geotagged photos (often street / bus-stand views) near a stop's coordinates
//  - Wikipedia REST page summary: the lead photo + one-line description of a town
// Only public place names / coordinates are sent. Every photo is shown with its author + licence.
const cache = new Map();
const strip = (h) => String(h || '').replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
const timeout = (ms) => { const c = new AbortController(); setTimeout(() => c.abort(), ms); return c.signal; };

async function getJSON(url) {
  const r = await fetch(url, { signal: timeout(8000), headers: { Accept: 'application/json' } });
  if (!r.ok) throw new Error(r.status);
  return r.json();
}

export async function summary(title) {
  const key = 's:' + title;
  if (cache.has(key)) return cache.get(key);
  const p = (async () => {
    try {
      const j = await getJSON('https://en.wikipedia.org/api/rest_v1/page/summary/' + encodeURIComponent(title.replace(/ /g, '_')) + '?redirect=true');
      if (j.type === 'disambiguation' || !j.thumbnail) return null;
      return { img: j.thumbnail.source, title: j.title, text: j.description || strip(j.extract).slice(0, 120), credit: 'Wikipedia', url: j.content_urls && j.content_urls.desktop.page };
    } catch { return null; }
  })();
  cache.set(key, p);
  return p;
}

export async function nearby(ll, radius = 3000) {
  if (!ll) return null;
  const key = 'n:' + ll.map((v) => v.toFixed(3)).join(',');
  if (cache.has(key)) return cache.get(key);
  const p = (async () => {
    try {
      const u = 'https://commons.wikimedia.org/w/api.php?action=query&format=json&origin=*&generator=geosearch'
        + `&ggscoord=${ll[0]}|${ll[1]}&ggsradius=${radius}&ggsnamespace=6&ggslimit=20`
        + '&prop=imageinfo&iiprop=url|size|extmetadata&iiurlwidth=640';
      const j = await getJSON(u);
      const pages = Object.values((j.query && j.query.pages) || {});
      const ok = pages.map((pg) => ({ pg, ii: pg.imageinfo && pg.imageinfo[0] }))
        .filter(({ pg, ii }) => ii && /\.jpe?g$/i.test(pg.title) && ii.width >= 600 && ii.width > ii.height * 1.1 && !/map|logo|plan|diagram|sign|coat|flag/i.test(pg.title));
      if (!ok.length) return null;
      const { pg, ii } = ok[Math.floor(Math.random() * Math.min(ok.length, 5))];
      const m = ii.extmetadata || {};
      return { img: ii.thumburl || ii.url, title: strip(m.ObjectName && m.ObjectName.value) || pg.title.replace(/^File:|\.\w+$/g, ''), text: '', credit: `${strip(m.Artist && m.Artist.value).slice(0, 40) || 'Unknown'} · ${strip(m.LicenseShortName && m.LicenseShortName.value) || 'see Commons'} · Wikimedia Commons`, url: ii.descriptionurl };
    } catch { return null; }
  })();
  cache.set(key, p);
  return p;
}

// best photo for a stop: street-level near its coordinates, else the town's Wikipedia photo
export async function placePhoto(name, ll) {
  const clean = String(name).replace(/\b(ISBT|Stn|Station|Central|Bus Stand|Terminal|Otogar|Bus Station)\b/gi, '').trim();
  return (await nearby(ll)) || (await summary(clean)) || (clean.includes(' ') ? await summary(clean.split(' ')[0]) : null);
}
