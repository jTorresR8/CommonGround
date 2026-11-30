# Social connections

The profile page can link and disconnect authorized LinkedIn, Instagram, GitHub, and Discord accounts. CommonGround stores the provider account ID and display name on the signed-in user account. Links are private until a user chooses Show in Discovery, and access tokens are discarded after the profile lookup.

1. Apply migration `024_create_social_connections.sql` to the dev database after migrations 001–023.
2. For LinkedIn, enable **Sign In with LinkedIn using OpenID Connect** in the developer app. For Instagram, set up **Instagram API with Instagram Login** in the Meta app. Instagram supports professional Business and Creator accounts. Register a dedicated GitHub OAuth App, and create a Discord application in the Developer Portal. Register each callback from the example env file. GitHub requests read-only profile access and Discord requests the identify scope.
3. Set the provider's client ID, client secret, and redirect URI in the ignored `server/.env` file. Use the exact URI registered with the provider. Keep the callback on the same hostname as the app's session cookie. For local LinkedIn testing, the Vite proxy can forward `http://localhost:5173/api/social-connections/linkedin/callback`. Use the corresponding `/api/social-connections/instagram/callback` path with the HTTPS host registered in Meta.
4. Set `CLIENT_URL` to the frontend origin and restart the backend. Sign in to CommonGround, open the Profile page, and use **Connect your socials**.
5. After granting permission, confirm the account name appears on the card. Select **Disconnect** and confirm the card returns to **Connect**.

Apply `025_add_discovery_social_links.sql` after 024 to enable discovery sharing. On Profile, choose **Show in Discovery** for each linked account to share. For LinkedIn, enter your public profile URL first. The profile URL is supplied by the user because LinkedIn only returns a name and ID to this app. **Hide from Discovery** removes the link from other users' profile previews without disconnecting your account.

For the demo, share a link from account A. From a different signed-in account that can discover A, open A's full profile card and look for **Social links**. Reload Discovery after changing sharing settings.

Run `npm test --prefix server` to test all four providers without live accounts. The route test uses a local Express server, with a test database object and provider responses.
