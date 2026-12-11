# TailorHub — Custom Stitching & Ready-Made E-Commerce Platform

TailorHub is a complete, single-client web application built for a custom-stitching atelier and ready-made fashion store. **Admin** is the highest role with full control over staff roles, per-role & per-user module permissions, and live theme/UI customization.

---

## Key Features

- **Custom Stitching & Tailoring**:
  - Configurable stitching services, shop-provided luxury fabrics or client-supplied cloth, saved body measurement profiles, QR garment tracking, and real-time order chat.
- **Ready-Made E-Commerce**:
  - Product catalog, categories/masters, search, cart, wishlist, customer reviews, and end-to-end order tracking.
- **Live Theme & UI Customizer** (`/admin/appearance`):
  - Customize **Primary, Accent, Background, Card, Border, and Input colors** plus **Luxury Palettes**.
  - Switch **Card Styles** (`Bordered`, `Elevated`, `Flat`, `Glass`), **Input Styles** (`Outlined`, `Filled`, `Underlined`), **Button Shapes** (`Rounded`, `Pill`, `Sharp`), and **Corner Radius** in real time.
- **Easy Role & User Permissions** (`/admin/permissions`):
  - Create custom permission modules (`PermissionModule`) and toggle **View / Add / Edit / Delete** by **Role** or by **Individual User**.
  - Sidebar navigation and customer panels update dynamically from database permissions.
- **Authentication**:
  - Email + Password (`bcrypt-ts`), 6-digit Email OTP, WebAuthn Passkeys, and optional Google / Facebook OAuth.

---

## Roles & What Each Role Can See

| Role | Portal URL | What They Can See & Do |
| :--- | :--- | :--- |
| **Admin** (`ADMIN`) | `/admin/dashboard` | **Highest Role.** Full control over the shop: users, staff roles & passwords (`/admin/roles`), role & per-user permissions (`/admin/permissions`), theme/UI customizer (`/admin/appearance`), products, fabrics, stitching services, custom & ready-made orders, tailor payouts, order chats, blogs, reviews, plus direct access to Accountant and Customer Care consoles. |
| **Accountant** (`ACCOUNTANT`) | `/accountant/dashboard` | Financial overview, gross revenue (custom stitching + ready-made), customer payment ledger, and tailor payout approvals/settlements (`/accountant/payouts`). |
| **Customer Care** (`CUSTOMER_CARE`) | `/customer-care/dashboard` | Live order conversations (`/customer-care/chats`), complaint & return resolution (`/customer-care/complaints`), and customer order lookup (`/customer-care/orders`). |
| **Tailor** (`TAILOR`) | `/tailor/dashboard` | Own assigned custom orders (`/tailor/orders`), client measurements & fabric specs, QR scanning, status updates, finished garment photo upload, order chat, and earnings/payouts. |
| **Customer** (`CUSTOMER`) | `/customer/dashboard` | Place custom stitching orders, shop ready-made clothing, manage saved measurements & addresses, view their own orders, and chat with tailors or Customer Care. |

---

## Seeded Login Accounts

Run `npm run seed` and sign in at `/login` (or use the **Quick-Fill Role Accounts** on `/login`):

| Role | Email | Password |
| :--- | :--- | :--- |
| **Admin** | `admin@tailorhub.com` | `Admin@123` |
| **Accountant** | `accountant@tailorhub.com` | `Accountant@123` |
| **Customer Care** | `care@tailorhub.com` | `Care@123` |
| **Tailor** | `tailor1@tailorhub.com` | `Tailor@123` |
| **Customer** | `customer1@example.com` | `Customer@123` |

---

## Setup & Commands

1. **Install dependencies**:
   ```bash
   npm install
   ```

2. **Configure `.env` / `.env.local`**:
   - `DATABASE_URL` (PostgreSQL)
   - `NEXTAUTH_SECRET` / `AUTH_SECRET`
   - `NEXTAUTH_URL="http://localhost:3000"`

3. **Generate Prisma Client & Seed Database**:
   ```bash
   npx prisma generate
   npm run seed
   ```

4. **Run Development Server**:
   ```bash
   npm run dev
   ```

5. **Run Production Build & Server**:
   ```bash
   npm run build
   npm run start
   ```
