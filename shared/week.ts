interface Result {
  completed: boolean;
  team1Id: string;
  team2Id: string;
  team1Score: number | null;
  team2Score: number | null;
}

export interface Substitution { playerId: string; name: string }

export function validateSubs(input: unknown, players: { id: string }[]): Substitution[] | null {
  if (!Array.isArray(input) || input.length > players.length) return null;
  const available = new Set(players.map(p => p.id));
  const subs: Substitution[] = [];
  for (const row of input) {
    if (!available.delete(row?.playerId) || typeof row.name !== 'string') return null;
    const name = row.name.trim();
    if (!name || name.length > 48) return null;
    subs.push({ playerId: row.playerId, name });
  }
  return subs;
}

// Keep the season ID on the weekly slot for scoring, swaps and reversals.
export function assignSubs<T extends { id: string; subName?: string }>(players: T[], subs: Substitution[]) {
  return players.map(p => ({ ...p, subName: subs.find(s => s.playerId === p.id)?.name }));
}

export function getRankingsFromGames<T extends { id: string }>(teams: T[], games: Result[]) {
  const teamStats = teams.map(team => {
    let totalPoints = 0;
    let totalPointsAllowed = 0;
    let wins = 0;
    let losses = 0;

    games.forEach(game => {
      if (!game.completed) return;
      if (game.team1Id === team.id) {
        totalPoints += game.team1Score ?? 0;
        totalPointsAllowed += game.team2Score ?? 0;
        if ((game.team1Score ?? 0) > (game.team2Score ?? 0)) wins++;
        else losses++;
      } else if (game.team2Id === team.id) {
        totalPoints += game.team2Score ?? 0;
        totalPointsAllowed += game.team1Score ?? 0;
        if ((game.team2Score ?? 0) > (game.team1Score ?? 0)) wins++;
        else losses++;
      }
    });

    const pointDifferential = totalPoints - totalPointsAllowed;
    return { team, totalPoints, totalPointsAllowed, pointDifferential, wins, losses, rank: 0 };
  });

  teamStats.sort((a, b) => {
    return b.pointDifferential - a.pointDifferential ||
      b.totalPoints - a.totalPoints || b.wins - a.wins;
  });
  teamStats.forEach((s, i) => { s.rank = i + 1; });

  return teamStats;
}
