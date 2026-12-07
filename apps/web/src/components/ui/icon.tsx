const paths = {
  housing: 'M3 11 12 3l9 8 M5 10v11h5v-6h4v6h5V10',
  utilities: 'M13 2 4 14h7l-1 8 10-13h-8z',
  groceries: 'M3 9h18l-2 11H5z M7 9l4-6m6 6-4-6 M10 13v3m4-3v3',
  transport: 'M4 13l2-7h12l2 7v5H4z M4 12h16 M6 18v2m12-2v2 M7 15h1m8 0h1',
  health: 'M9 3h6v6h6v6h-6v6H9v-6H3V9h6z',
  insurance: 'M12 3 4 6v5c0 5 4 8 8 10 4-2 8-5 8-10V6z M8 12l3 3 5-6',
  taxes: 'M5 3h14v18l-3-2-4 2-4-2-3 2z M8 7h8m-8 4h8m-8 4h4',
  subscriptions: 'M4 10a8 8 0 0 1 14-4l2 2m0-5v5h-5 M20 14a8 8 0 0 1-14 4l-2-2m0 5v-5h5',
  savings: 'M3 19h18 M5 16v-4h3v4z M11 16V9h3v7z M17 16V5h3v11z',
  school: 'M2 9l10-5 10 5-10 5z M6 11v5l6 3 6-3v-5 M22 9v7',
  loans: 'M3 5h18v13H3z M3 9h18 M6 14h4',
  electronics: 'M3 4h18v13H3z M12 17v4 M7 21h10',
  telecom: 'M2 8a16 16 0 0 1 20 0 M5 12a11 11 0 0 1 14 0 M8 16a6 6 0 0 1 8 0 M12 20h.01',
  vehicleMaintenance: 'M21 7a6 6 0 0 1-8 6l-7 7a2 2 0 0 1-3-3l7-7a6 6 0 0 1 8-8l-4 4 3 3z',
  other: 'M3 5h10l8 8-8 8-10-10z M7 8h1',
  list: 'M3 5h2m4 0h12M3 12h2m4 0h12M3 19h2m4 0h12',
  cards: 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  overview: 'M3 4h18v16H3z M3 10h18 M9 10v10',
  allocation: 'M4 8h15m-4-4 4 4-4 4 M20 16H5m4-4-4 4 4 4',
  accounts: 'M3 6h17v13H3z M3 10h17 M14 14h6',
  income: 'M17 3 7 13m0-7v7h7 M3 15v5h18v-5',
  commitments: 'M4 5h16v16H4z M8 3v4m8-4v4 M4 10h16 M8 15h5',
  financing: 'M3 9 12 4l9 5H3z M6 12v5m6-5v5m6-5v5 M3 20h18',
  investments: 'M3 4v16h18 M6 15l4-5 4 2 6-7',
  preferences: 'M4 7h6m4 0h6 M4 17h10m4 0h2 M10 4v6m4 4v6',
  integrations: 'M8 3v5m8-5v5 M6 8h12v3a6 6 0 0 1-12 0z M12 17v4',
  profile: 'M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M4 21v-2a8 6 0 0 1 16 0v2',
  security: 'M12 3 4 6v5c0 5 4 8 8 10 4-2 8-5 8-10V6z M8 12l3 3 5-6',
  data: 'M5 3h9l5 5v13H5z M14 3v6h5 M8 13h8m-8 4h6',
  menu: 'M3 6h18M3 12h18M3 18h18',
  close: 'M6 6l12 12M18 6 6 18',
  eye: 'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0z',
  eyeOff:
    'M3 3l18 18 M9.5 5.3A12 12 0 0 1 12 5c6.5 0 10 7 10 7a21 21 0 0 1-3 3.8 M6.2 6.8A21 21 0 0 0 2 12s3.5 7 10 7c1.9 0 3.5-.5 5-1.3 M9 12a3 3 0 0 0 3 3',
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
