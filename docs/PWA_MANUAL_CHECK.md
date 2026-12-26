# Manual PWA check

Automated service-worker tests verify app-shell caching, online caching of the match response, and offline response reuse. Run this browser check on the deployed site before submission:

1. Open the live site in Chrome or Edge and wait for the live score and player cards to load.
2. Install the app from the browser's install control. On iOS, use Add to Home Screen.
3. With the app open, use DevTools → Application → Service Workers to confirm `/sw.js` is activated. In Cache Storage, confirm the app shell and a `/api/matches` response are present.
4. Open DevTools → Network, select **Offline**, then reload the installed app.
5. Confirm the last saved match score and player cards render, an offline status is visible, and the browser remains usable. Live balls, chat, predictions, and Ask the match should show their offline/error state rather than pretend to have updated.
6. Return Network to **Online** and reload. Confirm the live sequence advances again and the app reconnects.

Record browser/version, deployment URL, and pass/fail notes in the submission walkthrough. The browser automation surface in the development session was unavailable, so this manual run remains outstanding.
