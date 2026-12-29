// Only an existing member can look up a table. Never send the full save to the lobby.
export function campaignSummary(state, token, savedAt) {
  if (!state || typeof token !== 'string' || !token) return null;
  const member = Object.values(state.players).find(p => !p.kicked && p.token === token);
  if (!member) return null;
  const playing = state.phase === 'play';
  const scene = playing && state.scenes?.[state.scene]?.n;
  return {
    code: state.code,
    name: typeof state.name === 'string' ? state.name.slice(0, 100) : '',
    role: member.role === 'dm' ? 'dm' : 'player',
    phase: playing ? 'play' : 'setup',
    day: playing && Number.isInteger(state.time?.d) ? state.time.d : null,
    scene: typeof scene === 'string' ? scene.slice(0, 100) : '',
    round: playing && Number.isInteger(state.combat?.round) ? state.combat.round : null,
    savedAt: Number.isFinite(savedAt) ? savedAt : null
  };
}
