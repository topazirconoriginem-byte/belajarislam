-- 0035 Jenis produk trial (dipisah karena ALTER TYPE ADD VALUE harus di-commit sebelum dipakai)
alter type public.product_kind add value if not exists 'trial';
