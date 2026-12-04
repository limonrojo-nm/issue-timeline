export default {
  agentRules: false,
  experimental: { agentUpgrade: false, ...(process.env.TIMELINE_PACKAGE && { isrFlushToDisk: false }) },
  ...(process.env.TIMELINE_PACKAGE && { output: 'standalone' }),
}
