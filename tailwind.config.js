/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        void: '#07090D',
        carbon: '#0F131A',
        carbon2: '#131923',
        hair: '#1E2633',
        hair2: '#2A3445',
        ink: '#E8ECF2',
        mute: '#8A96A8',
        dim: '#5B6678',
        emerald: '#00F5A0',
        vermilion: '#FF2A5F',
        cobalt: '#2979FF',
        amber: '#FFB800',
      },
      fontFamily: {
        display: ['Syne', 'system-ui', 'sans-serif'],
        sans: ['"Plus Jakarta Sans"', 'Inter', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      letterSpacing: {
        tightest: '-0.045em',
        tighter2: '-0.03em',
      },
      transitionTimingFunction: {
        spring: 'cubic-bezier(0.16, 1, 0.3, 1)',
      },
      maxWidth: {
        frame: '1440px',
      },
    },
  },
  plugins: [],
};
