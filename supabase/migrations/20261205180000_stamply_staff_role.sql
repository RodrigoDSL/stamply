-- Funcionários do caixa: novo papel. Em arquivo próprio porque um valor novo
-- de enum não pode ser usado na mesma transação em que foi criado.
alter type public.app_role add value if not exists 'staff';
