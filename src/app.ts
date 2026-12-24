/**
 * Main entry point for the Slack application.
 *
 * Responsibilities:
 * - Load environment variables
 * - Verify required tokens are present
 * - Initialize Slack app in Socket Mode (Multi-tenant via Prisma)
 * - Register all handlers
 * - Start the bot
 */
import 'dotenv/config';
import { App } from '@slack/bolt';

import logger from './utils/logger';
import { slackInstallationStore } from './infrastructure/slack/slackInstallationStore';

// Handlers
import { registerTicketWizardHandlers } from './handlers/ticketWizardHandler';
import { registerWeatherHandlers } from './handlers/weatherHandler';
import { registerMessageHandlers } from './handlers/messageHandler';
import { registerFeedbackHandlers } from './handlers/feedbackHandler';
import { registerApprovalHandlers } from './handlers/ApprovalRequestHandler';
import { registerTicketActionHandlers } from './handlers/ticketActionHandler';
import { registerDashboardHandler } from './handlers/dashboardHandler';
import { registerRagHandlers } from './handlers/ragHandler';


// --------------------------------------------------
// Verify Slack tokens
// --------------------------------------------------
const requiredTokens = [
  'SLACK_APP_TOKEN',
  'SLACK_CLIENT_ID',
  'SLACK_CLIENT_SECRET',
  'SLACK_STATE_SECRET',
];
for (const token of requiredTokens) {
  if (!process.env[token]) {
    logger.error(`❌ Token ${token} missing from .env`);
    process.exit(1);
  }
}
logger.info('✅ All tokens present');

// --------------------------------------------------
// Main Slack application instance (Multi-tenant / Socket Mode)
// --------------------------------------------------
const app = new App({
  socketMode: true,
  appToken: process.env.SLACK_APP_TOKEN,
  clientId: process.env.SLACK_CLIENT_ID,
  clientSecret: process.env.SLACK_CLIENT_SECRET,
  stateSecret: process.env.SLACK_STATE_SECRET,
  installationStore: slackInstallationStore,
  scopes: [
    'chat:write',
    'app_mentions:read',
    'commands',
    'channels:history',
    'groups:history',
    'im:history',
    'im:write',
    'team:read',
    'users:read',
  ],
});


// --------------------------------------------------
// Global middleware: measure handler execution time
// --------------------------------------------------
app.use(async ({ next }) => {
  const label = `handler-${Date.now()}`;
  console.time(label);
  await next();
  console.timeEnd(label);
});
// --------------------------------------------------
// Global error handler (Bolt SDK safety net)
// --------------------------------------------------
app.error(async (error) => {
  logger.error(
    '❌ Unhandled Slack Bolt error',
    error instanceof Error ? error.message : String(error)
  );
  await Promise.resolve();
});

// --------------------------------------------------
// Register handlers
// --------------------------------------------------
registerTicketWizardHandlers(app);
registerWeatherHandlers(app);
registerMessageHandlers(app);
registerFeedbackHandlers(app);
registerApprovalHandlers(app);
registerTicketActionHandlers(app);
registerDashboardHandler(app);
registerRagHandlers(app);



// --------------------------------------------------
// Start the application
// --------------------------------------------------
void (async () => {
  try {
    await app.start(process.env.PORT || 3000);
    logger.info(`⚡ Slack bot started and listening in Socket Mode on port ${process.env.PORT || 3000}!`);
  } catch (error) {
    logger.error(
      '❌ Failed to start bot',
      error instanceof Error ? error.message : 'Unknown error'
    );
    process.exit(1);
  }
})();