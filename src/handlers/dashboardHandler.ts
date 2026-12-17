/**
 * @fileoverview Handler for the /dashboard slash command.
 * Fetches real-time ticket analytics from the database for the specific tenant and renders an ephemeral dashboard in Slack.
 */

import { App } from '@slack/bolt';
import { dashboardService } from '../config/container';
import { Ticket } from '../domain/types/ticket';
import { KnownBlock, Block } from '@slack/types';
import logger from '../utils/logger';

/**
 * Registers the /dashboard slash command listener with the Slack Bolt application.
 * 
 * @param app The main Slack Bolt application instance.
 */
export function registerDashboardHandler(app: App): void {
  app.command('/dashboard', async ({ command, ack, client }) => {
    await ack();

    // 👈 Extract tenant teamId from the Slack command payload
    const teamId = command.team_id;

    try {
      // Fetch aggregated metrics and recent tickets from the domain service for this tenant
      const data = await dashboardService.getDashboardData(teamId);

      // Format the recent tickets into Slack Block Kit sections
      const ticketListBlocks: (Block | KnownBlock)[] = data.recentTickets.length > 0
        ? data.recentTickets.map((ticket: Ticket) => ({
            type: 'section',
            text: {
              type: 'mrkdwn',
              text: `• *#${ticket.id.slice(-6)}* \n${ticket.title} | Status: \`${ticket.status}\` | Priority: ${ticket.priority}`,
            },
          }))
        : [{ type: 'section', text: { type: 'mrkdwn', text: '_No tickets found._' } }];

      // Format status counts breakdown
      const statusLines = Object.entries(data.statusCounts)
        .map(([status, count]) => `• *${status}*: \`${count}\``)
        .join('\n');

      // Post the dashboard as an ephemeral message visible only to the command issuer
      await client.chat.postEphemeral({
        channel: command.channel_id,
        user: command.user_id,
        blocks: [
          {
            type: 'header',
            text: { type: 'plain_text', text: '📊 Slack CRM Dashboard', emoji: true },
          },
          {
            type: 'section',
            text: { type: 'mrkdwn', text: `*Total tickets in database:* \`${data.totalTickets}\`` },
          },
          {
            type: 'section',
            text: {
              type: 'mrkdwn',
              text: `*Status breakdown:*\n${statusLines}`,
            },
          },
          { type: 'divider' },
          {
            type: 'section',
            text: { type: 'mrkdwn', text: '*Recent tickets created:*' },
          },
          ...ticketListBlocks,
        ],
      });
    } catch (error) {
      logger.error(
        '❌ Error while displaying the dashboard:',
        error instanceof Error ? error.message : 'Unknown error'
      );
      await client.chat.postEphemeral({
        channel: command.channel_id,
        user: command.user_id,
        text: '❌ An error occurred while loading the dashboard.',
      });
    }
  });
}