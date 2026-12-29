// Runs once at server boot. Spawning the Python Garmin MCP and logging in takes
// seconds, so start it now rather than making the first screen after a deploy
// wait for it. Failure is fine: the next call simply reconnects.
export async function register() {
  // The import must sit inside this check: Next also compiles this file for the
  // edge runtime, and only strips Node-only imports from a dead branch.
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const { warmMcp } = await import('./lib/mcp-client');
    void warmMcp();
  }
}
