// Mapa em memória para cooldown por usuário+tipo
const cooldownMap = new Map(); // key: `${userId}:${tipo}` -> timestamp (ms)

export function canRun(userId, tipo, cooldownSeconds) {
  const key = `${userId}:${tipo}`;
  const now = Date.now();
  const expiresAt = cooldownMap.get(key) || 0;
  if (now < expiresAt) {
    const remaining = Math.ceil((expiresAt - now) / 1000);
    return { allowed: false, remaining };
  }
  cooldownMap.set(key, now + cooldownSeconds * 1000);
  return { allowed: true, remaining: 0 };
}

export function clearCooldown(userId, tipo) {
  cooldownMap.delete(`${userId}:${tipo}`);
}
