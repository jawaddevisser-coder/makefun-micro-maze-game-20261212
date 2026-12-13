# CHECK — tes lokal EMBERDEEP (13 Des 2026)

## Logika inti (headless, Node, impor langsung `game/src/maze.js`)

Untuk level 1/2/3/5 dengan seed shot `2026-12-13#1`:

- Kunci selalu terjangkau tanpa melewati pintu (`toKey` 46/51/56/68 langkah).
- Exit tidak bisa dicapai tanpa melewati pintu terkunci: BFS dengan pintu
  diblokir menghasilkan `bypassDoor null` di semua level (loop braid tidak
  membypass pintu; sel exit disegel kecuali dari arah pintu).
- Solusi penuh ada di semua level (47/49/59/65 langkah); gems 14→22 dan
  traps 8→16 seiring level.

## Render + screenshot

- `node serve.ts 8123`, render asli headless Chromium 1280×720 untuk
  `?shot=start|play|key|win&seed=1`, dikonversi PNG→JPG (quality 84).
- Ukuran: 1-start.jpg 112.197 B, 2-play.jpg 98.637 B, 3-key.jpg 105.498 B,
  4-win.jpg 101.810 B — semua di bawah cap 262.144 B, sisi panjang 1280,
  sisi pendek 720.
- Inspeksi visual: cover menampilkan judul + maze + minimap 36% + timer;
  play menampilkan fog, kunci terlihat, beacon EXIT, minimap 66%, skor 250,
  gems 5/14, timer 01:12.6, steps 32; key menampilkan miner di depan pintu
  LOCKED + portal EXIT, checklist kunci tercentang, minimap 77%, hearts 2;
  win menampilkan breakdown skor level 2 (final 1188, 3 bintang) + minimap 74%.

## Tes gaya grader

- Entry disalin ke folder temp, dibuat read-only (`chmod -R a-w`), dijalankan
  sebagai user `nobody` dari `cwd=/` dengan `MAKEFUN_OUTPUT_DIR` ke folder
  kosong, dua kali.
- Kedua run exit 0; `diff -r` kedua output: **byte-identical**.
- Output: 7 file game + 4 screenshot + `dossier.json` 616.739 B; file mode
  0644, folder 0755 (output dir sendiri tidak disentuh).
- `vendor/makefun-game.ts` sha256 sama persis dengan kit
  (`dc671875…4376129`). Semua `game/src/*.js` lolos `node --check`.
  Tidak ada referensi `http` di dalam `game/` (offline penuh).
- `.makefun/freshness.json` tepat 287 byte, round drand 34774853.
