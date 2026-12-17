import { WebClient } from '@slack/web-api';
import {
  getCategoryLabel,
  getPriorityEmoji,
  CATEGORY_TO_DEPARTMENT,
  DEPARTMENTS,
} from '../../config/categories';
import { ApprovalRequest } from '../types/approval';
import { Ticket } from '../types/ticket';
import { labelStatus, labelPriority } from '../../utils/ticketStatus';
import logger from '../../utils/logger';

export interface DepartmentDetails {
  name: string;
  emoji: string;
  channel: string;
  key?: string;
}

/**
 * Type guard to check if an unknown error contains Slack-specific error data.
 */
function hasSlackErrorData(err: unknown): err is { data: { error?: string } } {
  return typeof err === 'object' && err !== null && 'data' in err;
}

export class NotificationManager {
  // Inject the WebClient instance through the constructor
  constructor(private readonly client: WebClient) {}

  /**
   * --- PRIVATE UTILITY METHODS (Security & Validation) ---
   */
  private getDepartmentInfo(department: string): DepartmentDetails | undefined {
    const deptInfo = DEPARTMENTS[department];
    if (!deptInfo) {
      logger.error('Department not found in configuration', { department });
      return undefined;
    }
    return deptInfo;
  }

  /**
   * --- SLACK BLOCK BUILDERS (UI) ---
   */
  private buildApprovalRequestBlocks(
    request: ApprovalRequest,
    deptInfo: DepartmentDetails,
    categoryLabel: string
  ) {
    return [
      {
        type: 'header',
        text: { type: 'plain_text', text: '📋 New approval request', emoji: false }
      },
      {
        type: 'section',
        fields: [
          { type: 'mrkdwn', text: `*From:*\n<@${request.requestedBy}>` },
          { type: 'mrkdwn', text: `*ID:*\n\`${request.approvalId}\`` },
          { type: 'mrkdwn', text: `*Category:*\n${categoryLabel}` },
          { type: 'mrkdwn', text: `*Priority:*\n${getPriorityEmoji(request.ticketData.priority)} ${labelPriority(request.ticketData.priority)}` }
        ]
      },
      {
        type: 'section',
        text: { type: 'mrkdwn', text: `*Title:*\n${request.ticketData.title}` }
      },
      {
        type: 'section',
        text: { type: 'mrkdwn', text: `*Description:*\n${request.ticketData.description}` }
      },
      { type: 'divider' },
      {
        type: 'section',
        text: {
          type: 'mrkdwn',
          text: `💡 *Automatic suggestion:*\n${deptInfo.emoji} *${deptInfo.name}*\n\n_Based on category "${categoryLabel}"_`
        }
      },
      {
        type: 'actions',
        block_id: 'approval_actions',
        elements: [
          {
            type: 'button',
            text: { type: 'plain_text', text: `✅ Approve → ${deptInfo.name}`, emoji: true },
            style: 'primary',
            action_id: 'approve_suggested',
            value: JSON.stringify({ approvalId: request.approvalId, dept: deptInfo.key })
          },
          {
            type: 'button',
            text: { type: 'plain_text', text: '🔄 Choose other department', emoji: true },
            action_id: 'approve_choose_dept',
            value: request.approvalId
          },
          {
            type: 'button',
            text: { type: 'plain_text', text: '❌ Reject', emoji: true },
            style: 'danger',
            action_id: 'reject_ticket',
            value: request.approvalId
          }
        ]
      }
    ];
  }

  private buildApprovalSuccessBlocks(
    ticketId: string,
    ticketTitle: string,
    deptInfo: DepartmentDetails,
    ticketStatus: Ticket['status'],
    ticketPriority: Ticket['priority'],
    managerComment?: string
  ) {
    return [
      {
        type: 'section',
        text: { type: 'mrkdwn', text: '✅ *Request approved!*' }
      },
      {
        type: 'section',
        fields: [
          { type: 'mrkdwn', text: `*Ticket:*\n#${ticketId}` },
          { type: 'mrkdwn', text: `*Title:*\n${ticketTitle}` },
          { type: 'mrkdwn', text: `*Assigned to:*\n${deptInfo.emoji} ${deptInfo.name}` },
          { type: 'mrkdwn', text: `*Status:*\n🟢 ${labelStatus(ticketStatus)}` },
          { type: 'mrkdwn', text: `*Priority:*\n${getPriorityEmoji(ticketPriority)} ${String(labelPriority(ticketPriority))}` }
        ]
      },
      ...(managerComment ? [{
        type: 'section' as const,
        text: {
          type: 'mrkdwn' as const,
          text: `*Manager comment:*\n> ${managerComment}`
        }
      }] : [])
    ];
  }

  /**
   * --- PUBLIC METHODS (Instance-based using this.client) ---
   */

  async notifyApprovalRequest(request: ApprovalRequest): Promise<void> {
    try {
      const categoryKey = request.ticketData.category as keyof typeof CATEGORY_TO_DEPARTMENT;
      const suggestedDept = CATEGORY_TO_DEPARTMENT[categoryKey];
      const deptInfo = this.getDepartmentInfo(suggestedDept);

      if (!deptInfo) {
        throw new Error(`Department ${suggestedDept} not configured`);
      }

      const categoryLabel = getCategoryLabel(request.ticketData.category);

      await this.client.chat.postMessage({
        channel: request.assignedToManager,
        text: `📋 New approval request from <@${request.requestedBy}>`,
        blocks: this.buildApprovalRequestBlocks(request, { ...deptInfo, key: suggestedDept }, categoryLabel)
      });

      logger.info('✅ Notification sent to manager successfully', {
        managerId: request.assignedToManager,
        approvalId: request.approvalId,
        suggestedDept
      });
    } catch (error) {
      logger.error('Manager notification error occurred', {
        error: (error instanceof Error) ? error.message : 'Unknown error',
        requestId: request.approvalId
      });
      throw error;
    }
  }

  async notifyApprovalSuccess(
    userId: string,
    _approvalId: string,
    ticketId: string,
    ticketTitle: string,
    department: string,
    managerComment?: string,
    ticketStatus: Ticket['status'] = 'open',
    ticketPriority: Ticket['priority'] = 'medium'
  ): Promise<void> {
    const deptInfo = this.getDepartmentInfo(department);
    if (!deptInfo) return;

    await this.client.chat.postMessage({
      channel: userId,
      text: `✅ Request approved: ticket #${ticketId} (${ticketTitle})`,
      blocks: this.buildApprovalSuccessBlocks(ticketId, ticketTitle, deptInfo, ticketStatus, ticketPriority, managerComment)
    });

    logger.info('✅ Approval success notification sent', { userId, ticketId });
  }

  async notifyApprovalRejection(
    userId: string,
    approvalId: string,
    ticketTitle: string,
    reason?: string
  ): Promise<void> {
    await this.client.chat.postMessage({
      channel: userId,
      text: `❌ Request rejected: ${ticketTitle} (ID ${approvalId})`,
      blocks: [
        {
          type: 'section',
          text: { type: 'mrkdwn', text: '❌ *Request rejected*' }
        },
        {
          type: 'section',
          fields: [
            { type: 'mrkdwn', text: `*Title:*\n${ticketTitle}` },
            { type: 'mrkdwn', text: `*ID:*\n\`${approvalId}\`` }
          ]
        },
        ...(reason ? [{
          type: 'section' as const,
          text: {
            type: 'mrkdwn' as const,
            text: `*Reason:*\n> ${reason}`
          }
        }] : []),
        {
          type: 'context',
          elements: [
            { type: 'mrkdwn', text: '💡 You can submit a new request using the `ticket` command' }
          ]
        }
      ]
    });

    logger.info('✅ Rejection notification sent', { userId, approvalId });
  }

  async notifyDepartment(
    department: string,
    ticketId: string,
    ticketTitle: string,
    ticketDescription: string,
    priority: Ticket['priority'],
    requesterId: string,
    managerId: string
  ): Promise<void> {
    const deptInfo = this.getDepartmentInfo(department);
    if (!deptInfo) return;

    if (!deptInfo.channel) {
      logger.warn('Department channel is not configured', { department });
      return;
    }

    try {
      await this.client.chat.postMessage({
        channel: deptInfo.channel,
        text: `🎫 New ticket assigned: #${ticketId} (${ticketTitle})`,
        blocks: [
          {
            type: 'header',
            text: { type: 'plain_text', text: '🎫 New ticket assigned', emoji: true }
          },
          {
            type: 'section',
            fields: [
              { type: 'mrkdwn', text: `*Ticket:*\n#${ticketId}` },
              { type: 'mrkdwn', text: `*Priority:*\n${getPriorityEmoji(priority)} ${labelPriority(priority)}` },
              { type: 'mrkdwn', text: `*Requester:*\n<@${requesterId}>` },
              { type: 'mrkdwn', text: `*Approved by:*\n<@${managerId}>` }
            ]
          },
          {
            type: 'section',
            text: { type: 'mrkdwn', text: `*Title:*\n${ticketTitle}` }
          },
          {
            type: 'section',
            text: { type: 'mrkdwn', text: `*Description:*\n${ticketDescription}` }
          },
          {
            type: 'actions',
            elements: [
              {
                type: 'button',
                text: { type: 'plain_text', text: '✋ Claim ticket', emoji: true },
                style: 'primary',
                action_id: 'take_ticket',
                value: ticketId
              }
            ]
          }
        ]
      });

      logger.info('✅ Department notification sent', { department, ticketId });
    } catch (error) {
      const slackError = hasSlackErrorData(error) ? error.data.error : undefined;
      if (slackError === 'channel_not_found' || slackError === 'not_in_channel') {
        logger.warn('Department channel is inaccessible', {
          department,
          channel: deptInfo.channel,
          error: slackError,
        });
        return;
      }

      logger.error('Department notification error occurred', {
        department,
        channel: deptInfo.channel,
        error: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }
  }
}