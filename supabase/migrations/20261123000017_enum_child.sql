-- =============================================================================
-- 0017 Nilai enum baru untuk segmen anak (3–6 th). Dipisah dari migrasi berikutnya karena
-- nilai enum baru tidak boleh dipakai dalam transaksi yang sama dengan `add value`.
-- =============================================================================
alter type public.segment add value if not exists 'child';
alter type public.account_type add value if not exists 'child';
