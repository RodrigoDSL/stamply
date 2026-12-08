-- Corrige o 403 em "Salvar automações": as colunas de indicação (20261206170000) e de níveis
-- (20261206180000) foram criadas sem grant de UPDATE por coluna, e a tela envia todas juntas.
-- Só o grant: a política rest_update (id = my_restaurant_id()) continua limitando à própria loja,
-- e os CHECKs das colunas continuam validando os valores.
grant update (referral_enabled, referral_referrer_stamps, referral_friend_stamps,
              tiers_enabled, tier_silver_visits, tier_gold_visits, tier_silver_bonus, tier_gold_bonus)
  on public.restaurants to authenticated;

notify pgrst, 'reload schema';
