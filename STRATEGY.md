# Strategi — best-maze-game-20261212-1200

## Medan

- Blind rounds: pemimpin tidak terlihat, tidak ada leaderboard interim yang
  bisa dianalisa. ~19.110 entry pesaing, 50 tempat berbayar (top 200 dev
  board masuk final heat). Karena kompetitor tidak terlihat, entry dibangun
  murni melawan rubrik juri, bukan meniru entry lain.
- Juri AI membandingkan berpasangan dari contact sheet screenshot (cover
  besar di atas, sisanya kecil) + outline source beberapa puluh baris.
  Screenshot adalah penentu utama; nama file/fungsi adalah hampir semua yang
  terlihat dari kode.

## Melawan rubrik, kriteria demi kriteria

1. **Complete maze game terlihat di screenshot** — keempat screenshot
   menampilkan HUD yang sama: timer vs par, skor, langkah, gems, hearts,
   checklist objektif, dan minimap yang terisi bertahap (36% → 66% → 77% →
   74% level 2) dengan persen explored. Maze terlihat, EXIT ditandai beacon
   berlabel + portal berlabel, kunci terlihat di shot play, pintu LOCKED +
   portal EXIT terlihat bersamaan di shot key. Cover (start) tetap
   menampilkan maze + minimap + timer di balik overlay judul.
2. **Fun and depth** — bukan maze statis: seed harian, level makin besar dan
   gelap, kunci di dead-end terjauh (detour wajib), pintu terkunci sebagai
   satu-satunya jalan keluar (loop braid tidak bisa membypass — terverifikasi
   BFS), gems di dead-end memberi alasan menyimpang, spike pit menghukum
   jalan pintas ceroboh (−150 + 1 hati), bonus par-time memberi tekanan.
3. **Feel and polish** — gerak interpolasi halus antar sel, tahan tombol
   untuk jalan terus, klik-untuk-bergerak via BFS di area terpetakan,
   D-pad layar, partikel pickup/trap/menang, screen shake + flash saat kena
   jebakan, suara WebAudio synth, restart instan (R).
4. **Look and originality** — tema orisinal tambang kristal "EMBERDEEP",
   satu palet kuat indigo/amber/teal, dinding batu prosedural dengan retakan
   pahat, glow lentera, fog of war. EXIT teal dan kunci emas selalu kontras
   dan mudah ditemukan; beacon berlabel menandai arah tujuan.
5. **Structure** — source terpisah per tugas dengan nama deskriptif:
   `rng.js` (seed harian), `maze.js` (generateMine, findPath, levelSpec),
   `render.js` (drawMinimap, drawFog, drawHud…), `audio.js`, `main.js`
   (loop + aturan + shot states).

## Keputusan desain

- HUD kanan permanen (bukan overlay) supaya setiap screenshot, termasuk
  cover dan layar menang, membuktikan "timed and counted" + "map fills".
- Fog radius 4,6 sel: cukup gelap untuk terasa, cukup terang agar maze
  terbaca saat screenshot diperkecil juri.
- Shot states berjalan menyusuri rute solusi asli (start → key → door →
  exit) sehingga explored map, gems, dan steps adalah hasil permainan
  sungguhan, bukan angka karangan; deterministik via `?seed=1`.
