import React, { useState } from 'react';
import { Pressable, Text, TextInput, View, useColorScheme, Modal, ScrollView, KeyboardAvoidingView, Platform } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Colors from '@/constants/colors';
import { useVolleyball, type Team } from '@/lib/volleyball-context';
import { validateSubs, type Substitution } from '@/shared/week';

export function WeeklyRoster({ teams, onClose }: { teams?: Team[]; onClose: () => void }) {
  const theme = Colors[useColorScheme() === 'dark' ? 'dark' : 'light'];
  const { players, saveSubs, generateNewWeek } = useVolleyball();
  const [rows, setRows] = useState<Substitution[]>(() => teams?.flatMap(t =>
    t.players.flatMap(p => p.subName ? [{ playerId: p.id, name: p.subName }] : [])) || []);
  const [enabled, setEnabled] = useState(rows.length > 0);
  const [count, setCount] = useState(String(rows.length || 1));
  const [open, setOpen] = useState(-1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const size = enabled ? Number(count) : 0;
  const validCount = !enabled || (size > 0 && size <= players.length);
  const subs = validCount ? validateSubs(Array.from({ length: size }, (_, i) => rows[i]), players) : null;
  const input = { color: theme.text, borderColor: theme.border, borderWidth: 1, padding: 12, borderRadius: 10, fontSize: 16 };
  function update(i: number, data: Partial<Substitution>) {
    const next = rows.slice();
    next[i] = { ...(next[i] || { playerId: '', name: '' }), ...data };
    setRows(next);
  }
  async function save() {
    if (!subs || busy) return;
    setBusy(true);
    try {
      if (teams) await saveSubs(teams[0].id, subs);
      else await generateNewWeek(subs);
      onClose();
    } catch {
      setError('Could not save. Check your connection and refresh the league before trying again.');
      setBusy(false);
    }
  }
  return <Modal visible animationType="slide" onRequestClose={() => !busy && onClose()}>
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, backgroundColor: theme.background }}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 20, paddingTop: 64, paddingBottom: 60, gap: 16, width: '100%', maxWidth: 520, alignSelf: 'center' }}>
        <Pressable disabled={busy} onPress={onClose}><Text style={{ color: theme.tint, fontSize: 16 }}>Cancel</Text></Pressable>
        <Text style={{ color: theme.text, fontSize: 26, fontWeight: '700' }}>{teams ? 'Edit substitutes' : 'New weekly roster'}</Text>
        <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: enabled }} onPress={() => setEnabled(!enabled)}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Ionicons name={enabled ? 'checkbox' : 'square-outline'} size={28} color={theme.tint} />
          <Text style={{ color: theme.text, fontWeight: '600', flex: 1 }}>Will there be substitutes this week?</Text>
        </Pressable>
        {enabled && <>
          <Text style={{ color: theme.textSecondary }}>Season stats stay with the regular player. Changes apply to the whole week.</Text>
          <Text style={{ color: theme.text }}>How many substitutes? (1–{players.length})</Text>
          <TextInput accessibilityLabel="Number of substitutes" style={input} keyboardType="number-pad" selectTextOnFocus value={count}
            onChangeText={v => { setOpen(-1); setCount(v.replace(/[^0-9]/g, '').slice(0, 3)); }} />
          {validCount && Array.from({ length: size }, (_, i) => {
            const row = rows[i];
            const original = players.find(p => p.id === row?.playerId);
            return <View key={i} style={{ gap: 10, padding: 14, backgroundColor: theme.card, borderRadius: 16 }}>
              <Text style={{ color: theme.tint, fontWeight: '700' }}>SUB {i + 1}</Text>
              <TextInput accessibilityLabel={'Substitute ' + (i + 1)} placeholder="Substitute name" placeholderTextColor={theme.textSecondary}
                style={input} maxLength={48} value={row?.name || ''} onChangeText={name => update(i, { name })} />
              <Pressable onPress={() => setOpen(open === i ? -1 : i)}>
                <Text style={input}>{original ? 'Replacing ' + original.name : 'Choose player to replace'}  ▾</Text>
              </Pressable>
              {open === i && players.map(p => {
                const taken = rows.slice(0, size).some((r, j) => j !== i && r?.playerId === p.id);
                return <Pressable key={p.id} disabled={taken} onPress={() => { update(i, { playerId: p.id }); setOpen(-1); }}>
                  <Text style={{ paddingVertical: 12, color: taken ? theme.textSecondary : theme.text }}>{p.name} · {p.position}{taken ? ' (assigned)' : ''}</Text>
                </Pressable>;
              })}
            </View>;
          })}
        </>}
        {error ? <Text style={{ color: theme.error }}>{error}</Text> : null}
        <Pressable disabled={!subs || busy} onPress={save} style={{ padding: 16, backgroundColor: theme.tint, opacity: !subs || busy ? 0.45 : 1, borderRadius: 14 }}>
          <Text style={{ color: '#fff', textAlign: 'center', fontWeight: '700' }}>{busy ? 'Saving…' : teams ? 'Save substitutes' : 'Generate teams'}</Text>
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  </Modal>;
}
