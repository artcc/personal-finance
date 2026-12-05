# Public project website

[`docs/index.html`](../docs/index.html) is the standalone English introduction to Personal Finance. It opens directly as a static page, without the API, a build step or a user account.

- Explain what a monthly plan answers and illustrate the relationship between income, commitments, destinations and availability without sample account balances or personal data.
- Show how annual provisions and planned investments affect availability. Describe itemised transfers and filtered payment, financing and investment totals; keep plans distinct from reported debt and actual cash flows.
- Describe the planning workflow, self-hosting and private accounts. Link to the repository, MIT license, installation instructions and latest release. Keep installation commands in the README so operators have one guide.
- Use local assets, [CSS](../docs/css/styles.css) and [theme-color synchronization](../docs/js/theme.js). Both appearances follow the system setting; there is no stored theme override.
- Explain the difference between clearing a financial workspace and deleting its sign-in account, and the confirmation and same-currency requirements when restoring ZIP and legacy JSON exports.
- Keep navigation and installation links usable on a phone, maintain visible focus and a skip link, and respect reduced motion. Publishing the site is a separate operator action.
