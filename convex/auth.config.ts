/**
 * Optional WorkOS AuthKit authentication configuration for Convex.
 *
 * Public Anti-Cheat Arena runs require ZERO login, so `providers` defaults to
 * empty until WorkOS AuthKit is enabled in production. To enforce WorkOS JWT
 * verification in Convex, set `WORKOS_CLIENT_ID` via `npx convex env set` and
 * uncomment the `customJwt` WorkOS provider entry below.
 *
 * WorkOS issuer pattern:
 *   issuer: `https://api.workos.com/user_management/${WORKOS_CLIENT_ID}`
 *   jwks:   `https://api.workos.com/sso/jwks/${WORKOS_CLIENT_ID}`
 */
const authConfig = {
  providers: [] as Array<{
    type: "customJwt";
    issuer: string;
    algorithm: "RS256";
    jwks: string;
    applicationID: string;
  }>,
};

export default authConfig;
