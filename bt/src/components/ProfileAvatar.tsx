import React, { useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

export default function ProfileAvatar({ uri, size = 64, label }: { uri?: string; size?: number; label: string }) {
  const [failed, setFailed] = useState('');
  const shape = { width: size, height: size, borderRadius: size / 2 };
  return uri && failed !== uri
    ? <Image source={{ uri }} style={shape} resizeMode="cover" accessibilityLabel={label} onError={() => setFailed(uri)} />
    : <View style={[shape, s.placeholder]} accessibilityLabel={`${label} · 기본 이미지`}><Ionicons name="person-outline" size={size * 0.43} color="#8a9189" /></View>;
}
const s = StyleSheet.create({ placeholder: { backgroundColor: '#f0f1ed', alignItems: 'center', justifyContent: 'center' } });
