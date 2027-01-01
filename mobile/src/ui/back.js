import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { C } from './theme';
import { goBack, Round, Row, T, WIDE } from './kit';

// A full screen one step deeper, with a way back.
export function BackPage({ title, sub, action, top: pinned, children }) {
  const { top, bottom } = useSafeAreaInsets();
  const column = { width: '100%', maxWidth: WIDE, alignSelf: 'center', paddingHorizontal: 16 };
  return (
    <View style={{ flex: 1, backgroundColor: C.black }}>
      <View style={[column, { paddingTop: top + 10, paddingBottom: 12, gap: 12 }]}>
        <Row><Round icon="chevron-back" label="Back" onPress={goBack} /><View style={{ flex: 1 }}><T kind="h1" accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit style={{ fontSize: 23, lineHeight: 30 }}>{title}</T>{sub ? <T kind="small">{sub}</T> : null}</View>{action}</Row>
        {pinned}
      </View>
      <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={[column, { gap: 10, paddingBottom: bottom + 32 }]}>{children}</ScrollView>
    </View>
  );
}
