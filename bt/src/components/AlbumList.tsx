import React, { useState } from "react";
import { FlatList, Image, Pressable, StyleSheet, Text, View } from "react-native";
import type { Photo } from "../model";

const PAGE_SIZE = 20;

export default function AlbumList({ photos, header, onSelect }: {
  photos: Photo[];
  header: React.ReactNode;
  onSelect: (photo: Photo) => void;
}) {
  const [limit, setLimit] = useState(PAGE_SIZE);
  const visible = photos.slice(0, limit);
  const hasMore = visible.length < photos.length;
  const loadMore = () => setLimit((n) => Math.min(n + PAGE_SIZE, photos.length));
  return (
    <FlatList
      accessibilityLabel="사진 앨범"
      style={{ flex: 1 }}
      contentContainerStyle={s.content}
      data={visible}
      keyExtractor={(photo) => photo.id}
      numColumns={2}
      columnWrapperStyle={s.row}
      initialNumToRender={4}
      maxToRenderPerBatch={4}
      windowSize={5}
      keyboardShouldPersistTaps="handled"
      onEndReached={hasMore ? loadMore : undefined}
      onEndReachedThreshold={0.4}
      ListHeaderComponent={<View style={s.header}>{header}</View>}
      ListEmptyComponent={<Text style={s.empty}>아직 사진이 없어요. 첫 사진으로 앨범을 채워 주세요.</Text>}
      ListFooterComponent={<View style={s.footer}>
        {hasMore ? <Pressable accessibilityRole="button" onPress={loadMore} style={s.more}>
          <Text style={s.text}>사진 20장 더 보기</Text>
        </Pressable> : null}
        <Text style={s.text}>{visible.length} / {photos.length}장</Text>
      </View>}
      renderItem={({ item: photo }) => (
        <Pressable accessibilityRole="button" accessibilityLabel={`${photo.date} 사진${photo.location ? ` · ${photo.location}` : ""}`} style={s.card} onPress={() => onSelect(photo)}>
          <Image source={{ uri: photo.uri }} style={s.image} resizeMethod="resize" />
          <View style={s.details}>
            <Text style={s.text} numberOfLines={1}>{photo.date.replaceAll("-", ". ")}</Text>
            {!!photo.caption && <Text style={s.text} numberOfLines={1}>{photo.caption}</Text>}
            {!!photo.location && <Text style={s.text} numberOfLines={1}>📍 {photo.location}</Text>}
          </View>
        </Pressable>
      )}
    />
  );
}

const s = StyleSheet.create({
  content: { paddingHorizontal: 26, paddingTop: 23, paddingBottom: 20, maxWidth: 760, width: "100%", alignSelf: "center" },
  header: { marginBottom: 16 },
  row: { justifyContent: "space-between" },
  card: { width: "48%", marginBottom: 16 },
  image: { width: "100%", aspectRatio: 0.9, borderRadius: 5, backgroundColor: "#f1f2ef" },
  details: { height: 76, paddingTop: 8, gap: 4 },
  text: { fontSize: 12, color: "#68746b" },
  empty: { paddingVertical: 40, color: "#68746b", textAlign: "center" },
  footer: { alignItems: "center", paddingVertical: 20, gap: 12 },
  more: { paddingHorizontal: 24, paddingVertical: 14, borderRadius: 6, backgroundColor: "#edf0e9" },
});
