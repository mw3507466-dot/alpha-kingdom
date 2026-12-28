import type { TFunction } from 'i18next';

const MAP: Array<[string, string]> = [
  ['rank_requests_one_pending_uq', 'request_pending'],
  ['insufficient_funds', 'insufficient_funds'],
  ['no_reports', 'no_reports'],
  ['already_claimed', 'already_claimed'],
  ['already_requested', 'already_requested'],
  ['already_handled', 'already_handled'],
  ['use_shop_request', 'use_shop_request'],
  ['step_not_done', 'step_not_done'],
  ['already_answered', 'already_answered'],
  ['already_reported', 'already_reported'],
  ['cannot_report_self', 'cannot_report_self'],
  ['recipient_not_found', 'recipient_not_found'],
  ['self_transfer', 'self_transfer'],
  ['invalid_amount', 'invalid_amount'],
  ['account_restricted', 'account_restricted'],
  ['founder_protected', 'founder_protected'],
  ['insufficient_authority', 'insufficient_authority'],
  ['reason_required', 'reason_required'],
  ['invalid_rank', 'invalid_rank'],
  ['request_not_pending', 'request_not_pending'],
  ['cannot_review_own_request', 'cannot_review_own_request'],
  ['Invalid login credentials', 'invalid_credentials'],
  ['invalid_credentials', 'invalid_credentials'],
  ['local_user_not_found', 'local_user_not_found'],
  ['username_change_too_soon', 'username_change_too_soon'],
  ['username_held', 'username_held'],
  ['username_taken', 'username_taken'],
  ['email_taken', 'email_taken'],
  ['Email not confirmed', 'email_not_confirmed'],
  ['member_not_in_guild', 'member_not_in_guild'],
  ['invalid_guild', 'invalid_guild'],
  ['founder_role_not_grantable', 'founder_role_not_grantable'],
  ['cannot_modify_self', 'cannot_modify_self'],
  ['role_not_found', 'role_not_found'],
  ['member_not_registered', 'member_not_registered'],
  ['position_not_saved', 'position_not_saved'],
  ['user_not_found', 'user_not_found'],
  ['president_code_invalid', 'president_code_invalid'],
  ['kick_request_pending', 'kick_request_pending'],
  ['salary_not_due', 'salary_not_due'],
  ['no_salary', 'no_salary'],
  ['request_pending', 'request_pending'],
  ['already_warned', 'already_warned'],
  ['forbidden', 'forbidden'],
  ['row-level security', 'forbidden'],
];

// Supabase answers with a plain { code, message } object, not an Error,
// so read the message (and code) off the object instead of String()-ing it.
export function errorMessage(e: unknown): string {
  if (e instanceof Error) return e.message;
  if (e && typeof e === 'object') {
    const o = e as { message?: unknown; code?: unknown };
    return [o.code, o.message].filter((v) => typeof v === 'string').join(' ');
  }
  return String(e ?? '');
}

// The kingdom tables are not set up yet (or the network is gone): callers
// use this to fall back to the on-device stores instead of showing an error.
export function isBackendDown(e: unknown): boolean {
  return /PGRST20[25]|42P01|42883|could not find the (table|function)|does not exist|schema cache|failed to fetch|network|load failed/i.test(
    errorMessage(e),
  );
}

export function isNetworkError(e: unknown): boolean {
  return /failed to fetch|network|load failed/i.test(errorMessage(e));
}

export function errorText(e: unknown, t: TFunction): string {
  const msg = errorMessage(e);
  if (/failed to fetch|network|load failed/i.test(msg)) return t('errors.offline');
  if (isBackendDown(e)) return t('errors.backend_down');
  const hit = MAP.find(([needle]) => msg.includes(needle));
  return t(`errors.${hit ? hit[1] : 'generic'}`);
}
