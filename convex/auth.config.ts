/**
 * Optional WorkOS AuthKit authentication configuration for Convex.
 *
 * Public Anti-Cheat Arena runs require ZERO login. When WORKOS_CLIENT_ID is
 * configured in the Convex environment, authenticated team members can save
 * private custom eval gauntlets and org-scoped leaderboard histories.
 */
const workosClientId = process.env.WORKOS_CLIENT_ID;

const authConfig = {
  providers: workosClientId
    ? [
        {
          type: "customJwt" as const,
          issuer: `https://api.workos.com/user_management/${workosClientId}`,
          algorithm: "RS256" as const,
          jwks: `https://api.workos.com/sso/jwks/${workosClientId}`,
          applicationID: workosClientId,
        },
      ]
    : [],
};

export default authConfig;
