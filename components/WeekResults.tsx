import React, { useState } from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { getTeamDisplayName, type Team, type WeekData, type LadderWeekData } from '@/lib/volleyball-context';
import { getRankingsFromGames } from '@/shared/week';
import { PlayerPhoto } from './PlayerPhoto';

const gold = '#FFCB68';
const heading = { color: gold, letterSpacing: 2, fontFamily: 'Inter_700Bold', fontSize: 12 };

function ResultPanel({ children, label }: { children: React.ReactNode; label: string }) {
  const [show, setShow] = useState(true);
  return <>
    <Pressable onPress={() => setShow(true)} style={{ padding: 14, borderRadius: 14, backgroundColor: '#243447', marginVertical: 10 }}>
      <Text style={{ textAlign: 'center', color: gold, fontWeight: '700' }}>{label}</Text>
    </Pressable>
    {show && <Modal visible animationType="fade" transparent onRequestClose={() => setShow(false)}>
      <ScrollView style={{ backgroundColor: '#07121ECA' }} contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', paddingHorizontal: 12, paddingVertical: 54 }}>
        <View style={{ alignSelf: 'center', width: '100%', maxWidth: 440, backgroundColor: '#142539', borderRadius: 22, overflow: 'hidden' }}>
          {children}
          <Pressable onPress={() => setShow(false)} style={{ backgroundColor: gold, padding: 18 }}>
            <Text style={{ textAlign: 'center', color: '#142539', fontWeight: '700' }}>{label === 'Round-robin recap' ? 'Continue to semifinals' : 'Back to scores'}</Text>
          </Pressable>
        </View>
      </ScrollView>
    </Modal>}
  </>;
}

export function Recap({ week }: { week: WeekData }) {
  const rows = getRankingsFromGames(week.teams, week.games).slice(0, 4);
  return <ResultPanel label="Round-robin recap">
    <View style={{ padding: 18, gap: 14 }}>
      <Text style={heading}>WEEK {week.weekNumber}   /   ROUND ROBIN</Text>
      <Text style={{ color: 'white', fontSize: 26, fontWeight: '700' }}>Playoff seeds</Text>
      {[['Team', 'For', 'Against', '+/−'], ...rows.map(r => [
        r.rank + '  ' + getTeamDisplayName(r.team), r.totalPoints, r.totalPointsAllowed,
        (r.pointDifferential > 0 ? '+' : '') + r.pointDifferential,
      ])].map((row, i) => <View key={i} style={{ flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1, borderColor: '#33465B', paddingBottom: 12 }}>
        {row.map((cell, j) => <Text key={j} style={{ flex: j ? undefined : 1, width: j ? (j === 2 ? 56 : 40) : undefined,
          textAlign: j ? 'right' : 'left', fontSize: i ? 14 : 12, fontWeight: '600', color: !i ? '#B3C2D6' : j === 3 ? gold : 'white' }}>{cell}</Text>)}
      </View>)}
      <Text style={{ color: '#BCCBDB', fontSize: 13 }}>Ranked by point differential, then points for, wins and original team order.</Text>
      <Text style={{ color: gold, fontWeight: '700' }}>Semifinals   ·   1 vs 4    /    2 vs 3</Text>
    </View>
  </ResultPanel>;
}

export function Champions({ week }: { week: WeekData | LadderWeekData }) {
  let winners: Team[];
  let result: string;
  if ('rounds' in week) {
    const best = Math.max(...Object.values(week.teamPoints));
    winners = week.teams.filter(t => week.teamPoints[t.id] === best);
    result = best + ' ladder points';
  } else {
    const final = week.finalGames[0];
    if (final) {
      const a = final.team1Score!, b = final.team2Score!;
      winners = week.teams.filter(t => t.id === (a > b ? final.team1Id : final.team2Id));
      result = 'Final   ' + Math.max(a, b) + ' – ' + Math.min(a, b);
    } else {
      const leader = getRankingsFromGames(week.teams, week.games)[0];
      winners = [leader.team];
      result = leader.wins + ' wins  ·  ' + leader.totalPoints + ' points for';
    }
  }
  return <ResultPanel label="View champions">
    <LinearGradient colors={['#304863', '#13263D', '#101E30']} style={{ alignItems: 'center', padding: 24, gap: 14 }}>
      <Text style={heading}>WEEK {week.weekNumber}   /   CHAMPIONS</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
        <Ionicons name="star" size={20} color={gold} />
        <Ionicons name="trophy" size={76} color={gold} />
        <Ionicons name="star" size={20} color={gold} />
      </View>
      <Text style={{ color: '#FFF', fontSize: 19 }}>Congratulations!</Text>
      {winners.map(t => <View key={t.id} style={{ alignItems: 'center', gap: 10 }}>
        <Text style={{ fontSize: 30, fontFamily: 'Inter_700Bold', color: gold }}>{t.name}</Text>
        {t.players.map(p => <View key={p.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <PlayerPhoto player={p} />
          <Text style={{ color: 'white', fontSize: 17, flexShrink: 1 }}>{p.subName || p.name}</Text>
        </View>)}
      </View>)}
      <Text style={{ fontSize: 20, color: gold, fontWeight: '700', marginTop: 6 }}>{result}</Text>
    </LinearGradient>
  </ResultPanel>;
}
