import React from 'react';
import { Text, View } from 'react-native';
import { WithSkiaWeb } from '@shopify/react-native-skia/lib/module/web';

// On web, Skia runs on CanvasKit (WebAssembly), which has to load before the strip renders.
export default function StripHost({ width }: { width: number }) {
  return (
    <WithSkiaWeb
      opts={{ locateFile: (file: string) => `${document.baseURI.replace(/[^/]*$/, '')}${file}` }}
      getComponent={() => import('./BattleStrip')}
      componentProps={{ width }}
      fallback={
        <View style={{ height: 96, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ color: '#9a9a9a' }}>Loading…</Text>
        </View>
      }
    />
  );
}
