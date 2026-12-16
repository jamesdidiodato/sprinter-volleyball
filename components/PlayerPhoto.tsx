import React, { useState } from 'react';
import { Image, Modal, Pressable, Text, View, useColorScheme } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Picker from 'expo-image-picker';
import { manipulateAsync, SaveFormat } from 'expo-image-manipulator';
import { useVolleyball, type Player } from '@/lib/volleyball-context';
import Colors from '@/constants/colors';

export function PlayerPhoto({ player, edit = false, size = 28 }: { player: Player; edit?: boolean; size?: number }) {
  const { photos, savePhoto } = useVolleyball();
  const theme = Colors[useColorScheme() === 'dark' ? 'dark' : 'light'];
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [draft, setDraft] = useState<string | null>(null);
  const photo = player.subName ? null : photos[player.id];
  async function choose() {
    setBusy(true);
    setError('');
    try {
      const result = await Picker.launchImageLibraryAsync({ allowsEditing: true, aspect: [1, 1], mediaTypes: ['images'] });
      if (result.canceled) return;
      const { uri, width, height } = result.assets[0];
      const edge = Math.min(width, height);
      const image = await manipulateAsync(uri, [
        { crop: { originX: Math.floor((width - edge) / 2), originY: Math.floor((height - edge) / 2), width: edge, height: edge } },
        { resize: { width: 160, height: 160 } },
      ], { base64: true, compress: 0.75, format: SaveFormat.JPEG });
      if (!image.base64) throw new Error();
      setDraft('data:image/jpeg;base64,' + image.base64);
    } catch {
      setError('Could not open this photo. Check photo access or try another image.');
    } finally { setBusy(false); }
  }
  async function save() {
    setBusy(true);
    try {
      await savePhoto(player.id, draft);
      setOpen(false);
    } catch { setError('Could not save this photo. Check your connection and try again.'); }
    finally { setBusy(false); }
  }
  const avatar = (uri: string | null, diameter: number) => {
    const style = { width: diameter, height: diameter, borderRadius: diameter / 2 };
    return uri ? <Image source={{ uri }} style={style} /> :
      <View style={{ ...style, backgroundColor: theme.border, alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name="camera-outline" size={diameter / 2} color={theme.textSecondary} />
      </View>;
  };
  if (!edit) return photo ? avatar(photo, size) : null;
  return <>
    <Pressable accessibilityLabel={'Edit photo for ' + player.name} onPress={() => { setDraft(photo || null); setOpen(true); setError(''); }}>
      {avatar(photo, size)}
    </Pressable>
    {open && <Modal visible transparent animationType="fade" onRequestClose={() => !busy && setOpen(false)}>
      <View style={{ flex: 1, backgroundColor: '#0009', justifyContent: 'center', padding: 24 }}>
        <View style={{ backgroundColor: theme.card, alignSelf: 'center', maxWidth: 380, padding: 24, alignItems: 'center', gap: 16, borderRadius: 22 }}>
          <Text style={{ color: theme.text, fontSize: 22, fontWeight: '700' }}>{player.name}</Text>
          {avatar(draft, 120)}
          <Text style={{ color: theme.textSecondary, textAlign: 'center' }}>Choose a photo of yourself. Anyone with the league code can view or change it.</Text>
          <Pressable disabled={busy} onPress={choose}><Text style={{ color: theme.tint, fontWeight: '700' }}>Choose photo</Text></Pressable>
          {draft && <Pressable disabled={busy} onPress={() => setDraft(null)}><Text style={{ color: theme.error }}>Remove photo</Text></Pressable>}
          {error ? <Text style={{ color: theme.error }}>{error}</Text> : null}
          <View style={{ flexDirection: 'row', gap: 36, paddingVertical: 10 }}>
            <Pressable disabled={busy} onPress={() => setOpen(false)}><Text style={{ color: theme.text }}>Cancel</Text></Pressable>
            <Pressable disabled={busy} onPress={save}><Text style={{ color: theme.tint, fontWeight: '700' }}>{busy ? 'Working…' : 'Save'}</Text></Pressable>
          </View>
        </View>
      </View>
    </Modal>}
  </>;
}
