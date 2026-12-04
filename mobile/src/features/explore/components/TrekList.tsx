import { useRef } from 'react';
import type { ReactElement } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  Text,
  View,
} from 'react-native';

import { trekListColor } from '@/constants/colors';

import { useTrips } from '../hooks/useTrips';
import type { TripType } from '../types';
import { TrekCard } from './TrekCard';

type TrekListProps = {
  type: TripType;
  /** Above the cards, scrolling with them, e.g. the trivia card. */
  header?: ReactElement;
};

export function TrekList({ type, header }: TrekListProps) {
  // A new list per type, so switching type starts at the top with nothing measured.
  return <Cards key={type} type={type} header={header} />;
}

function Cards({ type, header }: TrekListProps) {
  const {
    trips,
    loading,
    loadingMore,
    refreshing,
    failed,
    loadMore,
    refresh,
    retry,
  } = useTrips(type);

  // Reaching the end takes a scroll, and cards that do not fill the list leave
  // nothing to scroll: a short page, or the web, where the page scrolls and the
  // list is as tall as its cards. So the next page is also asked for whenever
  // the list reports that its cards fit inside it.
  const heights = useRef({ list: 0, cards: 0 });
  const loadMoreIfShort = () => {
    const { list, cards } = heights.current;
    if (list > 0 && cards <= list) loadMore();
  };

  const spinner = (
    <View className="items-center py-[24px]">
      <ActivityIndicator color={trekListColor.spinner} />
    </View>
  );
  const error = (
    <View className="items-center gap-[12px] py-[24px]">
      <Text className="text-center font-poppins text-[12px] leading-[20px] text-muted">
        Couldn&apos;t load trips.
      </Text>
      <Pressable
        accessibilityRole="button"
        onPress={retry}
        className="rounded-[16px] bg-brand px-[24px] py-[10px]"
      >
        <Text className="font-poppins-semibold text-[12px] leading-[18px] text-ink">
          Try again
        </Text>
      </Pressable>
    </View>
  );

  // With no cards, the list's one row says why. With cards, the same two states
  // sit under the last one.
  let empty = (
    <Text className="py-[24px] text-center font-poppins text-[12px] leading-[20px] text-muted">
      No trips here yet.
    </Text>
  );
  if (loading) empty = spinner;
  else if (failed) empty = error;

  let footer: ReactElement | null = null;
  if (trips.length > 0 && loadingMore) footer = spinner;
  else if (trips.length > 0 && failed) footer = error;

  return (
    <FlatList
      data={trips}
      keyExtractor={(trip) => trip.id}
      renderItem={({ item }) => <TrekCard trip={item} />}
      ListHeaderComponent={header}
      ListEmptyComponent={empty}
      ListFooterComponent={footer}
      onEndReached={loadMore}
      onEndReachedThreshold={0.5}
      onLayout={(event) => {
        heights.current.list = event.nativeEvent.layout.height;
        loadMoreIfShort();
      }}
      onContentSizeChange={(_width, height) => {
        heights.current.cards = height;
        loadMoreIfShort();
      }}
      onRefresh={refresh}
      refreshing={refreshing}
      contentContainerClassName="gap-[24px] px-[18px] pb-[24px] pt-[16px]"
    />
  );
}
