# Public project website

[`docs/index.html`](../docs/index.html) is the standalone English introduction to Personal Finance. It opens directly as a static page, without the API, a build step or a user account.

- Introduce the product through its [Monthly overview](../apps/web/src/features/planning/planning-page.tsx), using the English section labels and their reading order. Describe the workflow in prose, without fictional amounts, personal data or simulated application panels.
- Explain how spendable income, monthly payments, annual provisions, recorded spending and planned investment determine availability. Direct account transfers exclude spaces; recorded spending does not generate transfers, and an annual due date does not add another charge. Describe filtered payment, financing and investment totals; keep plans distinct from reported debt, valuations and actual cash flows. Explain that operator-configured CoinMarketCap quotes estimate crypto positions only when recorded units are available and do not replace manual valuation history.
- Describe the planning workflow, self-hosting and private accounts. Link to the repository, MIT license, installation instructions and latest release. Keep installation commands in the README so operators have one guide.
- Use local assets, [CSS](../docs/css/styles.css) and [theme-color synchronization](../docs/js/theme.js). Both appearances follow the system setting; there is no stored theme override.
- Explain the difference between clearing a financial workspace and deleting its sign-in account, and the confirmation and same-currency requirements when restoring ZIP and legacy JSON exports.
- Explain optional personal MCP access, its read-only default on activation, and the data a connected client's provider may receive.
- Keep navigation and installation links usable on a phone, maintain visible focus and a skip link, and respect reduced motion. Publishing the site is a separate operator action.
