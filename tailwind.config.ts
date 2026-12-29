import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}', './lib/**/*.ts'],
  theme: {
    extend: {
      colors: {
        surface: {
          DEFAULT: '#0d1211',
          card: '#151c1a',
          raised: '#1f2926',
          border: '#28332f',
        },
        // Text, brightest to quietest. `muted` is the floor for anything that
        // must be read; `faint` is for icons and decoration only.
        fg: '#ecf2ef',
        body: '#cdd8d3',
        muted: '#94a39c',
        faint: '#62716a',
        primary: {
          DEFAULT: '#37cf96',
          ink: '#04231a', // text on a primary fill
          dim: '#12312a',
        },
        warn: '#e9b949',
        danger: '#f2807b',
        // Session types. Checked for color-blind separation on surface-card;
        // always shown next to a label or icon, never alone.
        kind: {
          easy: '#1aa874',
          quality: '#d97a2b',
          long: '#4b8ff0',
          ride: '#c060c8',
        },
      },
      fontFamily: {
        sans: ['var(--font-sans)', 'system-ui', 'sans-serif'],
        display: ['var(--font-display)', 'var(--font-sans)', 'sans-serif'],
      },
    },
  },
  plugins: [],
};

export default config;
