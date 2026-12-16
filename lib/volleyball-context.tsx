import { getRankingsFromGames, type Substitution } from '../shared/week';
import React, { createContext, useContext, useState, useEffect, useCallback, useMemo, ReactNode } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { apiRequest } from './query-client';

export type Position = 'Setter' | 'Hitter' | 'Libero' | 'Defender';

export interface Player {
  subName?: string;
  id: string;
  name: string;
  position: Position;
  seasonWins: number;
  seasonPoints: number;
  seasonLosses: number;
}

export interface Team {
  id: string;
  name: string;
  players: Player[];
}

export interface Game {
  id: string;
  team1Id: string;
  team2Id: string;
  team1Score: number | null;
  team2Score: number | null;
  completed: boolean;
  round: 'roundRobin' | 'semifinal' | 'final';
  label?: string;
}

export type WeekPhase = 'roundRobin' | 'semifinals' | 'finals' | 'complete';

export interface WeekData {
  teams: Team[];
  games: Game[];
  semifinalGames: Game[];
  finalGames: Game[];
  weekNumber: number;
  phase: WeekPhase;
}

export interface WeekHistoryEntry {
  weekNumber: number;
  teams: Team[];
  games: Game[];
  semifinalGames: Game[];
  finalGames: Game[];
  rankings: Array<{ teamName: string; totalPoints: number; wins: number; losses: number; rank: number }>;
  videoUrl?: string;
}

export type LeagueFormat = 'roundRobin' | 'ladder';

export interface LeagueSettings {
  playersPerTeam: number;
  numTeams: number;
  format: LeagueFormat;
}

export interface LadderCourt {
  courtNumber: number;
  team1Id: string;
  team2Id: string;
  game: Game;
}

export interface LadderRound {
  roundNumber: number;
  courts: LadderCourt[];
  completed: boolean;
}

export interface LadderWeekData {
  teams: Team[];
  rounds: LadderRound[];
  currentRound: number;
  totalRounds: number;
  teamPoints: Record<string, number>;
  weekNumber: number;
  phase: 'playing' | 'complete';
}

interface LeagueInfo {
  id: number;
  name: string;
  joinCode: string;
}

interface VolleyballContextValue {
  players: Player[];
  currentWeek: WeekData | null;
  ladderWeek: LadderWeekData | null;
  history: WeekHistoryEntry[];
  isLoading: boolean;
  league: LeagueInfo | null;
  settings: LeagueSettings;
  updatePlayerName: (id: string, name: string) => void;
  photos: Record<string, string>;
  savePhoto: (id: string, photo: string | null) => Promise<void>;
  saveSubs: (teamId: string, subs: Substitution[]) => Promise<void>;
  generateNewWeek: (subs?: Substitution[]) => Promise<void>;
  swapPlayers: (player1Id: string, team1Id: string, player2Id: string, team2Id: string) => void;
  swapLadderCourtTeams: (roundNumber: number, courtANumber: number, teamAId: string, courtBNumber: number, teamBId: string) => void;
  submitScore: (gameId: string, team1Score: number, team2Score: number, round: 'roundRobin' | 'semifinal' | 'final') => void;
  undoScore: (gameId: string, round: 'roundRobin' | 'semifinal' | 'final') => void;
  submitLadderScore: (roundNumber: number, courtNumber: number, team1Score: number, team2Score: number) => void;
  undoLadderScore: (roundNumber: number, courtNumber: number) => void;
  advanceLadderRound: () => void;
  resetSeason: () => void;
  resetCurrentWeek: () => void;
  updateVideoUrl: (weekNumber: number, videoUrl: string | null) => void;
  getTeamRankings: () => Array<{ team: Team; totalPoints: number; totalPointsAllowed: number; pointDifferential: number; wins: number; losses: number; rank: number }>;
  getPlayerStandings: () => Player[];
  createLeague: (name: string, playersPerTeam?: number, numTeams?: number, format?: LeagueFormat) => Promise<void>;
  joinLeague: (code: string) => Promise<void>;
  leaveLeague: () => void;
  refreshData: () => Promise<void>;
}

const VolleyballContext = createContext<VolleyballContextValue | null>(null);

const LEAGUE_KEY = 'vb_league_info';
const DEFAULT_SETTINGS: LeagueSettings = { playersPerTeam: 4, numTeams: 4, format: 'roundRobin' };

export function getTeamDisplayName(team: Team): string {
  const first = team.players[0];
  if (first && first.name.trim()) {
    return `${team.name} - ${first.subName || first.name}`;
  }
  return team.name;
}

export function VolleyballProvider({ children }: { children: ReactNode }) {
  const [photos, setPhotos] = useState<Record<string, string>>({});
  const [players, setPlayers] = useState<Player[]>([]);
  const [currentWeek, setCurrentWeek] = useState<WeekData | null>(null);
  const [ladderWeek, setLadderWeek] = useState<LadderWeekData | null>(null);
  const [history, setHistory] = useState<WeekHistoryEntry[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [league, setLeague] = useState<LeagueInfo | null>(null);
  const [settings, setSettings] = useState<LeagueSettings>(DEFAULT_SETTINGS);

  useEffect(() => {
    loadLeague();
  }, []);

  const loadLeague = async () => {
    try {
      const stored = await AsyncStorage.getItem(LEAGUE_KEY);
      if (stored) {
        const leagueInfo: LeagueInfo = JSON.parse(stored);
        setLeague(leagueInfo);
        await fetchLeagueData(leagueInfo.id, leagueInfo.joinCode);
      }
    } catch (e) {
      console.error('Failed to load league:', e);
    } finally {
      setIsLoading(false);
    }
  };

  const fetchLeagueData = async (leagueId: number, code: string) => {
    try {
      const res = await apiRequest('GET', `/api/leagues/${leagueId}`, undefined, code);
      const data = await res.json();
      setPhotos(data.photos || {});
      setPlayers(data.players || []);
      setCurrentWeek(data.currentWeek || null);
      setLadderWeek(data.ladderWeek || null);
      setHistory(data.history || []);
      const s = data.settings || DEFAULT_SETTINGS;
      setSettings({ ...DEFAULT_SETTINGS, ...s });
    } catch (e) {
      console.error('[VB] Failed to fetch league data:', e);
    }
  };

  const refreshData = useCallback(async () => {
    if (league) {
      await fetchLeagueData(league.id, league.joinCode);
    }
  }, [league]);

  const createLeague = useCallback(async (name: string, playersPerTeam?: number, numTeams?: number, format?: LeagueFormat) => {
    const body: any = { name };
    if (playersPerTeam != null) body.playersPerTeam = playersPerTeam;
    if (numTeams != null) body.numTeams = numTeams;
    if (format) body.format = format;
    const res = await apiRequest('POST', '/api/leagues', body);
    const data = await res.json();
    const leagueInfo: LeagueInfo = { id: data.id, name: data.name, joinCode: data.joinCode };
    setLeague(leagueInfo);
    await AsyncStorage.setItem(LEAGUE_KEY, JSON.stringify(leagueInfo));
    await fetchLeagueData(leagueInfo.id, leagueInfo.joinCode);
  }, []);

  const joinLeague = useCallback(async (code: string) => {
    const res = await apiRequest('POST', '/api/leagues/join', { code });
    const data = await res.json();
    const leagueInfo: LeagueInfo = { id: data.id, name: data.name, joinCode: data.joinCode };
    setLeague(leagueInfo);
    await AsyncStorage.setItem(LEAGUE_KEY, JSON.stringify(leagueInfo));
    await fetchLeagueData(leagueInfo.id, leagueInfo.joinCode);
  }, []);

  const leaveLeague = useCallback(() => {
    setPhotos({});
    setLeague(null);
    setPlayers([]);
    setCurrentWeek(null);
    setLadderWeek(null);
    setHistory([]);
    setSettings(DEFAULT_SETTINGS);
    AsyncStorage.removeItem(LEAGUE_KEY);
  }, []);

  const updatePlayerName = useCallback((id: string, name: string) => {
    if (!league) return;
    setPlayers(prev => prev.map(p => p.id === id ? { ...p, name } : p));
    setCurrentWeek(prev => {
      if (!prev) return null;
      return {
        ...prev,
        teams: prev.teams.map(team => ({
          ...team,
          players: team.players.map(tp => tp.id === id ? { ...tp, name } : tp),
        })),
      };
    });
    apiRequest('PUT', `/api/leagues/${league.id}/players/${id}`, { name }).catch(console.error);
  }, [league]);

  const savePhoto = useCallback(async (id: string, photo: string | null) => {
    if (!league) throw new Error('No league');
    await apiRequest('PUT', `/api/leagues/${league.id}/players/${id}/photo`, { photo }, league.joinCode);
    setPhotos(prev => {
      const next = { ...prev };
      if (photo) next[id] = photo;
      else delete next[id];
      return next;
    });
  }, [league]);

  const saveSubs = useCallback(async (teamId: string, subs: Substitution[]) => {
    if (!league) throw new Error('No league');
    const res = await apiRequest('PUT', `/api/leagues/${league.id}/substitutions`, { teamId, subs }, league.joinCode);
    const data = await res.json();
    setCurrentWeek(data.currentWeek || null);
    setLadderWeek(data.ladderWeek || null);
  }, [league]);

  const generateNewWeek = useCallback(async (subs: Substitution[] = []) => {
    if (!league) throw new Error('No league');
    const res = await apiRequest('POST', `/api/leagues/${league.id}/generate-week`, { subs });
    const data = await res.json();
    setCurrentWeek(data.currentWeek || null);
    setLadderWeek(data.ladderWeek || null);
    setHistory(data.history || []);
  }, [league]);

  const swapPlayers = useCallback(async (player1Id: string, team1Id: string, player2Id: string, team2Id: string) => {
    if (!league) return;
    try {
      const res = await apiRequest('POST', `/api/leagues/${league.id}/swap-players`, {
        player1Id, team1Id, player2Id, team2Id,
      });
      const data = await res.json();
      if (data.ladderWeek) {
        setLadderWeek(data.ladderWeek);
      } else {
        setCurrentWeek(data.currentWeek);
      }
    } catch (e) {
      console.error('Swap error:', e);
    }
  }, [league]);

  const swapLadderCourtTeams = useCallback(async (
    roundNumber: number,
    courtANumber: number, teamAId: string,
    courtBNumber: number, teamBId: string,
  ) => {
    if (!league) return;
    try {
      const res = await apiRequest('POST', `/api/leagues/${league.id}/swap-ladder-court-teams`, {
        roundNumber, courtANumber, teamAId, courtBNumber, teamBId,
      });
      const data = await res.json();
      setLadderWeek(data.ladderWeek);
    } catch (e) {
      console.error('Swap ladder court teams error:', e);
    }
  }, [league]);

  const submitScore = useCallback(async (gameId: string, team1Score: number, team2Score: number, round: 'roundRobin' | 'semifinal' | 'final') => {
    if (!league) return;
    try {
      const res = await apiRequest('POST', `/api/leagues/${league.id}/submit-score`, {
        gameId, team1Score, team2Score, round,
      });
      const data = await res.json();
      setCurrentWeek(data.currentWeek);
      setPlayers(data.players);
    } catch (e) {
      console.error('Submit score error:', e);
    }
  }, [league]);

  const undoScore = useCallback(async (gameId: string, round: 'roundRobin' | 'semifinal' | 'final') => {
    if (!league) return;
    try {
      const res = await apiRequest('POST', `/api/leagues/${league.id}/undo-score`, {
        gameId, round,
      });
      const data = await res.json();
      setCurrentWeek(data.currentWeek);
      setPlayers(data.players);
    } catch (e) {
      console.error('Undo score error:', e);
    }
  }, [league]);

  const submitLadderScore = useCallback(async (roundNumber: number, courtNumber: number, team1Score: number, team2Score: number) => {
    if (!league) return;
    try {
      const res = await apiRequest('POST', `/api/leagues/${league.id}/ladder-score`, {
        roundNumber, courtNumber, team1Score, team2Score,
      });
      const data = await res.json();
      setLadderWeek(data.ladderWeek);
      setPlayers(data.players);
    } catch (e) {
      console.error('Submit ladder score error:', e);
    }
  }, [league]);

  const undoLadderScore = useCallback(async (roundNumber: number, courtNumber: number) => {
    if (!league) return;
    try {
      const res = await apiRequest('POST', `/api/leagues/${league.id}/undo-ladder-score`, {
        roundNumber, courtNumber,
      });
      const data = await res.json();
      setLadderWeek(data.ladderWeek);
      setPlayers(data.players);
    } catch (e) {
      console.error('Undo ladder score error:', e);
    }
  }, [league]);

  const advanceLadderRound = useCallback(async () => {
    if (!league) return;
    try {
      const res = await apiRequest('POST', `/api/leagues/${league.id}/ladder-advance`);
      const data = await res.json();
      setLadderWeek(data.ladderWeek);
    } catch (e) {
      console.error('Advance ladder round error:', e);
    }
  }, [league]);

  const resetSeason = useCallback(async () => {
    if (!league) return;
    try {
      const res = await apiRequest('POST', `/api/leagues/${league.id}/reset`);
      const data = await res.json();
      setPlayers(data.players);
      setCurrentWeek(null);
      setLadderWeek(null);
      setHistory([]);
    } catch (e) {
      console.error('Reset error:', e);
    }
  }, [league]);

  const resetCurrentWeek = useCallback(async () => {
    if (!league) return;
    try {
      const res = await apiRequest('POST', `/api/leagues/${league.id}/reset-week`);
      const data = await res.json();
      setPlayers(data.players);
      if (data.ladderWeek) {
        setLadderWeek(data.ladderWeek);
      } else {
        setCurrentWeek(data.currentWeek);
        setLadderWeek(null);
      }
    } catch (e) {
      console.error('Reset week error:', e);
    }
  }, [league]);

  const updateVideoUrl = useCallback(async (weekNumber: number, videoUrl: string | null) => {
    if (!league) return;
    try {
      const res = await apiRequest('POST', `/api/leagues/${league.id}/history-video`, {
        weekNumber, videoUrl,
      });
      const data = await res.json();
      setHistory(data.history);
    } catch (e) {
      console.error('Update video URL error:', e);
    }
  }, [league]);

  const getTeamRankings = useCallback(() => {
    if (!currentWeek) return [];
    return getRankingsFromGames(currentWeek.teams, currentWeek.games);
  }, [currentWeek]);

  const getPlayerStandings = useCallback(() => {
    return [...players].sort((a, b) => {
      if (settings.format === 'ladder') {
        const aPts = a.seasonPoints ?? 0;
        const bPts = b.seasonPoints ?? 0;
        if (bPts !== aPts) return bPts - aPts;
        return b.seasonWins - a.seasonWins;
      }
      const aPoints = a.seasonPoints ?? 0;
      const bPoints = b.seasonPoints ?? 0;
      if (bPoints !== aPoints) return bPoints - aPoints;
      if (b.seasonWins !== a.seasonWins) return b.seasonWins - a.seasonWins;
      const aTotal = a.seasonWins + a.seasonLosses;
      const bTotal = b.seasonWins + b.seasonLosses;
      const aWinPct = aTotal > 0 ? a.seasonWins / aTotal : 0;
      const bWinPct = bTotal > 0 ? b.seasonWins / bTotal : 0;
      if (bWinPct !== aWinPct) return bWinPct - aWinPct;
      return a.name.localeCompare(b.name);
    });
  }, [players, settings.format]);

  const value = useMemo(() => ({
    players,
    currentWeek,
    ladderWeek,
    history,
    isLoading,
    league,
    settings,
    updatePlayerName,
    photos, savePhoto, saveSubs,
    generateNewWeek,
    swapPlayers,
    swapLadderCourtTeams,
    submitScore,
    undoScore,
    submitLadderScore,
    undoLadderScore,
    advanceLadderRound,
    resetSeason,
    resetCurrentWeek,
    updateVideoUrl,
    getTeamRankings,
    getPlayerStandings,
    createLeague,
    joinLeague,
    leaveLeague,
    refreshData,
  }), [players, currentWeek, ladderWeek, history, isLoading, league, settings, updatePlayerName, photos, savePhoto, saveSubs, generateNewWeek, swapPlayers, swapLadderCourtTeams, submitScore, undoScore, submitLadderScore, undoLadderScore, advanceLadderRound, resetSeason, resetCurrentWeek, updateVideoUrl, getTeamRankings, getPlayerStandings, createLeague, joinLeague, leaveLeague, refreshData]);

  return (
    <VolleyballContext.Provider value={value}>
      {children}
    </VolleyballContext.Provider>
  );
}

export function useVolleyball() {
  const context = useContext(VolleyballContext);
  if (!context) throw new Error('useVolleyball must be used within VolleyballProvider');
  return context;
}
