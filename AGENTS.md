<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## TailorHub Deployment & Notification Architecture Rules

1. **Deployment Targets Only (Vercel & Forkrail):**
   - Only **Vercel** (`https://tailor-shop-seven.vercel.app`) and **Forkrail** (`https://tailor-shop-e-commerce.forkrail.app`) are active deployment targets for this repository.
   - Do **not** add Cloudflare Workers, `wrangler.toml`, or `wrangler.jsonc` files. (If GitHub shows `Workers Builds: tailor-shop-e-commerce`, remove the Git-connected Worker directly from Cloudflare Dashboard -> Workers & Pages.)
   - Dual Android APKs (`TailorHub-vercel-latest.apk` and `TailorHub-latest.apk`) are built by `.github/workflows/android-auto-build.yml` via `scripts/release-android.mjs --bump --push` with each backend URL compiled into `apps/mobile/src/config/deployment.ts`.

2. **No Vercel Cron (`/api/cron/*` Removed):**
   - Do **not** add `"crons"` to `apps/web/vercel.json` or `/api/cron/*` endpoints. Vercel Hobby limits & `CRON_SECRET` errors must be avoided, and serverless function counts should stay minimal.
   - Release sync & update broadcast run automatically via `GET /api/app-release` and `GET /api/notifications` (`syncReleaseManifestAndNotify()`).
   - Birthday notifications and outbound message queue retries flush automatically via `/api/notifications`, `/api/admin/dashboard`, and `/api/admin/message-queue`.

3. **Android Background Notifications & OTA Auto-Update (Works Even When App Is Closed):**
   - **Headless Background Execution:** `apps/mobile/index.ts` imports `apps/mobile/src/tasks/backgroundNotifications.ts` before `registerRootComponent(App)`. That defines `TAILORHUB_BACKGROUND_NOTIFY_TASK` using `expo-task-manager` + `expo-background-task` (Android `WorkManager`, `minimumInterval: 15`), registered inside `apps/mobile/src/context/NotificationAndUpdateContext.tsx`.
   - **Shared Sync Engine:** Both foreground polling and the headless background task reuse `apps/mobile/src/lib/notificationSync.ts` and `apps/mobile/src/config/apiBaseUrl.ts` so the APK always queries its baked Vercel/Forkrail API URL and deduplicates notifications cleanly via `AsyncStorage`.
   - **Notification Tap Handling:** `NotificationAndUpdateContext.tsx` handles both `addNotificationResponseReceivedListener` and cold-start `getLastNotificationResponseAsync()` so tapping an `APP_UPDATE` tray notification immediately opens the in-app Update Modal.
   - **Backend Push Delivery:** `apps/web/lib/notifications.ts` (`createNotification`) and `apps/web/lib/broadcast-notification.ts` (`broadcastSystemNotification`) deliver remote pushes to registered `db.mobileDeviceToken` devices via `apps/web/lib/mobile-push.ts` (supports Expo Push API and FCM HTTP v1 / legacy `FCM_SERVER_KEY` whenever Firebase/Expo credentials are configured, while gracefully skipping synthetic `th-*` fallback tokens).
   - **Verification Rule:** Whenever editing `apps/web` or `apps/mobile`, always verify `WEB_TSC`, `MOB_TSC`, `yarn build:web`, and Expo Android Metro bundling before finishing, and maintain both background notification sync and `APP_UPDATE` deduplication.
