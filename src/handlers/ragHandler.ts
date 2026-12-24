import { App } from '@slack/bolt';
import { ragService } from '../config/container';
import logger from '../utils/logger';

export function registerRagHandlers(app: App): void {
  // /learn Title | Document content
  app.command('/learn', async ({ command, ack, respond }) => {
    await ack();

    const teamId = command.team_id;
    const rawText = command.text.trim();

    if (!rawText.includes('|')) {
      await respond('❌ Expected format: `/learn Document Title | Content to memorize`');
      return;
    }

    const [titlePart, ...contentParts] = rawText.split('|');
    const title = titlePart.trim();
    const content = contentParts.join('|').trim();

    if (!title || !content) {
      await respond('❌ Title and content cannot be empty.');
      return;
    }

    try {
      const chunksCount = await ragService.ingestDocument({ teamId, title, content });
      await respond(`✅ Document *"${title}"* memorized (${chunksCount} chunk(s)) for your team!`);
    } catch (error) {
      logger.error('Failed to ingest RAG document', {
        teamId,
        error: error instanceof Error ? error.message : String(error),
      });
      await respond('❌ Failed to save the document to the knowledge base.');
    }
  });

  // /ask Your question
  app.command('/ask', async ({ command, ack, respond }) => {
    await ack();

    const teamId = command.team_id;
    const question = command.text.trim();

    if (!question) {
      await respond('❌ Please provide a question after the command: `/ask What is our leave policy?`');
      return;
    }

    try {
      await respond('🔎 *Searching your team’s knowledge base...*');
      const answer = await ragService.askQuestion(teamId, question);
      await respond(`🤖 *Answer:*\n${answer}`);
    } catch (error) {
      logger.error('Failed to answer RAG question', {
        teamId,
        error: error instanceof Error ? error.message : String(error),
      });
      await respond('❌ Unable to generate an answer at this time.');
    }
  });
}
