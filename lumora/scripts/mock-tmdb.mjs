// Tiny fake TMDB for trying the UI without API keys:  node scripts/mock-tmdb.mjs
// Then in .env.local:  TMDB_READ_ACCESS_TOKEN=mock  TMDB_API_BASE=http://localhost:4010/3  NEXT_PUBLIC_TMDB_IMAGE_BASE=http://localhost:4010/t/p
import http from "node:http";

const GENRES = [[28, "Action"], [12, "Adventure"], [35, "Comedy"], [18, "Drama"], [878, "Science Fiction"], [27, "Horror"]];
const WORDS = ["Midnight", "Echo", "Horizon", "Crimson", "Silent", "Orbit", "Neon", "Paper", "Glass", "Ember", "Tide", "Atlas", "Velvet", "Static", "Summit"];
const NOUNS = ["Protocol", "Garden", "Run", "Kingdom", "Signal", "Harbor", "Letters", "Engine", "Frontier", "Machine", "Theory", "Winter"];
const rnd = (s) => { let x = Math.sin(s) * 10000; return x - Math.floor(x); };
const mk = (id, tv) => ({
  id, [tv ? "name" : "title"]: `${WORDS[id % WORDS.length]} ${NOUNS[(id * 7) % NOUNS.length]}`, overview: "A gripping story of ambition, loyalty and impossible choices, told across a world on the edge. ".repeat(2).trim(),
  poster_path: `/p${id}.jpg`, backdrop_path: `/b${id}.jpg`, [tv ? "first_air_date" : "release_date"]: `${2015 + (id % 11)}-0${1 + (id % 9)}-1${id % 9}`,
  vote_average: Math.round((5.5 + rnd(id) * 4) * 10) / 10, vote_count: 500 + id * 37, popularity: 100 - id, original_language: "en", genre_ids: [GENRES[id % 6][0]], adult: false,
});
const MOVIES = Array.from({ length: 60 }, (_, i) => mk(100 + i, false));
const SHOWS = Array.from({ length: 40 }, (_, i) => mk(500 + i, true));
const page = (list, p) => ({ page: p, total_pages: 3, total_results: list.length * 3, results: list.slice(((p - 1) * 20) % list.length, ((p - 1) * 20) % list.length + 20) });
const credits = (id) => ({ cast: Array.from({ length: 12 }, (_, i) => ({ id: 9000 + ((id + i) % 30), name: `${["Ava", "Liam", "Noor", "Kai", "Mira", "Omar"][i % 6]} ${["Stone", "Reyes", "Okafor", "Lind", "Park"][(id + i) % 5]}`, character: `Character ${i + 1}`, profile_path: `/a${(id + i) % 30}.jpg`, known_for_department: "Acting" })), crew: [{ id: 8000, name: "Jo Marlowe", job: "Director", profile_path: null }] });
const detail = (base, tv) => ({
  ...base, genres: GENRES.filter(([g]) => g === base.genre_ids[0] || g === 18).map(([id, name]) => ({ id, name })), tagline: "Some stories choose you.", runtime: 90 + (base.id % 60), status: tv ? "Returning Series" : "Released",
  imdb_id: `tt${base.id}`, credits: credits(base.id), similar: { results: (tv ? SHOWS : MOVIES).slice(5, 15) }, external_ids: { imdb_id: `tt${base.id}` }, images: { logos: [] },
  videos: { results: [{ site: "YouTube", type: "Trailer", official: true, key: "dQw4w9WgXcQ" }] }, spoken_languages: [{ iso_639_1: "en" }],
  ...(tv ? { number_of_seasons: 3, number_of_episodes: 24, created_by: [{ name: "Jo Marlowe" }], networks: [{ name: "Lumora Originals" }], episode_run_time: [48], last_air_date: "2025-05-01", seasons: [1, 2, 3].map((n) => ({ id: base.id * 10 + n, season_number: n, name: `Season ${n}`, overview: "", poster_path: `/p${base.id}.jpg`, air_date: `${2020 + n}-01-01`, episode_count: 8 })) } : {}),
});
const svg = (kind, key) => {
  const h = (parseInt(key.replace(/\D/g, "") || "1", 10) * 47) % 360;
  const [w, hh] = kind === "b" ? [1280, 720] : kind === "a" ? [185, 278] : [500, 750];
  const item = [...MOVIES, ...SHOWS].find((m) => m.id === parseInt(key.replace(/\D/g, ""), 10));
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${hh}" viewBox="0 0 ${w} ${hh}"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(${h},60%,35%)"/><stop offset="1" stop-color="hsl(${(h + 60) % 360},70%,12%)"/></linearGradient></defs><rect width="100%" height="100%" fill="url(#g)"/><circle cx="${w * 0.75}" cy="${hh * 0.3}" r="${w * 0.18}" fill="hsla(${h + 30},80%,70%,.25)"/>${kind === "a" ? `<circle cx="92" cy="110" r="50" fill="rgba(255,255,255,.3)"/>` : `<text x="50%" y="${kind === "b" ? "55%" : "78%"}" fill="white" font-family="sans-serif" font-weight="700" font-size="${w / 12}" text-anchor="middle">${item ? (item.title ?? item.name) : ""}</text>`}</svg>`;
};
const json = (res, data) => { res.writeHead(200, { "content-type": "application/json" }); res.end(JSON.stringify(data)); };

http.createServer((req, res) => {
  const u = new URL(req.url, "http://x");
  const path = u.pathname.replace(/^\/3/, "");
  const p = Number(u.searchParams.get("page") || 1);
  let m;
  if ((m = path.match(/^\/t\/p\/[^/]+\/([pba])(\d+)\.jpg$/))) { res.writeHead(200, { "content-type": "image/svg+xml", "access-control-allow-origin": "*" }); return res.end(svg(m[1], m[1] + m[2])); }
  if (/^\/trending\/movie|^\/movie\/(popular|top_rated|upcoming|now_playing)/.test(path)) return json(res, page(MOVIES, p));
  if (/^\/trending\/tv|^\/tv\/(popular|top_rated|on_the_air)/.test(path)) return json(res, page(SHOWS, p));
  if (path === "/discover/movie") { const g = Number(u.searchParams.get("with_genres")); return json(res, page(g ? MOVIES.filter((x) => x.genre_ids[0] === g) : MOVIES, p)); }
  if (path === "/discover/tv") return json(res, page(SHOWS, p));
  if (path === "/genre/movie/list" || path === "/genre/tv/list") return json(res, { genres: GENRES.map(([id, name]) => ({ id, name })) });
  if (path === "/configuration") return json(res, { images: {} });
  if (path === "/search/multi") { const q = (u.searchParams.get("query") || "").toLowerCase(); const hits = [...MOVIES.map((x) => ({ ...x, media_type: "movie" })), ...SHOWS.map((x) => ({ ...x, media_type: "tv" }))].filter((x) => (x.title ?? x.name).toLowerCase().includes(q)); return json(res, { page: 1, total_pages: 1, total_results: hits.length, results: hits }); }
  if (path === "/search/person") return json(res, { results: [{ id: 9001, name: "Ava Reyes", profile_path: "/a1.jpg", known_for_department: "Acting" }] });
  if ((m = path.match(/^\/person\/(\d+)$/))) return json(res, { id: +m[1], name: "Ava Reyes", biography: "An acclaimed performer known for intense dramatic roles.", birthday: "1988-04-12", place_of_birth: "Lisbon, Portugal", profile_path: "/a1.jpg", known_for_department: "Acting", combined_credits: { cast: [...MOVIES.slice(0, 8).map((x) => ({ ...x, media_type: "movie" })), ...SHOWS.slice(0, 4).map((x) => ({ ...x, media_type: "tv" }))], crew: [] } });
  if ((m = path.match(/^\/movie\/(\d+)$/))) { const b = MOVIES.find((x) => x.id === +m[1]); return b ? json(res, detail(b, false)) : (res.writeHead(404), res.end("{}")); }
  if ((m = path.match(/^\/tv\/(\d+)\/season\/(\d+)$/))) return json(res, { episodes: Array.from({ length: 8 }, (_, i) => ({ id: +m[1] * 100 + i, season_number: +m[2], episode_number: i + 1, name: `Episode ${i + 1}: ${WORDS[(i * 3) % WORDS.length]}`, overview: "The stakes rise as old allies reveal their true motives.", still_path: `/b${m[1]}.jpg`, air_date: `2024-0${1 + (i % 9)}-10`, runtime: 47, vote_average: 7.6 })) });
  if ((m = path.match(/^\/tv\/(\d+)$/))) { const b = SHOWS.find((x) => x.id === +m[1]); return b ? json(res, detail(b, true)) : (res.writeHead(404), res.end("{}")); }
  res.writeHead(404); res.end("{}");
}).listen(4010, () => console.log("Mock TMDB on http://localhost:4010"));
