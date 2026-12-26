// Notification rows carry a type plus params. Older rows can have the
// params missing or stored as text, so read them defensively and always
// show whatever message the row actually carries.
export function notificationParams(raw: unknown): Record<string, string | number> {
  let value = raw;
  if (typeof value === 'string') {
    try { value = JSON.parse(value); } catch { return { message: value as string }; }
  }
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const out: Record<string, string | number> = {};
  for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
    if (typeof item === 'string' || typeof item === 'number') out[key] = item;
  }
  return out;
}

export function notificationText(
  type: string,
  rawParams: unknown,
  translate: (key: string, params: Record<string, string | number>) => string | null,
): string {
  const params = notificationParams(rawParams);
  const line = translate(`notifications.types.${type}`, params)
    ?? translate('notifications.types.unknown', params)
    ?? 'لديك إشعار جديد.';
  const clean = line.replace(/\{\{[^}]+\}\}/g, '').replace(/\s+/g, ' ').replace(/ ([.،!?؟])/g, '$1').trim();
  const details = ['message', 'body', 'title', 'reason', 'note']
    .map((key) => params[key])
    .filter((value): value is string => typeof value === 'string' && value.trim().length > 0)
    .filter((value, index, all) => all.indexOf(value) === index && !clean.includes(value));
  return [clean, ...details].filter(Boolean).join(' ');
}
