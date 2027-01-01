export const STORAGE_KEY = 'mp3player.settings';

export const DEFAULT_SETTINGS = {
  theme: 'dark',
  brightness: 100,
  startupVolume: 70,
  customColor: '#1db954',
  background: 'none',
};

export const CUSTOM_THEME_ID = 'custom';

export const NO_BACKGROUND_ID = 'none';

// Gradients drawn behind the app layout. The stops are dark so white text stays readable.
export const GRADIENTS = {
  sunset: { label: 'Sunset', css: 'linear-gradient(135deg, #3b0764 0%, #9a3412 100%)' },
  ocean: { label: 'Ocean', css: 'linear-gradient(160deg, #0c4a6e 0%, #1e1b4b 100%)' },
  aurora: { label: 'Aurora', css: 'linear-gradient(135deg, #064e3b 0%, #1e3a8a 55%, #4c1d95 100%)' },
  ember: { label: 'Ember', css: 'linear-gradient(145deg, #450a0a 0%, #7c2d12 60%, #292524 100%)' },
  night: { label: 'Night', css: 'linear-gradient(180deg, #0f172a 0%, #312e81 100%)' },
  mint: { label: 'Mint', css: 'linear-gradient(135deg, #134e4a 0%, #14532d 100%)' },
};

const HEX_COLOR = /^#[0-9a-f]{6}$/i;

export const BRIGHTNESS_RANGE = { min: 50, max: 110 };

// Colors are stored as "R G B" triplets so Tailwind can apply opacity modifiers.
export const THEMES = {
  dark: {
    label: 'Dark',
    colors: {
      'dark-950': '10 10 10',
      'dark-900': '18 18 18',
      'dark-800': '26 26 26',
      'dark-700': '42 42 42',
      accent: '29 185 84',
      'accent-hover': '30 215 96',
      scroll: '58 58 58',
      'scroll-hover': '74 74 74',
    },
  },
  midnight: {
    label: 'Midnight',
    colors: {
      'dark-950': '7 11 22',
      'dark-900': '11 16 32',
      'dark-800': '19 26 46',
      'dark-700': '29 39 64',
      accent: '96 165 250',
      'accent-hover': '147 197 253',
      scroll: '44 58 92',
      'scroll-hover': '62 80 122',
    },
  },
  amoled: {
    label: 'AMOLED',
    colors: {
      'dark-950': '0 0 0',
      'dark-900': '0 0 0',
      'dark-800': '13 13 13',
      'dark-700': '26 26 26',
      accent: '29 185 84',
      'accent-hover': '30 215 96',
      scroll: '40 40 40',
      'scroll-hover': '60 60 60',
    },
  },
  warm: {
    label: 'Warm',
    colors: {
      'dark-950': '18 14 11',
      'dark-900': '26 20 16',
      'dark-800': '36 28 22',
      'dark-700': '51 40 31',
      accent: '249 115 22',
      'accent-hover': '251 146 60',
      scroll: '80 62 48',
      'scroll-hover': '100 80 62',
    },
  },
  purple: {
    label: 'Purple',
    colors: {
      'dark-950': '14 9 24',
      'dark-900': '21 14 36',
      'dark-800': '32 22 53',
      'dark-700': '48 34 76',
      accent: '168 85 247',
      'accent-hover': '192 132 252',
      scroll: '70 52 105',
      'scroll-hover': '92 70 135',
    },
  },
  forest: {
    label: 'Forest',
    colors: {
      'dark-950': '8 18 13',
      'dark-900': '13 27 20',
      'dark-800': '20 38 29',
      'dark-700': '31 56 43',
      accent: '74 222 128',
      'accent-hover': '134 239 172',
      scroll: '46 74 58',
      'scroll-hover': '62 98 77',
    },
  },
  rose: {
    label: 'Rose',
    colors: {
      'dark-950': '20 10 14',
      'dark-900': '30 15 21',
      'dark-800': '43 22 31',
      'dark-700': '62 33 45',
      accent: '244 114 182',
      'accent-hover': '249 168 212',
      scroll: '92 52 70',
      'scroll-hover': '118 68 90',
    },
  },
  light: {
    label: 'Light',
    light: true,
    colors: {
      'dark-950': '244 244 246',
      'dark-900': '255 255 255',
      'dark-800': '238 238 242',
      'dark-700': '222 222 228',
      accent: '22 163 74',
      'accent-hover': '21 128 61',
      scroll: '196 196 204',
      'scroll-hover': '166 166 176',
    },
  },
};

const clamp = (value, min, max, fallback) =>
  Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;

const hexToRgb = (hex) => {
  const value = parseInt(hex.slice(1), 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
};

const toTriplet = (channels) =>
  channels.map((c) => Math.round(Math.min(255, Math.max(0, c)))).join(' ');

const scale = (rgb, factor) => toTriplet(rgb.map((c) => c * factor));

const lighten = (rgb, amount) => toTriplet(rgb.map((c) => c + (255 - c) * amount));

// Builds a full palette from one user-picked hex color. Surfaces are dark
// tints of that color, and the accent is the color itself.
export function buildCustomPalette(hex) {
  const base = hexToRgb(HEX_COLOR.test(hex) ? hex : DEFAULT_SETTINGS.customColor);
  return {
    'dark-950': scale(base, 0.06),
    'dark-900': scale(base, 0.09),
    'dark-800': scale(base, 0.13),
    'dark-700': scale(base, 0.2),
    accent: toTriplet(base),
    'accent-hover': lighten(base, 0.25),
    scroll: scale(base, 0.3),
    'scroll-hover': scale(base, 0.42),
  };
}

export function normalizeSettings(input) {
  const source = input && typeof input === 'object' ? input : {};
  return {
    theme:
      source.theme === CUSTOM_THEME_ID ||
      Object.prototype.hasOwnProperty.call(THEMES, source.theme)
        ? source.theme
        : DEFAULT_SETTINGS.theme,
    customColor:
      typeof source.customColor === 'string' && HEX_COLOR.test(source.customColor)
        ? source.customColor.toLowerCase()
        : DEFAULT_SETTINGS.customColor,
    background:
      source.background === NO_BACKGROUND_ID ||
      Object.prototype.hasOwnProperty.call(GRADIENTS, source.background)
        ? source.background
        : DEFAULT_SETTINGS.background,
    brightness: clamp(
      Number(source.brightness),
      BRIGHTNESS_RANGE.min,
      BRIGHTNESS_RANGE.max,
      DEFAULT_SETTINGS.brightness
    ),
    startupVolume: clamp(
      Number(source.startupVolume),
      0,
      100,
      DEFAULT_SETTINGS.startupVolume
    ),
  };
}

export function loadSettings() {
  try {
    return normalizeSettings(JSON.parse(localStorage.getItem(STORAGE_KEY)));
  } catch {
    return normalizeSettings(null);
  }
}

export function saveSettings(settings) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Storage can be full or unavailable. Settings still apply for this session.
  }
}

export function applySettings(settings) {
  const root = document.documentElement;
  const palette =
    settings.theme === CUSTOM_THEME_ID
      ? { colors: buildCustomPalette(settings.customColor) }
      : THEMES[settings.theme] || THEMES[DEFAULT_SETTINGS.theme];
  Object.entries(palette.colors).forEach(([name, triplet]) => {
    root.style.setProperty(`--c-${name}`, triplet);
  });
  root.classList.toggle('light-theme', Boolean(palette.light));

  const gradient = GRADIENTS[settings.background];
  const useGradient = Boolean(gradient) && !palette.light;
  root.style.setProperty('--app-gradient', useGradient ? gradient.css : 'none');
  root.classList.toggle('gradient-bg', useGradient);

  const appRoot = document.getElementById('root');
  if (appRoot) {
    appRoot.style.filter =
      settings.brightness === 100 ? '' : `brightness(${settings.brightness / 100})`;
  }
}