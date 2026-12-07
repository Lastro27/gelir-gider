-- 20261204000005_seed_system_categories.sql
-- Varsayılan sistem kategorileri (13 Gider, 6 Gelir) — idempotent

INSERT INTO public.categories (user_id, name, type, color, icon, is_system)
VALUES
  (NULL, 'Market', 'expense', '#16a34a', 'shopping-cart', true),
  (NULL, 'Fatura', 'expense', '#ea580c', 'receipt', true),
  (NULL, 'Kira', 'expense', '#2563eb', 'home', true),
  (NULL, 'Ulaşım', 'expense', '#0891b2', 'bus', true),
  (NULL, 'Yemek', 'expense', '#f59e0b', 'utensils', true),
  (NULL, 'Sağlık', 'expense', '#dc2626', 'heart-pulse', true),
  (NULL, 'Eğlence', 'expense', '#db2777', 'film', true),
  (NULL, 'Alışveriş', 'expense', '#4f46e5', 'shopping-bag', true),
  (NULL, 'Eğitim', 'expense', '#0d9488', 'graduation-cap', true),
  (NULL, 'Araç', 'expense', '#475569', 'car', true),
  (NULL, 'Sigorta', 'expense', '#1d4ed8', 'shield-check', true),
  (NULL, 'Tatil', 'expense', '#0284c7', 'plane', true),
  (NULL, 'Diğer', 'expense', '#64748b', 'circle-dot', true),
  (NULL, 'Maaş', 'income', '#059669', 'briefcase', true),
  (NULL, 'Ek Gelir', 'income', '#10b981', 'plus-circle', true),
  (NULL, 'Freelance', 'income', '#0284c7', 'laptop', true),
  (NULL, 'Yatırım Geliri', 'income', '#2563eb', 'trending-up', true),
  (NULL, 'Kira Geliri', 'income', '#0d9488', 'building-2', true),
  (NULL, 'Diğer', 'income', '#64748b', 'circle-dot', true)
ON CONFLICT DO NOTHING;
