import { ThemeId } from './types';

export interface BoardTheme {
  id: ThemeId;
  name: string;
  subtitle: string;
  isDark: boolean;
  swatchTop: string;
  swatchBottom: string;
  swatchAccent: string;
  // Canvas board frame
  frameShadow: string;
  frameShadowFill: string;
  frameGradTop: string;
  frameGradMid: string;
  frameGradBot: string;
  frameGrainDark: string;
  frameGrainLight: string;
  frameHighlight: string;
  frameBorder: string;
  // Inner bed & recessed cells
  wellBase: string;
  cellLightTop: string;
  cellLightMid: string;
  cellLightBot: string;
  cellDarkTop: string;
  cellDarkMid: string;
  cellDarkBot: string;
  cellInnerShadow: string;
  cellCatchlight: string;
  boxLine: string;
  wellLipShadow: string;
  // Dock tray
  dockFill: string;
  dockStroke: string;
  dockDivider: string;
  // Effects & popups
  moteColor: string;
  popupStroke: string;
  popupSubtextColor: string;
  popupDefaultColor: string;
  popupAccentColor: string;
  clearPreviewFill: string;
  clearPreviewStroke: string;
}

export const BOARD_THEMES: Record<ThemeId, BoardTheme> = {
  classic: {
    id: 'classic',
    name: 'Classic Oak',
    subtitle: 'Default',
    isDark: false,
    swatchTop: '#E8DFCF',
    swatchBottom: '#D4985B',
    swatchAccent: '#E0A938',
    frameShadow: 'rgba(54, 40, 26, 0.16)',
    frameShadowFill: '#D5C9B4',
    frameGradTop: '#EBE3D4',
    frameGradMid: '#DDD2BF',
    frameGradBot: '#CBC0AB',
    frameGrainDark: 'rgba(110, 82, 52, 0.048)',
    frameGrainLight: 'rgba(255, 250, 240, 0.09)',
    frameHighlight: 'rgba(255, 252, 245, 0.72)',
    frameBorder: 'rgba(92, 74, 54, 0.16)',
    wellBase: '#CFC3AE',
    cellLightTop: '#DCD2C0',
    cellLightMid: '#E4DBCA',
    cellLightBot: '#EBE3D4',
    cellDarkTop: '#CFC2AC',
    cellDarkMid: '#D8CCB7',
    cellDarkBot: '#DED3C0',
    cellInnerShadow: 'rgba(84, 65, 44, 0.20)',
    cellCatchlight: 'rgba(255, 252, 245, 0.45)',
    boxLine: 'rgba(92, 72, 50, 0.22)',
    wellLipShadow: 'rgba(62, 46, 28, 0.22)',
    dockFill: 'rgba(226, 217, 200, 0.44)',
    dockStroke: 'rgba(110, 96, 84, 0.12)',
    dockDivider: 'rgba(110, 96, 84, 0.10)',
    moteColor: '#E8BE67',
    popupStroke: 'rgba(250, 246, 238, 0.94)',
    popupSubtextColor: '#2C241E',
    popupDefaultColor: '#2C241E',
    popupAccentColor: '#B57415',
    clearPreviewFill: 'rgba(224, 169, 56, 0.23)',
    clearPreviewStroke: 'rgba(214, 152, 24, 0.82)',
  },
  walnut: {
    id: 'walnut',
    name: 'Dark Walnut',
    subtitle: 'Night Mode',
    isDark: true,
    swatchTop: '#4A3A2E',
    swatchBottom: '#211914',
    swatchAccent: '#E8B654',
    frameShadow: 'rgba(0, 0, 0, 0.44)',
    frameShadowFill: '#181310',
    frameGradTop: '#42352B',
    frameGradMid: '#332820',
    frameGradBot: '#251D17',
    frameGrainDark: 'rgba(10, 6, 4, 0.22)',
    frameGrainLight: 'rgba(255, 224, 184, 0.04)',
    frameHighlight: 'rgba(255, 236, 204, 0.18)',
    frameBorder: 'rgba(0, 0, 0, 0.45)',
    wellBase: '#1D1712',
    cellLightTop: '#2D241C',
    cellLightMid: '#362B22',
    cellLightBot: '#3E3228',
    cellDarkTop: '#221B15',
    cellDarkMid: '#29211A',
    cellDarkBot: '#30271E',
    cellInnerShadow: 'rgba(0, 0, 0, 0.46)',
    cellCatchlight: 'rgba(255, 232, 198, 0.08)',
    boxLine: 'rgba(224, 186, 128, 0.20)',
    wellLipShadow: 'rgba(0, 0, 0, 0.50)',
    dockFill: 'rgba(46, 36, 29, 0.62)',
    dockStroke: 'rgba(255, 232, 196, 0.10)',
    dockDivider: 'rgba(255, 232, 196, 0.08)',
    moteColor: '#F0C86B',
    popupStroke: 'rgba(24, 19, 15, 0.92)',
    popupSubtextColor: '#F5EDE0',
    popupDefaultColor: '#F5EDE0',
    popupAccentColor: '#F5C453',
    clearPreviewFill: 'rgba(240, 192, 82, 0.24)',
    clearPreviewStroke: 'rgba(245, 198, 86, 0.88)',
  },
  jade: {
    id: 'jade',
    name: 'Emerald Jade',
    subtitle: 'Botanical',
    isDark: false,
    swatchTop: '#4A7C6A',
    swatchBottom: '#203E33',
    swatchAccent: '#E8BD5E',
    frameShadow: 'rgba(22, 46, 36, 0.28)',
    frameShadowFill: '#1B332A',
    frameGradTop: '#4B7263',
    frameGradMid: '#36584B',
    frameGradBot: '#243E34',
    frameGrainDark: 'rgba(12, 28, 22, 0.14)',
    frameGrainLight: 'rgba(220, 248, 234, 0.07)',
    frameHighlight: 'rgba(228, 246, 235, 0.26)',
    frameBorder: 'rgba(22, 44, 34, 0.35)',
    wellBase: '#1E342C',
    cellLightTop: '#315446',
    cellLightMid: '#3A6252',
    cellLightBot: '#436D5C',
    cellDarkTop: '#244237',
    cellDarkMid: '#2C4E41',
    cellDarkBot: '#34584A',
    cellInnerShadow: 'rgba(10, 26, 20, 0.42)',
    cellCatchlight: 'rgba(232, 250, 240, 0.12)',
    boxLine: 'rgba(234, 198, 118, 0.36)',
    wellLipShadow: 'rgba(12, 28, 22, 0.46)',
    dockFill: 'rgba(42, 72, 60, 0.22)',
    dockStroke: 'rgba(38, 72, 58, 0.18)',
    dockDivider: 'rgba(38, 72, 58, 0.14)',
    moteColor: '#E9C362',
    popupStroke: 'rgba(22, 42, 34, 0.90)',
    popupSubtextColor: '#F5EFE0',
    popupDefaultColor: '#F7F3E7',
    popupAccentColor: '#F4C95E',
    clearPreviewFill: 'rgba(238, 198, 92, 0.28)',
    clearPreviewStroke: 'rgba(244, 204, 98, 0.90)',
  },
};

export const THEME_LIST: BoardTheme[] = [
  BOARD_THEMES.classic,
  BOARD_THEMES.walnut,
  BOARD_THEMES.jade,
];
