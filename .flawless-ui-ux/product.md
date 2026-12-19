# TailorHub — Product Context

## Product

TailorHub is a single-client web application combining a bespoke custom-stitching atelier with a ready-made fashion e-commerce store.

- **Confirmed scope (2026-12-19)**: Future `flawless-ui-ux` work covers all surfaces across the application — the customer-facing storefront and custom-stitching flow, plus the four internal role portals (Tailor, Customer Care, Accountant, and Admin).

## Audience and tasks

Observed from [README.md](../README.md) and the routes under `app/`:

- **Customers (`CUSTOMER`, `/`, `/products`, `/custom-stitching`, `/customer/dashboard`)**: Browse ready-made clothing, configure custom stitching orders (using shop-provided fabrics or client-supplied cloth), manage saved body measurement profiles and delivery addresses, check out, track orders, and chat with tailors or Customer Care.
- **Tailors (`TAILOR`, `/tailor/dashboard`, `/tailor/orders`)**: View assigned custom orders, inspect client measurements and fabric specifications, scan QR garment tracking codes, update stitching progress, upload finished garment photos, chat on orders, and track earnings/payouts.
- **Customer Care (`CUSTOMER_CARE`, `/customer-care/dashboard`)**: Handle live order conversations (`/customer-care/chats`), resolve complaints and returns (`/customer-care/complaints`), and look up customer orders (`/customer-care/orders`).
- **Accountants (`ACCOUNTANT`, `/accountant/dashboard`)**: Monitor financial overview and gross revenue across custom stitching and ready-made orders, review the customer payment ledger, and approve/settle tailor payouts (`/accountant/payouts`).
- **Admins (`ADMIN`, `/admin/dashboard`)**: Full operational and system control — manage users, staff roles (`/admin/roles`), per-role and per-user module permissions (`/admin/permissions`), products, fabrics, stitching services, orders, payouts, chats, blogs, and reviews, plus direct access to Accountant and Customer Care consoles.

## Platform and stack

Observed in [package.json](../package.json), [components.json](../components.json), and [app/layout.tsx](../app/layout.tsx):

- **Framework**: Next.js `^16.5.1` (App Router under `app/`), React `19.2.0`, TypeScript `^5`
- **Styling & UI primitives**: Tailwind CSS `^4.1.9` (`@tailwindcss/postcss`, `app/globals.css`), `tw-animate-css` / `tailwindcss-animate`, shadcn/ui (`new-york` style, `cssVariables: true`), Radix UI primitives, `lucide-react` icons, `recharts`, `@tiptap/react`, `embla-carousel-react`, `vaul`, `cmdk`, `sonner`
- **Backend & Auth**: Prisma `^7.2.0` (`@prisma/adapter-pg`, PostgreSQL), NextAuth `4.24.13` (Credentials, 6-digit Email OTP, WebAuthn passkeys via `@simplewebauthn/*`, optional Google/Facebook OAuth), Socket.IO `^4.8.3`
- **Media, Documents & PWA**: ImageKit, `jspdf`, `qrcode`, `jsbarcode`, `web-push`, Vercel Analytics, and PWA service-worker/install prompts

## Capabilities and constraints

- **Theme model (updated 2026-12-19)**: Uses fixed Light and Dark themes via `next-themes` (`ThemeToggle`) and the default outlined input/select styles in [app/globals.css](../app/globals.css); runtime appearance customization (`/admin/appearance`, `/api/theme`) was removed.
- **Dynamic permissions (`/admin/permissions`)**: Sidebar navigation and panel visibility update dynamically from database `PermissionModule` rules per role and per user.
- **Multi-language support**: [app/layout.tsx](../app/layout.tsx) configures `en-IN`, `hi-IN`, `mr-IN`, `bn-IN`, `ta-IN`, `te-IN`, `gu-IN`, `kn-IN`, `ml-IN`, `pa-IN` (plus `x-default`) via `getServerLanguage()` and `getServerDictionary()`. User-facing copy should preserve or extend the existing i18n dictionary rather than bypassing localization.
- **PWA & responsive viewport**: Configured with `viewportFit: "cover"`, light/dark `themeColor`, install prompts, and push notification prompts; layouts must work cleanly across desktop and mobile viewports.
- **UI/UX inspection setup (confirmed 2026-12-19)**: `flawless-ui-ux` `3.0.0` is installed at project scope for Antigravity (`.agents/skills/flawless-ui-ux`). Local browser inspection uses installed Google Chrome (`C:\Program Files\Google\Chrome\Application\chrome.exe`) via `--browser-executable` or `FLAWLESS_BROWSER_EXECUTABLE`.

## Brand commitments

- **Name & positioning**: **TailorHub** — "Custom Stitching & Premium Ready-Made Fashion".
- **Authoritative copy & theming**: Existing brand identity, localized dictionary copy, and the fixed Light/Dark atelier palette with default input styling are preserved.

## Sources and open questions

### Sources

- [README.md](../README.md) sha256: `de1a17f18865e5083c7d9e94057b65c9d30ada886192b0503169d08ef2738c8a`
- [package.json](../package.json) sha256: `53be3c2ccd02ee2cbe641a1e31b209a94244188d98d9c4b32894d7e27734bd68`
- [app/layout.tsx](../app/layout.tsx)
- [app/page.tsx](../app/page.tsx)
- [components.json](../components.json)
- [IMPLEMENTATION_SUMMARY.md](../IMPLEMENTATION_SUMMARY.md)

### Open questions

- Which specific surface or user flow should be inspected or refined first (for example: landing page `/`, `/custom-stitching`, `/products`, `/cart`, or a specific role portal)?
- Whether `.agents/skills/flawless-ui-ux` and `.flawless-ui-ux/product.md` should be committed to version control or ignored locally.
