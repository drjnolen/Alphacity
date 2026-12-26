// Build the same exact consent text in the Worker and the bundled browser gate.
export function leaderboardChallenge({ origin, wallet, id, expiresAt }) {
  return `Alpha City Climb leaderboard\nSign in to record ranked runs and choose a public username.\nNo transaction or fee.\nOrigin: ${origin}\nWallet: ${wallet}\nNonce: ${id}\nExpires: ${new Date(expiresAt).toISOString()}`;
}
