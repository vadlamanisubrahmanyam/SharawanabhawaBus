import React, { useState, useEffect, useRef } from 'react';
import { View, StatusBar, BackHandler, AppState } from 'react-native';
import { WebView } from 'react-native-webview';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
// The whole game (Three.js + UI) is one self-contained HTML string built by web/build.mjs.
import GAME_HTML from './gameHtml';

export default function App() {
  const [key, setKey] = useState(0);
  const webRef = useRef(null);

  useEffect(() => {
    const awake = () => activateKeepAwakeAsync('game').catch(() => {});
    awake();
    const sub = AppState.addEventListener('change', (st) => {
      if (st === 'active') awake();
      else if (webRef.current) webRef.current.injectJavaScript('window.__pause && window.__pause(); true;');
    });
    return () => { sub.remove(); deactivateKeepAwake('game').catch(() => {}); };
  }, []);

  // Back button: in-game -> pause menu, menus -> main menu, main menu -> exit
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (webRef.current) webRef.current.injectJavaScript('window.__back && window.__back(); true;');
      return true;
    });
    return () => sub.remove();
  }, []);

  return (
    <View style={{ flex: 1, backgroundColor: '#07090d' }}>
      <StatusBar hidden translucent backgroundColor="#000000" />
      <WebView
        key={key}
        ref={webRef}
        onRenderProcessGone={() => setKey((k) => k + 1)}
        onMessage={(e) => { if (e.nativeEvent.data === 'exit') BackHandler.exitApp(); }}
        style={{ flex: 1, backgroundColor: '#07090d' }}
        containerStyle={{ backgroundColor: '#07090d' }}
        originWhitelist={['*']}
        source={{ html: GAME_HTML, baseUrl: 'https://localhost' }}
        javaScriptEnabled
        domStorageEnabled
        scrollEnabled={false}
        bounces={false}
        overScrollMode="never"
        showsHorizontalScrollIndicator={false}
        showsVerticalScrollIndicator={false}
        setSupportMultipleWindows={false}
        mediaPlaybackRequiresUserAction={false}
        allowsInlineMediaPlayback
        androidLayerType="hardware"
      />
    </View>
  );
}
