import type { OpeningSchedule } from "./openStatus.ts";

export type Role = "customer" | "restaurant" | "manager" | "staff";

export interface Profile {
  id: string;
  full_name: string;
  phone: string | null;
  avatar_url: string | null;
  marketing_opt_in: boolean;
  /** Fase B: só preenchida com consentimento (birth_date_consent_at). */
  birth_date?: string | null;
  birth_date_consent_at?: string | null;
  created_at: string;
}

export interface Restaurant {
  id: string;
  /** link opcional para avaliação no Google (convite a quem dá 4 ou 5) */
  google_review_url?: string | null;
  owner_id: string;
  /** marca da loja (Fase A): unidades da mesma marca compartilham o programa */
  brand_id: string;
  name: string;
  slug: string;
  category: string;
  description: string | null;
  address: string | null;
  city: string | null;
  cep?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  phone: string | null;
  instagram: string | null;
  brand_color: string;
  cover_url?: string | null;
  logo_url?: string | null;
  opening_hours: string | null;
  opening_schedule?: OpeningSchedule | null;
  /** meta de selos do mês, mostrada no Início */
  monthly_stamp_goal?: number | null;
  timezone: string;
  /** visitas por dia que o cartão do cliente aceita (1 a 10) */
  card_daily_visits?: number;
  is_active: boolean;
  /** Fase B: automações (reativação e aniversário). */
  reactivation_enabled?: boolean;
  reactivation_days?: number;
  reactivation_title?: string;
  reactivation_message?: string;
  reactivation_email?: boolean;
  /** lembretes automáticos; ausente enquanto o banco não tem a novidade */
  reminders_enabled?: boolean;
  birthday_enabled?: boolean;
  birthday_stamps?: number;
  /** Indique um amigo. */
  referral_enabled?: boolean;
  referral_referrer_stamps?: number;
  referral_friend_stamps?: number;
  /** Níveis de cliente. */
  tiers_enabled?: boolean;
  tier_silver_visits?: number;
  tier_gold_visits?: number;
  tier_silver_bonus?: number;
  tier_gold_bonus?: number;
  tier_diamond_visits?: number | null;
  tier_diamond_bonus?: number;
  created_at: string;
}

export interface Program {
  id: string;
  restaurant_id: string;
  brand_id: string;
  name: string;
  description: string | null;
  stamps_required: number;
  /** selos zeram após N meses sem visita; null = nunca vencem */
  stamps_expire_months?: number | null;
  stamp_label: string;
  is_default: boolean;
  is_active: boolean;
}

export interface Reward {
  id: string;
  restaurant_id: string;
  program_id: string;
  name: string;
  description: string | null;
  stamps_cost: number;
  stock: number | null;
  daily_limit?: number | null;
  customer_daily_limit?: number | null;
  is_active: boolean;
  sort_order: number;
  image_url?: string | null;
}

export interface Balance {
  id: string;
  customer_id: string;
  restaurant_id: string;
  program_id: string;
  balance: number;
  lifetime_earned: number;
  lifetime_spent: number;
  visits: number;
  first_visit_at: string | null;
  last_visit_at: string | null;
}

export type MovementKind = "earn" | "redeem" | "adjust" | "birthday" | "referral" | "tier" | "challenge";

export interface Movement {
  id: string;
  customer_id: string;
  restaurant_id: string;
  program_id: string;
  kind: MovementKind;
  delta: number;
  balance_after: number;
  sale_qr_id: string | null;
  redemption_id: string | null;
  note: string | null;
  created_at: string;
  restaurants?: Pick<Restaurant, "name" | "brand_color" | "slug" | "cover_url"> | null;
  /** Só nos resgates: recompensa ligada, para mostrar a foto no histórico. */
  redemptions?: { reward_name: string; rewards: { image_url: string | null } | null } | null;
}

export type RedemptionStatus = "pending" | "confirmed" | "expired" | "cancelled";

export interface Redemption {
  id: string;
  customer_id: string;
  restaurant_id: string;
  program_id: string;
  reward_id: string | null;
  reward_name: string;
  stamps_cost: number;
  code: string;
  token: string;
  status: RedemptionStatus;
  expires_at: string;
  confirmed_at: string | null;
  created_at: string;
  restaurants?: Pick<Restaurant, "name" | "brand_color" | "slug"> | null;
}

export type SaleQrStatus = "active" | "used" | "expired" | "cancelled";

export interface SaleQr {
  id: string;
  /** Quem gerou o QR: o dono ou um funcionário do caixa. */
  created_by?: string | null;
  counter_person_id?: string | null;
  restaurant_id: string;
  token: string;
  short_code: string;
  stamps: number;
  amount: number | null;
  note: string | null;
  status: SaleQrStatus;
  expires_at: string;
  created_at: string;
  used_at: string | null;
  used_by: string | null;
}

export type Channel = "push" | "whatsapp" | "email";
export type Audience = "all" | "inactive_30" | "near_reward" | "new_30" | "frequent" | "tier_gold" | "tier_diamond" | "at_risk";

export interface Campaign {
  id: string;
  restaurant_id: string;
  title: string;
  channel: Channel;
  audience: Audience;
  message: string;
  mechanics: string | null;
  duration_days: number | null;
  expected_impact: string | null;
  kpis: string[] | null;
  status: "draft" | "scheduled" | "sent" | "archived";
  scheduled_at: string | null;
  sent_at: string | null;
  recipients_count: number;
  /** Fase B: e-mails aceitos e recusados pelo provedor. */
  email_sent?: number;
  email_failed?: number;
  email_delivered?: number;
  email_opened?: number;
  email_bounced?: number;
  source: "manual" | "ai";
  created_at: string;
}

export interface Goals {
  restaurant_id: string;
  main_objective: string;
  target_audience: string | null;
  monthly_active_goal: number | null;
  return_rate_goal: number | null;
  avg_ticket: number | null;
  notes: string | null;
}

export interface AiSuggestion {
  title: string;
  channel: Channel;
  audience: Audience;
  message: string;
  how_it_works: string;
  duration_days: number;
  expected_impact: string;
  kpis: string[];
  rationale: string;
}

export interface Stats {
  ok: boolean;
  period_days: number;
  timezone: string;
  customers_total: number;
  active_customers: number;
  active_customers_prev: number;
  new_customers: number;
  returning_customers: number;
  return_rate: number | null;
  return_rate_prev: number | null;
  visits: number;
  visits_prev: number;
  stamps_issued: number;
  stamps_issued_prev: number;
  stamps_redeemed: number;
  avg_stamps_per_visit: number | null;
  redemptions_confirmed: number;
  redemptions_pending: number;
  sale_qr_created: number;
  sale_qr_used: number;
  inactive_customers: number;
  near_reward_customers: number;
  by_hour: number[];
  by_weekday: number[];
  daily: { date: string; stamps: number; visits: number }[];
  top_rewards: { name: string; count: number }[];
}

export interface CustomerRow {
  customer_id: string;
  full_name: string;
  phone: string | null;
  email: string | null;
  marketing_opt_in: boolean;
  balance: number;
  lifetime_earned: number;
  lifetime_spent: number;
  visits: number;
  first_visit_at: string | null;
  last_visit_at: string | null;
  redemptions: number;
  tier?: "bronze" | "silver" | "gold" | "diamond";
  visits_12m?: number;
}

export interface Notification {
  id: string;
  title: string;
  body: string;
  read_at: string | null;
  created_at: string;
}

export interface MenuItem {
  id: string;
  restaurant_id: string;
  name: string;
  description: string | null;
  price: number;
  image_url: string | null;
  active: boolean;
  created_at: string;
}
