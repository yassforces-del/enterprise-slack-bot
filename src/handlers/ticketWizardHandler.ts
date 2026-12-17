import { App, BlockAction, SlackViewAction, ViewResponseAction } from '@slack/bolt';
import { WebClient } from '@slack/web-api';
import { ModalView } from '@slack/types';
import { ZodError } from 'zod';
import logger from '../utils/logger';
import { LazyLoadService } from '../domain/services/lazyLoadService';
import { TicketWizardData, TicketDataSchema, Step1Schema, Step2Schema } from '../domain/types/ticket';
import { notificationManager } from '../config/container';
import { getCategoryLabel, getPriorityEmoji } from '../config/categories';
import { approvalWorkflow as workflow } from '../config/container';
import { CircuitBreaker } from '../utils/circuitBreaker';

export const pendingOpenRequests = new Set<string>();
export const pendingSubmissions = new Set<string>();
const ticketCircuitBreaker = new CircuitBreaker();

/**
 * Custom type: ModalView with the state property sent by Slack to the handler
 * Why? ModalView from @slack/types is for sending, not for receiving
 * 
 * Here we precisely type the structure of state.values with input types
 */
type ModalViewWithState = ModalView & {
  state: {
    values: {
      [blockId: string]: {
        [actionId: string]:
          | { type: 'plain_text_input'; value: string }
          | { type: 'static_select'; selected_option: { value: string; text: { type: string; text: string } } | null }
          | Record<string, unknown>;
      };
    };
  };
};

const getStaticSelectValue = (
  element: { type?: string; selected_option?: { value?: string } | null } | undefined
): string => {
  if (!element || typeof element !== 'object') {
    return '';
  }

  const selectedOption = 'selected_option' in element ? element.selected_option : null;

  if (selectedOption && typeof selectedOption === 'object' && 'value' in selectedOption) {
    return typeof selectedOption.value === 'string' ? selectedOption.value : '';
  }

  return '';
};

/**
 * REFACTORING 1️⃣: Create a reusable type for ack functions
 */
type ViewAckFn = (response?: ViewResponseAction) => Promise<void>;

/**
 * REFACTORING 2️⃣: Extract utilities into reusable functions
 * Why? Single Responsibility Principle
 */
const zodErrorsToSlackErrors = (error: ZodError): Record<string, string> => {
  try {
    const errors: Record<string, string> = {};
    error.issues.forEach(issue => {
      const field = issue.path.join('_');
      if (field) {
        const blockKey = `${field}_block`;
        if (!errors[blockKey]) {
          errors[blockKey] = issue.message;
        }
      }
    });
    return errors;
  } catch (err) {
    logger.error('Error processing ZodError', {
      error: err instanceof Error ? err.message : 'Unknown error',
      originalError: error,
    });
    return {};
  }
};

/**
 * REFACTORING 3️⃣: Extract JSON parsing logic
 * Why? DRY (Don't Repeat Yourself)
 */
const parsePrivateMetadata = (
  metadata: string,
  context?: string
): Record<string, unknown> => {
  try {
    return JSON.parse(metadata || '{}') as Record<string, unknown>;
  } catch (error) {
    const message = context
      ? `Failed to parse private_metadata ${context}`
      : 'Failed to parse private_metadata';
    
    logger.warn(message, {
      error: error instanceof Error ? error.message : 'Unknown error',
      originalError: error,
    });
    return {};
  }
};

/**
 * REFACTORING 4️⃣: Extract Step 1 modal opening logic
 */
const openTicketModal = async (
  triggerId: string,
  userId: string,
  client: WebClient,
  channelId?: string,
  messageTs?: string
): Promise<void> => {
  if (pendingOpenRequests.has(userId)) {
    logger.warn('User already has a pending open request', { userId });
    await client.chat.postEphemeral({
      channel: channelId ?? userId,
      user: userId,
      text: '⚠️ You already have a pending request. Please complete it before starting a new one.',
    });
    return;
  }
  
  pendingOpenRequests.add(userId);

  try {
    await client.views.open({
      trigger_id: triggerId,
      view: {
        type: 'modal',
        callback_id: 'ticket_wizard_step1',
        private_metadata: JSON.stringify({ channelId, messageTs }),
        title: { type: 'plain_text', text: 'Request - Step 1/3' },
        submit: { type: 'plain_text', text: 'Next' },
        blocks: [
          {
            type: 'section',
            text: { type: 'mrkdwn', text: '*Step 1 : General Information*' },
          },
          {
            type: 'input',
            block_id: 'title_block',
            label: { type: 'plain_text', text: 'Request title' },
            element: {
              type: 'plain_text_input',
              action_id: 'title_input',
              placeholder: { type: 'plain_text', text: 'Ex: Leave from Feb 15 to 22' },
            },
          },
          {
            type: 'input',
            block_id: 'description_block',
            label: { type: 'plain_text', text: 'Detailed description' },
            element: {
              type: 'plain_text_input',
              action_id: 'description_input',
              multiline: true,
              placeholder: { type: 'plain_text', text: 'Describe your request in detail...' },
            },
          },
        ],
      },
    });
    logger.info('✅ Step 1 opened', { userId });
  } catch (error) {
    logger.error('Error opening step 1', {
      error: error instanceof Error ? error.message : 'Unknown error',
      userId,
    });
  } finally {
    pendingOpenRequests.delete(userId);
  }
};

/**
 * REFACTORING 5️⃣: Extract Step 1 processing logic
 */
const processStep1 = async (
  ack: ViewAckFn,
  body: { user: { id: string } },
  view: ModalViewWithState
): Promise<void> => {
  const metadata = parsePrivateMetadata(view.private_metadata || '{}', 'in step 1');
  const titleElement = view.state.values.title_block?.title_input;
  const title = titleElement && 'value' in titleElement ? titleElement.value : '';
  const descriptionElement = view.state.values.description_block?.description_input;
  const description = descriptionElement && 'value' in descriptionElement ? descriptionElement.value : '';
  const userId = body.user.id;

  const result = Step1Schema.safeParse({ title, description });

  if (!result.success) {
    const errors = zodErrorsToSlackErrors(result.error);
    await ack({ response_action: 'errors', errors });
    logger.warn('Step 1 validation failed', { userId, errors: result.error.issues });
    return;
  }

  logger.info('Step 1 validated', { userId, title: result.data.title });

  const categories = await LazyLoadService.loadCategories();

  await ack({
    response_action: 'update',
    view: {
      type: 'modal',
      callback_id: 'ticket_wizard_step2',
      title: { type: 'plain_text', text: 'Request - Step 2/3' },
      submit: { type: 'plain_text', text: 'Next' },
      private_metadata: JSON.stringify({ ...metadata, ...result.data }),
      blocks: [
        {
          type: 'section',
          text: { type: 'mrkdwn', text: '*Step 2 : Category & Priority*' },
        },
        {
          type: 'input',
          block_id: 'category_block',
          label: { type: 'plain_text', text: 'Request type' },
          element: {
            type: 'static_select',
            action_id: 'category_input',
            placeholder: { type: 'plain_text', text: 'Choose a category' },
            options: categories.map((cat: { label: string; value: string }) => ({
              text: { type: 'plain_text' as const, text: cat.label },
              value: String(cat.value),
            })),
          },
        },
        {
          type: 'input',
          block_id: 'priority_block',
          label: { type: 'plain_text', text: 'Priority level' },
          element: {
            type: 'static_select',
            action_id: 'priority_input',
            placeholder: { type: 'plain_text', text: 'Choose priority' },
            options: [
              { text: { type: 'plain_text', text: '🟢 Low' }, value: 'low' },
              { text: { type: 'plain_text', text: '🟡 Medium' }, value: 'medium' },
              { text: { type: 'plain_text', text: '🔴 High' }, value: 'high' },
            ],
          },
        },
      ],
    },
  });
  logger.info('✅ Step 2 displayed', { userId });
};

/**
 * REFACTORING 6️⃣: Extract Step 2 processing logic
 */
const processStep2 = async (
  ack: ViewAckFn,
  body: { user: { id: string } },
  view: ModalViewWithState
): Promise<void> => {
  const step1Data = parsePrivateMetadata(view.private_metadata || '{}', 'in step 2');
  const category = getStaticSelectValue(view.state.values.category_block?.category_input);
  const priority = getStaticSelectValue(view.state.values.priority_block?.priority_input);
  const userId = body.user.id;

  const result = Step2Schema.safeParse({ category, priority });

  if (!result.success) {
    const errors = zodErrorsToSlackErrors(result.error);  
    await ack({ response_action: 'errors', errors });
    logger.warn('Step 2 validation failed', { userId, errors: result.error.issues });
    return;
  }

  logger.info('Step 2 validated', { userId, category: result.data.category, priority: result.data.priority });

  await ack({
    response_action: 'push',
    view: {
      type: 'modal',
      callback_id: 'ticket_wizard_step3_final',
      title: { type: 'plain_text', text: 'Request - Step 3/3' },
      submit: { type: 'plain_text', text: 'Send request' },
      private_metadata: JSON.stringify({ ...step1Data, ...result.data }),
      blocks: [
        {
          type: 'section',
          text: {
            type: 'mrkdwn',
            text: '*Step 3 : Final Confirmation*\n\n📋 *Verify your request:*',
          },
        },
        {
          type: 'section',
          fields: [
            { type: 'mrkdwn', text: `*Title:*\n${String(step1Data.title)}` },
            { type: 'mrkdwn', text: `*Category:*\n${getCategoryLabel(String(result.data.category))}` },
          ],
        },
        {
          type: 'section',
          text: {
            type: 'mrkdwn',
            text: `*Priority:*\n${getPriorityEmoji(result.data.priority)} ${String(result.data.priority).toUpperCase()}`,
          },
        },
        {
          type: 'section',
          text: {
            type: 'mrkdwn',
            text: `*Description:*\n\`\`\`\n${String(step1Data.description)}\n\`\`\``,
          },
        },
        {
          type: 'context',
          elements: [
            {
              type: 'mrkdwn',
              text: '💡 Your request will be sent to the manager for approval. The department will be assigned automatically.',
            },
          ],
        },
      ],
    },
  });
  logger.info('✅ Step 3 (final) displayed', { userId });
};

/**
 * REFACTORING 7️⃣: Extract Step 3 processing logic
 */
const processStep3 = async (
  ack: ViewAckFn,
  body: { user: { id: string }; team?: { id: string } | null; team_id?: string },
  view: ModalViewWithState,
  client: WebClient
): Promise<void> => {
  const startTime = Date.now();
  const userId = body.user.id;
  const teamId = body.team?.id ?? body.team_id ?? '';

  if (pendingSubmissions.has(userId)) {
    await ack({ response_action: 'clear' });
    return;
  }
  pendingSubmissions.add(userId);

  const allData = parsePrivateMetadata(view.private_metadata || '{}', 'in step 3');
  const channelId = allData.channelId as string | undefined;
  const messageTs = allData.messageTs as string | undefined;

  await ack({ response_action: 'clear' });

  try {
    logger.info('Validating and sending approval request...', { userId, teamId });

    const result = TicketDataSchema.safeParse(allData);

    if (!result.success) {
      const errors = result.error.issues
        .map(issue => `• ${issue.path.join('.')} : ${issue.message}`)
        .join('\n');

      logger.warn('Final validation failed', { userId, errors: result.error.issues });

      await client.chat.postMessage({
        channel: userId,
        text: `❌ *Validation failed*\n\n${errors}\n\n💡 Try again with the \`ticket\` command`,
      });
      return;
    }

    const ticketData: TicketWizardData = result.data;
    const MANAGER_ID = process.env.SLACK_MANAGER_ID;

    if (!MANAGER_ID) {
      throw new Error('SLACK_MANAGER_ID missing from .env');
    }

    const { approvalId, request } = await ticketCircuitBreaker.execute(async () => {
      const id = await workflow.requestApproval(ticketData, userId, MANAGER_ID, teamId);
      const req = await workflow.getRequest(id);
      return { approvalId: id, request: req };
    });

    if (!request || !approvalId) {
      throw new Error('Internal error: approval request not found after creation');
    }

    await notificationManager.notifyApprovalRequest(request);

    // Mettre à jour le message d'origine dans le canal sans réafficher le bouton "New Request"
    if (channelId && messageTs) {
      await client.chat.update({
        channel: channelId,
        ts: messageTs,
        text: 'Request submitted ✅',
        blocks: [
          {
            type: 'section',
            text: {
              type: 'mrkdwn',
              text: `*Create a Request* 🎫\n\n> ✅ Request submitted successfully by <@${userId}> (ID: \`${approvalId}\`)`,
            },
          },
        ],
      });
    }

    await client.chat.postMessage({
      channel: userId,
      text: `✅ Request sent successfully (ID ${approvalId})`,
      blocks: [
        {
          type: 'section',
          text: {
            type: 'mrkdwn',
            text: '✅ *Request sent successfully!*',
          },
        },
        {
          type: 'section',
          fields: [
            { type: 'mrkdwn', text: `*ID:*\n\`${approvalId}\`` },
            { type: 'mrkdwn', text: `*Title:*\n${ticketData.title}` },
            { type: 'mrkdwn', text: `*Status:*\n⏳ Pending approval` },
          ],
        },
        {
          type: 'context',
          elements: [
            {
              type: 'mrkdwn',
              text: 'You will be notified as soon as the manager makes a decision.',
            },
          ],
        },
      ],
    });

    const duration = Date.now() - startTime;
    logger.info('✅ Approval request sent', { approvalId, userId, teamId, duration });
  } catch (error) {
    logger.error('Error sending approval request', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
      userId,
      teamId,
    });
    await client.chat.postMessage({
      channel: userId,
      text: '❌ An error occurred while sending. Please try again.',
    });
  } finally {
    const timer = setTimeout(() => {
      pendingSubmissions.delete(userId);
    }, 2000);
    timer.unref();
  }
};

/**
 * REFACTORING 8️⃣: Handlers become concise and readable
 */
export function registerTicketWizardHandlers(app: App) {
  /**
   * Trigger message → open wizard
   */
/**
   * Trigger message → open wizard (Se déclenche uniquement si le message est STRICTEMENT "ticket")
   */
  app.message(/^ticket$/i, async ({ message, say }) => {
    // 🛡️ Ignorer les messages des bots
    if ('bot_id' in message || message.subtype as string === 'bot_message') {
      return;
    }

    if (!('user' in message)) return;
    const userId: string = message.user ?? 'unknown';

    logger.info('Ticket wizard requested', { userId });

    await say({
      text: 'Create a new request',
      blocks: [
        {
          type: 'section',
          text: {
            type: 'mrkdwn',
            text: '*Create a Request* 🎫\n\nStart the process in 3 simple steps.',
          },
        },
        {
          type: 'actions',
          elements: [
            {
              type: 'button',
              text: { type: 'plain_text', text: 'New Request' },
              action_id: 'open_ticket_wizard',
              style: 'primary',
              value: 'ticket',
            },
          ],
        },
      ],
    });
  });
  /**
   * Step 1 → Open Modal
   */
  app.action<BlockAction>('open_ticket_wizard', async ({ ack, body, client }) => {
    await ack();

    await openTicketModal(
      body.trigger_id,
      body.user.id,
      client,
      body.channel?.id,
      body.message?.ts
    );
  });

  /**
   * Step 1 → Step 2
   */
  app.view<SlackViewAction>('ticket_wizard_step1', async ({ ack, body, view }) => {
    const typedAck = ack as ViewAckFn;
    await processStep1(typedAck, body, view as ModalViewWithState);
  });

  /**
   * Step 2 → Step 3
   */
  app.view<SlackViewAction>('ticket_wizard_step2', async ({ ack, body, view }) => {
    const typedAck = ack as ViewAckFn;
    await processStep2(typedAck, body, view as ModalViewWithState);
  });

  /**
   * Step 3 → Final
   */
  app.view<SlackViewAction>('ticket_wizard_step3_final', async ({ ack, body, view, client }) => {
    const typedAck = ack as ViewAckFn;
    await processStep3(typedAck, body, view as ModalViewWithState, client);
  });
}