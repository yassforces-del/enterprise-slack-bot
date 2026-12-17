/**
 * @fileoverview Handler for ticket action buttons (e.g., taking/claiming a ticket).
 */

import { App, BlockAction } from '@slack/bolt';
import { KnownBlock } from '@slack/types';
import logger from '../utils/logger';
import { ticketService } from '../config/container';
import { getMaxTicketsPerUser } from '../domain/services/ticketService';

export function registerTicketActionHandlers(app: App) {
  /**
   * Take ticket action → assign to agent
   */
  app.action<BlockAction>('take_ticket', async ({ ack, body, client, action }) => {
    await ack();

    const userId = body.user.id;
    const ticketId = (action as { value: string }).value;
    
    // 👈 Extract tenant teamId from the Slack action payload
    const teamId = body.team?.id ?? '';

    try {
      // 👈 Pass teamId to assignTicketToUser
      const assigned = await ticketService.assignTicketToUser(ticketId, userId, teamId);

      if (!assigned) {
        // 👈 Pass teamId to getTicketCountForUser
        const count = await ticketService.getTicketCountForUser(userId, teamId);
        const max = getMaxTicketsPerUser();
        const isLimit = count >= max;

        await client.chat.postMessage({
          channel: userId,
          text: isLimit
            ? `⚠️ You have reached the limit of ${max} assigned tickets. Please close or finish a ticket before taking a new one.`
            : `❌ Ticket \`${ticketId}\` not found.`,
        });
        return;
      }

      // 🟢 SOLUTION PROPRE : Filtrer les blocs d'actions pour détruire le bouton "Claim" et empêcher les résidus
      const existingBlocks = (body.message as { blocks?: KnownBlock[] })?.blocks ?? [];
      const staticContentBlocks = existingBlocks.filter(block => block.type !== 'actions');

      await client.chat.update({
        channel: body.channel!.id,
        ts: body.message!.ts,
        text: `✋ Ticket \`${ticketId}\` claimed by <@${userId}>`,
        blocks: [
          ...staticContentBlocks,
          {
            type: 'context',
            elements: [
              {
                type: 'mrkdwn',
                text: `✋ Claimed by <@${userId}>`,
              },
            ],
          },
        ],
      });

      await client.chat.postMessage({
        channel: userId,
        text: `✅ You have successfully claimed ticket \`${ticketId}\``,
      });

      logger.info('Ticket claimed successfully', { ticketId, userId, teamId });
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown';
      logger.error('Error in take_ticket action', {
        error: errorMessage,
        userId,
        ticketId,
        teamId,
      });
      await client.chat.postMessage({
        channel: userId,
        text: `❌ An error occurred while processing ticket \`${ticketId}\`.`,
      });
    }
  });
}