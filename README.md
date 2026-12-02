# Drop Board

Move text, links, images, and files between your phone and computer. Open the same site on both devices and sign in with the owner password. Bridge syncs clipboard items, Drop transfers files, and Inbox searches both. The sending device can go offline after its upload completes.

## Run locally

Use Node.js 22.12 or later and npm. Install dependencies with `npm ci`. Copy `.env.example` to `.env.local` and set these values.

- `OWNER_PASSWORD` is the password you enter on each device. Use a long, unique passphrase.
- `NEXTAUTH_SECRET` is a separate random session secret. Generate it with `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`.
- `NEXTAUTH_URL` is the address both devices will use. The default is `http://localhost:3000` for testing on the host computer. Use the site's HTTPS URL for cross-device access and clipboard support.

Start with `npm run dev`. For production run `npm run build` and `npm start`. Serve it behind HTTPS. Changing the password or session secret invalidates existing sessions on restart.

To verify local transfers, run `npm run build` followed by `npm run test:transfer`. The test starts an isolated server with a temporary password and storage directory.

## Storage and hosting

Local development stores a JSON index and file bytes in `.drop-board/`, outside the public directory. Run one Node process with a persistent disk. Set `DROP_DATA_DIR` to change its location. Mount the directory on a persistent volume for containers and stop the server before copying it for a consistent backup. Both devices use the same server.

On Vercel the app uses the private Vercel Blob store connected to the production project. Vercel supplies storage credentials to the deployment. All reads go through the password-protected app. New commits to the connected production branch reuse the same store. The app accepts up to 4 MiB per upload batch on Vercel. Self-hosted uploads allow 25 MiB per image, 50 MiB for audio and documents, and 200 MiB for video, with a 200 MiB batch limit.

Links require sign-in, including one-time links. Opening a link shows its details. Starting a download consumes a use. A signed-in owner can still retrieve the original in Drop. Expired files immediately disappear from the board and downloads stop. Use Settings to reclaim space, or schedule `GET /api/cron/cleanup` with `Authorization: Bearer <CRON_SECRET>`. The included Vercel cron uses this header when you configure `CRON_SECRET`. The password gate throttles repeated failed sign-ins per server process. For shared rate limits on a scaled deployment, configure the host's login rate limiter.
