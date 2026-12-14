import { Platform } from 'react-native';

export const colors = {
  bg: '#1c1715',
  panel: '#2a2220',
  panelDark: '#141010',
  border: '#4a3a34',
  rust: '#8a4a2a',
  text: '#e8e4d8',
  muted: '#9a8f85',
  accent: '#f2c94c',
  good: '#6fcf4a',
  bad: '#e0533f',
  shield: '#5ab0f2',
};

export const fonts = {
  mono: Platform.select({ ios: 'Menlo', android: 'monospace', default: 'monospace' }),
};
