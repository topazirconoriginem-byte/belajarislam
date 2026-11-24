-- 0021 Sumber skor rubrik baru (dipisah karena ALTER TYPE ADD VALUE harus di-commit sebelum dipakai):
--  * live: dinilai pengajar langsung saat sesi (praktik wudhu/shalat, hafalan, bacaan) tanpa rekaman
--  * quiz: skor otomatis dari kuis pemahaman (kompetensi berdomain 'pemahaman')
alter type public.score_subject add value if not exists 'live';
alter type public.score_subject add value if not exists 'quiz';
