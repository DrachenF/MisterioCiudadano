export function killersCount(n) {
  return 1 + Math.floor((n - 3) / 7);
}

export function extrasCount(n) {
  return 1 + Math.floor((n - 3) / 7);
}

export function clueOptionsCount(n) {
  return 2 + (n >= 6) + (n >= 9) + (n >= 15) + (n >= 22);
}

export function getRoleCounts(n) {
  const asesinos = killersCount(n);
  const extras = extrasCount(n);
  const ciudadanos = Math.max(0, n - asesinos - extras);
  return { asesinos, extras, ciudadanos };
}

export function pickRandomRoles(playerIds, enabledExtras) {
  const total = playerIds.length;
  const { asesinos, extras } = getRoleCounts(total);
  const shuffled = [...playerIds].sort(() => Math.random() - 0.5);
  const killers = shuffled.slice(0, asesinos);
  const remaining = shuffled.slice(asesinos);
  const shuffledExtrasTypes = [...enabledExtras];
  if (shuffledExtrasTypes.length === 0) {
    shuffledExtrasTypes.push('policia');
  }
  const rolesByPlayer = {};
  let extraIndex = 0;
  for (let i = 0; i < extras && i < remaining.length; i += 1) {
    const role = shuffledExtrasTypes[extraIndex % shuffledExtrasTypes.length];
    rolesByPlayer[remaining[i]] = role;
    extraIndex += 1;
  }
  const assigned = [...killers, ...remaining.slice(0, extras)];
  remaining.slice(extras).forEach((id) => {
    rolesByPlayer[id] = 'ciudadano';
  });
  killers.forEach((id) => {
    rolesByPlayer[id] = 'asesino';
  });
  return rolesByPlayer;
}

export function getNextPhase(room) {
  if (room.phase === 'preclue') {
    if (room.preCluesRemaining > 1) return { phase: 'preclue', preCluesRemaining: room.preCluesRemaining - 1 };
    if (room.preCluesRemaining === 1) return { phase: 'role', preCluesRemaining: 0 };
  }
  if (room.phase === 'role') return { phase: 'resolve' };
  if (room.phase === 'resolve') return { phase: 'clue' };
  if (room.phase === 'clue') return { phase: 'vote' };
  if (room.phase === 'vote') return { phase: 'role', roundIndex: room.roundIndex + 1 };
  return { phase: 'role' };
}

export function determineWinners(room, players) {
  const alivePlayers = players.filter((p) => p.alive);
  const aliveKillers = alivePlayers.filter((p) => p.role === 'asesino');
  const aliveCitizens = alivePlayers.length - aliveKillers.length;
  if (aliveKillers.length === 0) {
    return 'Ciudadanos';
  }
  if (aliveKillers.length >= aliveCitizens) {
    return 'Asesinos';
  }
  return null;
}
