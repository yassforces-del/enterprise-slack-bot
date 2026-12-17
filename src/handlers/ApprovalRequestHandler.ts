/**
 * @fileoverview Handler for Slack approval interactions, modals, and workflow execution.
 */

import { App, BlockAction, ButtonAction, ViewSubmitAction } from '@slack/bolt';
import { notificationManager } from '../config/container';
import { approvalWorkflow as workflow, ticketService } from '../config/container';
import { LazyLoadService } from '../domain/services/lazyLoadService';
import { DEPARTMENTS } from '../config/categories';
import logger from '../utils/logger';
import { z } from 'zod';
import type { ApprovalRequest } from '../domain/types/approval';

// ==========================================
// ZOD VALIDATION SCHEMAS
// ==========================================

const ApprovalPayloadSchema = z.object({
  approvalId: z.string(),
  dept: z.string()
});

const ModalMetadataSchema = z.object({
  approvalId: z.string(),
  channelId: z.string().optional(),
  messageTs: z.string().optional()
});

/**
 * Parse and validate Slack modal private metadata (with clean backward compatibility)
 */
function parseMetadata(metadataRaw: string) {
  if (metadataRaw && metadataRaw.trim().startsWith('{')) {
    try {
      const parsed: unknown = JSON.parse(metadataRaw);
      const result = ModalMetadataSchema.safeParse(parsed);
      if (result.success) {
        return result.data;
      }
    } catch (error) {
      logger.debug('Metadata is not valid JSON, falling back to raw string', { metadataRaw, error });
    }
  }

  // Backward compatibility if it's just a raw ID string
  return {
    approvalId: metadataRaw,
    channelId: undefined,
    messageTs: undefined
  };
}

// ==========================================
// UI / MODAL BUILDERS (Helpers)
// ==========================================

function buildCustomDeptModal(request: ApprovalRequest, departments: Array<{ label: string; value: string }>, metadataString: string) {
  return {
    type: 'modal' as const,
    callback_id: 'approve_custom_dept',
    title: { type: 'plain_text' as const, text: 'Choose Department' },
    submit: { type: 'plain_text' as const, text: 'Approve' },
    private_metadata: metadataString,
    blocks: [
      {
        type: 'section' as const,
        text: {
          type: 'mrkdwn' as const,
          text: `*Approve request:*\n\n*Title:* ${request.ticketData.title}\n*From:* <@${request.requestedBy}>`
        }
      },
      {
        type: 'input' as const,
        block_id: 'dept_block',
        label: { type: 'plain_text' as const, text: 'Assign to department' },
        element: {
          type: 'static_select' as const,
          action_id: 'dept_select',
          placeholder: { type: 'plain_text' as const, text: 'Choose a department' },
          options: departments.map((dept) => ({
            text: { type: 'plain_text' as const, text: dept.label },
            value: dept.value
          }))
        }
      },
      {
        type: 'input' as const,
        block_id: 'comment_block',
        label: { type: 'plain_text' as const, text: 'Comment (optional)' },
        element: {
          type: 'plain_text_input' as const,
          action_id: 'comment_input',
          multiline: true,
          placeholder: { type: 'plain_text' as const, text: 'Ex: Urgent, handle with priority' }
        },
        optional: true
      }
    ]
  };
}

function buildRejectModal(request: ApprovalRequest, metadataString: string) {
  return {
    type: 'modal' as const,
    callback_id: 'reject_with_reason',
    title: { type: 'plain_text' as const, text: 'Reject' },
    submit: { type: 'plain_text' as const, text: 'Confirm' },
    private_metadata: metadataString,
    blocks: [
      {
        type: 'section' as const,
        text: { type: 'mrkdwn' as const, text: `⚠️ *Reject:* ${request.ticketData.title}` }
      },
      {
        type: 'input' as const,
        block_id: 'reason_block',
        label: { type: 'plain_text' as const, text: 'Reason' },
        element: {
          type: 'plain_text_input' as const,
          action_id: 'reason_input',
          multiline: true
        }
      }
    ]
  };
}

function buildApprovedMessageBlocks(deptName: string, deptEmoji: string) {
  return [
    {
      type: 'section' as const,
      text: {
        type: 'mrkdwn' as const,
        text: `✅ *Request approved and assigned to ${deptEmoji} ${deptName}*`
      }
    }
  ];
}

function buildRejectedMessageBlocks(reason: string) {
  return [
    {
      type: 'section' as const,
      text: {
        type: 'mrkdwn' as const,
        text: `❌ *Request rejected*\n*Reason:* ${reason || '_No reason provided_'}`
      }
    }
  ];
}

// ==========================================
// SLACK HANDLERS REGISTRATION
// ==========================================

export function registerApprovalHandlers(app: App) {

  // 1. Quick approval (direct button click)
  app.action<BlockAction<ButtonAction>>('approve_suggested', async ({ ack, body, client }) => {
    await ack();

    try {
      const rawValue: unknown = JSON.parse(body.actions[0].value ?? '{}');
      const { approvalId, dept } = ApprovalPayloadSchema.parse(rawValue);
      const managerId = body.user.id;

      logger.info('Quick approval', { approvalId, dept, managerId });

      await processApproval(approvalId, dept, managerId, '');

      const deptInfo = DEPARTMENTS[dept];
      await client.chat.update({
        channel: body.channel?.id ?? '',
        ts: body.message?.ts ?? '',
        text: '✅ Request approved',
        blocks: buildApprovedMessageBlocks(deptInfo?.name ?? dept, deptInfo?.emoji ?? '')
      });
    } catch (error) {
      logger.error('Error quick approval', { error: error instanceof Error ? error.message : 'Unknown error' });
      await client.chat.postEphemeral({
        channel: body.channel?.id ?? '',
        user: body.user.id,
        text: '❌ Error during approval. Please try again.'
      });
    }
  });

  // 2. Open department selection modal
  app.action<BlockAction<ButtonAction>>('approve_choose_dept', async ({ ack, body, client }) => {
    await ack();

    try {
      const approvalId = body.actions[0].value;

      if (!approvalId) {
        logger.error('Approval ID missing from action');
        return;
      }

      const request = await workflow.getRequest(approvalId);
      if (!request) throw new Error('Request not found');

      const departments = await LazyLoadService.loadDepartments();
      const metadataString = JSON.stringify({
        approvalId,
        channelId: body.channel?.id,
        messageTs: body.message?.ts
      });

      await client.views.open({
        trigger_id: body.trigger_id,
        view: buildCustomDeptModal(request, departments, metadataString)
      });
    } catch (error) {
      logger.error('Error opening modal', { error: error instanceof Error ? error.message : 'Unknown error' });
    }
  });

  // 3. Submit department selection modal
  app.view<ViewSubmitAction>('approve_custom_dept', async ({ ack, body, view, client }) => {
    await ack();

    try {
      const { approvalId, channelId, messageTs } = parseMetadata(view.private_metadata ?? '');

      if (!approvalId) throw new Error('Approval ID missing');

      const dept = view.state.values.dept_block.dept_select.selected_option!.value;
      const comment = view.state.values.comment_block?.comment_input?.value ?? '';
      const managerId = body.user.id;

      await processApproval(approvalId, dept, managerId, comment);

      if (channelId && messageTs) {
        const deptInfo = DEPARTMENTS[dept];
        await client.chat.update({
          channel: channelId,
          ts: messageTs,
          text: '✅ Request approved',
          blocks: buildApprovedMessageBlocks(deptInfo?.name ?? dept, deptInfo?.emoji ?? '')
        });
      }
    } catch (error) {
      logger.error('Error custom approval', { error: error instanceof Error ? error.message : 'Unknown error' });
    }
  });

  // 4. Open rejection modal
  app.action<BlockAction<ButtonAction>>('reject_ticket', async ({ ack, body, client }) => {
    await ack();

    try {
      const approvalId = body.actions[0].value;

      if (!approvalId) {
        logger.error('Approval ID missing from action');
        return;
      }

      const request = await workflow.getRequest(approvalId);
      if (!request) throw new Error('Request not found');

      const metadataString = JSON.stringify({
        approvalId,
        channelId: body.channel?.id,
        messageTs: body.message?.ts
      });

      await client.views.open({
        trigger_id: body.trigger_id,
        view: buildRejectModal(request, metadataString)
      });
    } catch (error) {
      logger.error('Error rejection', { error: error instanceof Error ? error.message : 'Unknown error' });
    }
  });

  // 5. Submit rejection modal
  app.view<ViewSubmitAction>('reject_with_reason', async ({ ack, body, view, client }) => {
    await ack();
    
    try {
      const { approvalId, channelId, messageTs } = parseMetadata(view.private_metadata ?? '');

      if (!approvalId) {
        logger.error('Approval ID missing from view metadata');
        return;
      }

      const reason = view.state.values.reason_block.reason_input?.value ?? '';
      const managerId = body.user.id;

      const request = await workflow.getRequest(approvalId);
      if (!request) throw new Error('Request not found');

      await workflow.reject(approvalId, managerId, reason);

      await notificationManager.notifyApprovalRejection(
        request.requestedBy,
        approvalId,
        request.ticketData.title,
        reason
      );

      if (channelId && messageTs) {
        await client.chat.update({
          channel: channelId,
          ts: messageTs,
          text: '❌ Request rejected',
          blocks: buildRejectedMessageBlocks(reason)
        });
      }
    } catch (error) {
      logger.error('Error final rejection', { error: error instanceof Error ? error.message : 'Unknown error' });
    }
  });
}

// ==========================================
// CENTRAL BUSINESS FUNCTION
// ==========================================

export async function processApproval(
  approvalId: string,
  dept: string,
  managerId: string,
  comment: string,
) {
  const request = await workflow.getRequest(approvalId);
  if (!request) throw new Error('Request not found');

  await workflow.approve(approvalId, managerId, dept, comment);

  // 👈 Added teamId propagation for multi-tenancy support
  const ticket = await ticketService.create({
    ...request.ticketData,
    teamId: request.teamId,
    assignedTo: dept,
    createdBy: request.requestedBy,
    approvedBy: managerId,
    managerComment: comment,
    status: 'open'
  });

  await notificationManager.notifyApprovalSuccess(
    request.requestedBy, 
    approvalId, 
    ticket.id, 
    ticket.title, 
    dept, 
    comment, 
    ticket.status, 
    ticket.priority
  );

  await notificationManager.notifyDepartment(
    dept, 
    ticket.id, 
    ticket.title, 
    ticket.description, 
    ticket.priority, 
    request.requestedBy, 
    managerId
  );

  logger.info('✅ Ticket created and assigned', { ticketId: ticket.id, teamId: request.teamId, dept, approvalId });
}