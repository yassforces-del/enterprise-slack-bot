import { App, BlockAction, ViewSubmitAction } from '@slack/bolt';
import logger from '../utils/logger';
import blocksCache from '../utils/LRUcache';

// 1. Interfaces pour typer private_metadata
interface Step1Data {
  name: string;
  email: string;
}

interface Step2Data extends Step1Data {
  role: string;
  experience: number;
}

interface FinalWizardData extends Step2Data {
  comments: string;
}

export function registerWizardHandlers(app: App) {

  app.message('wizard', async ({ message, say }) => {
    const userId = ('user' in message) ? message.user : 'unknown';

    logger.info('Wizard started', { userId });

    await say({
      text: 'Let\'s start a 3-step wizard!',
      blocks: [
        {
          type: 'section',
          text: {
            type: 'mrkdwn',
            text: '*Multi-step Wizard* 🧙‍♂️\n\nClick to start a 3-step process.',
          },
        },
        {
          type: 'actions',
          elements: [
            {
              type: 'button',
              text: {
                type: 'plain_text',
                text: 'Start Wizard',
              },
              action_id: 'start_wizard',
              value: 'start',
            },
          ],
        },
      ],
    });
  });

  app.action<BlockAction>('start_wizard', async ({ ack, body, client }) => {
    await ack();
    console.time('start_wizard');
    const triggerId = body.trigger_id;
    const userId = body.user.id;

    logger.info('Opening Step 1', { userId });

    try {
      await client.views.open({
        trigger_id: triggerId,
        view: {
          type: 'modal',
          callback_id: 'wizard_step1',
          title: {
            type: 'plain_text',
            text: 'Wizard - Step 1/3',
          },
          submit: {
            type: 'plain_text',
            text: 'Next',
          },
          close: {
            type: 'plain_text',
            text: 'Cancel',
          },
          blocks: [
            {
              type: 'section',
              text: {
                type: 'mrkdwn',
                text: '*Step 1: Personal Information*',
              },
            },
            {
              type: 'input',
              block_id: 'name_block',
              label: {
                type: 'plain_text',
                text: 'Your name',
              },
              element: {
                type: 'plain_text_input',
                action_id: 'name_input',
                placeholder: {
                  type: 'plain_text',
                  text: 'e.g. John Doe',
                },
              },
            },
            {
              type: 'input',
              block_id: 'email_block',
              label: {
                type: 'plain_text',
                text: 'Your email',
              },
              element: {
                type: 'plain_text_input',
                action_id: 'email_input',
                placeholder: {
                  type: 'plain_text',
                  text: 'e.g. john@example.com',
                },
              },
            },
          ],
        },
      });

      logger.info('✅ Step 1 opened');
      console.timeEnd('start_wizard');

    } catch (error) {
      logger.error('Error opening Step 1', { error: (error instanceof Error) ? error.message : 'Unknown error', userId });
    }
  });

  app.view<ViewSubmitAction>('wizard_step1', async ({ ack, body, view }) => {
    const name = view.state.values.name_block.name_input.value || '';
    const email = view.state.values.email_block.email_input.value || '';
    const userId = body.user.id;

    const errors: Record<string, string> = {};

    if (!name.trim()) {
      errors.name_block = 'Name is required';
    }

    if (!email.trim() || !email.includes('@')) {
      errors.email_block = 'Invalid email';
    }

    if (Object.keys(errors).length > 0) {
      await ack({ response_action: 'errors', errors });
      logger.warn('Step 1 validation failed', { userId, errors });
      return;
    }

    let roleOptions = blocksCache.get('role_options');
    if (!roleOptions) {
      roleOptions = [
        { text: { type: 'plain_text', text: 'Developer' }, value: 'developer' },
        { text: { type: 'plain_text', text: 'Designer' }, value: 'designer' },
        { text: { type: 'plain_text', text: 'Product Manager' }, value: 'pm' },
        { text: { type: 'plain_text', text: 'Other' }, value: 'other' },
      ];
      blocksCache.set('role_options', roleOptions);
    }

    const payload: Step1Data = { name, email };

    await ack({
      response_action: 'update',
      view: {
        type: 'modal',
        callback_id: 'wizard_step2',
        title: { type: 'plain_text', text: 'Wizard - Step 2/3' },
        submit: { type: 'plain_text', text: 'Next' },
        close: { type: 'plain_text', text: 'Back' },
        private_metadata: JSON.stringify(payload),
        blocks: [
          {
            type: 'section',
            text: { type: 'mrkdwn', text: `*Step 2: Preferences*\n\nHello *${name}*!` },
          },
          {
            type: 'input',
            block_id: 'role_block',
            label: { type: 'plain_text', text: 'Your role' },
            element: {
              type: 'static_select',
              action_id: 'role_input',
              placeholder: { type: 'plain_text', text: 'Choose your role' },
              options: roleOptions,
            },
          },
          {
            type: 'input',
            block_id: 'experience_block',
            label: { type: 'plain_text', text: 'Years of experience' },
            element: {
              type: 'plain_text_input',
              action_id: 'experience_input',
              placeholder: { type: 'plain_text', text: 'e.g. 5' },
            },
          },
        ],
      },
    });

    // 🔒 RGPD Cleaned: On ne logge plus le nom et l'email en clair
    logger.info('✅ Step 2 stacked', { userId });
  });

  app.view<ViewSubmitAction>('wizard_step2', async ({ ack, body, view }) => {
    const role = view.state.values.role_block.role_input.selected_option?.value || '';
    const experience = view.state.values.experience_block.experience_input?.value || '';
    const userId = body.user.id;

    // Typage explicite du JSON.parse pour Step 1
    const step1Data = JSON.parse(view.private_metadata || '{}') as Step1Data;

    const errors: Record<string, string> = {};

    if (!role) {
      errors.role_block = 'Role is required';
    }

    const expNum = parseInt(experience, 10);
    if (isNaN(expNum) || expNum < 0 || expNum > 50) {
      errors.experience_block = 'Must be a number between 0 and 50';
    }

    if (Object.keys(errors).length > 0) {
      await ack({ response_action: 'errors', errors });
      logger.warn('Step 2 validation failed', { userId, errors });
      return;
    }

    const payload: Step2Data = { ...step1Data, role, experience: expNum };

    await ack({
      response_action: 'push',
      view: {
        type: 'modal',
        callback_id: 'wizard_step3',
        title: { type: 'plain_text', text: 'Wizard - Step 3/3' },
        submit: { type: 'plain_text', text: 'Finish' },
        close: { type: 'plain_text', text: 'Back' },
        private_metadata: JSON.stringify(payload),
        blocks: [
          {
            type: 'section',
            text: { type: 'mrkdwn', text: '*Step 3: Confirmation*' },
          },
          {
            type: 'section',
            text: {
              type: 'mrkdwn',
              text: `📋 *Summary:*\n\n*Name:* ${step1Data.name}\n*Email:* ${step1Data.email}\n*Role:* ${role}\n*Experience:* ${expNum} years`,
            },
          },
          {
            type: 'input',
            block_id: 'comments_block',
            label: { type: 'plain_text', text: 'Comments (optional)' },
            element: {
              type: 'plain_text_input',
              action_id: 'comments_input',
              multiline: true,
              placeholder: { type: 'plain_text', text: 'Any remarks?' },
            },
            optional: true,
          },
        ],
      },
    });

    logger.info('✅ Step 3 stacked', { userId, role, experience: expNum });
  });

  app.view<ViewSubmitAction>('wizard_step3', async ({ ack, body, view, client }) => {
    const comments = view.state.values.comments_block.comments_input.value || '';
    const userId = body.user.id;

    // Typage explicite du JSON.parse pour Step 2
    const allData = JSON.parse(view.private_metadata || '{}') as Step2Data;

    await ack({ response_action: 'clear' });

    const finalData: FinalWizardData = { ...allData, comments };

    // 🔒 RGPD Cleaned: On ne logge plus l'objet contenant toutes les PII
    logger.info('✅ Wizard completed', { userId, role: finalData.role });

    await client.chat.postMessage({
      channel: userId,
      text: 'Wizard completed!',
      blocks: [
        {
          type: 'section',
          text: {
            type: 'mrkdwn',
            text: `*🎉 Wizard completed successfully!*\n\n*Your info:*\n• Name: ${finalData.name}\n• Email: ${finalData.email}\n• Role: ${finalData.role}\n• Experience: ${finalData.experience} years\n• Comments: ${finalData.comments || 'None'}`,
          },
        },
      ],
    });
  });

  /* istanbul ignore next */
  app.message('update-demo', async ({ say }) => {
    await say({
      text: 'Demo views.update',
      blocks: [
        {
          type: 'section',
          text: { type: 'mrkdwn', text: '*Demo views.update()*\n\nThis modal will transform!' },
        },
        {
          type: 'actions',
          elements: [
            {
              type: 'button',
              text: { type: 'plain_text', text: 'Open Modal' },
              action_id: 'open_update_demo',
            },
          ],
        },
      ],
    });
  });

  /* istanbul ignore next */
  app.action<BlockAction>('open_update_demo', async ({ ack, body, client }) => {
    await ack();
    await client.views.open({
      trigger_id: body.trigger_id,
      view: {
        type: 'modal',
        callback_id: 'update_demo_step1',
        title: { type: 'plain_text', text: 'Step 1' },
        submit: { type: 'plain_text', text: 'Transform' },
        blocks: [
          {
            type: 'section',
            text: { type: 'mrkdwn', text: '🔵 This is step 1\n\nClick "Transform" to see the magic!' },
          },
        ],
      },
    });
  });

  /* istanbul ignore next */
  app.view<ViewSubmitAction>('update_demo_step1', async ({ ack }) => {
    await ack({
      response_action: 'update',
      view: {
        type: 'modal',
        callback_id: 'update_demo_step2',
        title: { type: 'plain_text', text: 'Step 2' },
        submit: { type: 'plain_text', text: 'Again!' },
        blocks: [
          {
            type: 'section',
            text: { type: 'mrkdwn', text: '🟢 Modal updated! (update)\n\nSame modal, just modified.' },
          },
        ],
      },
    });
    logger.info('✅ Modal updated (update)');
  });

  /* istanbul ignore next */
  app.view<ViewSubmitAction>('update_demo_step2', async ({ ack }) => {
    await ack({
      response_action: 'update',
      view: {
        type: 'modal',
        callback_id: 'update_demo_final',
        title: { type: 'plain_text', text: 'Step 2' },
        close: { type: 'plain_text', text: 'Close' },
        blocks: [
          {
            type: 'section',
            text: {
              type: 'mrkdwn',
              text: '🟡 Transformed again!\n\n*Difference push vs update:*\n`push`: stacks a new modal\n`update`: transforms the current modal',
            },
          },
        ],
      },
    });
  });
}