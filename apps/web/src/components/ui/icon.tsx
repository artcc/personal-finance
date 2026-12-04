const paths = {
  overview: 'M3 4h18v16H3z M3 10h18 M9 10v10',
  allocation: 'M4 8h15m-4-4 4 4-4 4 M20 16H5m4-4-4 4 4 4',
  accounts: 'M3 6h17v13H3z M3 10h17 M14 14h6',
  income: 'M17 3 7 13m0-7v7h7 M3 15v5h18v-5',
  commitments: 'M4 5h16v16H4z M8 3v4m8-4v4 M4 10h16 M8 15h5',
  financing: 'M3 9 12 4l9 5H3z M6 12v5m6-5v5m6-5v5 M3 20h18',
  investments: 'M3 4v16h18 M6 15l4-5 4 2 6-7',
  preferences: 'M4 7h6m4 0h6 M4 17h10m4 0h2 M10 4v6m4 4v6',
  security: 'M12 3 4 6v5c0 5 4 8 8 10 4-2 8-5 8-10V6z M8 12l3 3 5-6',
  data: 'M5 3h9l5 5v13H5z M14 3v6h5 M8 13h8m-8 4h6',
  menu: 'M3 6h18M3 12h18M3 18h18',
  close: 'M6 6l12 12M18 6 6 18',
} as const;

export function Icon({ name }: { name: keyof typeof paths }) {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d={paths[name]} />
    </svg>
  );
}
