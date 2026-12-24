import { App } from '@slack/bolt';
import { registerRagHandlers } from '../src/handlers/ragHandler';
import { ragService } from '../src/config/container';

jest.mock('../src/config/container', () => ({
  ragService: {
    ingestDocument: jest.fn(),
    askQuestion: jest.fn(),
  },
}));

describe('ragHandler', () => {
  type CommandHandler = (payload: {
    command: { team_id: string; text: string };
    ack: () => unknown;
    respond: (message: string) => unknown;
  }) => Promise<void>;

  let commands: Record<string, CommandHandler>;
  let mockApp: App;


  beforeEach(() => {
    jest.clearAllMocks();
    commands = {};
    mockApp = {
      command: jest.fn((cmd: string, handler: CommandHandler) => {
        commands[cmd] = handler;
      }),
    } as unknown as App;

    registerRagHandlers(mockApp);
  });

  describe('/learn command', () => {
    it('should reject input missing the pipe separator', async () => {
      const ack = jest.fn();
      const respond = jest.fn();

      await commands['/learn']({
        command: { team_id: 'T1', text: 'Invalid format without pipe' },
        ack,
        respond,
      });

      expect(ack).toHaveBeenCalled();
      expect(respond).toHaveBeenCalledWith(expect.stringContaining('Expected format'));
    });

    it('should reject empty title or empty content', async () => {
      const ack = jest.fn();
      const respond = jest.fn();

      await commands['/learn']({
        command: { team_id: 'T1', text: 'Title only |   ' },
        ack,
        respond,
      });

      expect(respond).toHaveBeenCalledWith(expect.stringContaining('cannot be empty'));
    });

    it('should ingest document and respond with chunk count on success', async () => {
      (ragService.ingestDocument as jest.Mock).mockResolvedValue(2);
      const ack = jest.fn();
      const respond = jest.fn();

      await commands['/learn']({
        command: { team_id: 'T1', text: 'HR Guide | Rule 1 | Rule 2' },
        ack,
        respond,
      });

      expect(ragService.ingestDocument).toHaveBeenCalledWith({
        teamId: 'T1',
        title: 'HR Guide',
        content: 'Rule 1 | Rule 2',
      });
      expect(respond).toHaveBeenCalledWith(expect.stringContaining('memorized (2 chunk(s))'));
    });

    it('should handle errors gracefully when ingestion fails', async () => {
      (ragService.ingestDocument as jest.Mock).mockRejectedValue(new Error('DB error'));
      const ack = jest.fn();
      const respond = jest.fn();

      await commands['/learn']({
        command: { team_id: 'T1', text: 'HR Guide | Some text' },
        ack,
        respond,
      });

      expect(respond).toHaveBeenCalledWith(expect.stringContaining('Failed to save'));
    });
  });

  describe('/ask command', () => {
    it('should prompt user when question is empty', async () => {
      const ack = jest.fn();
      const respond = jest.fn();

      await commands['/ask']({
        command: { team_id: 'T1', text: '   ' },
        ack,
        respond,
      });

      expect(ack).toHaveBeenCalled();
      expect(respond).toHaveBeenCalledWith(expect.stringContaining('Please provide a question'));
    });

    it('should search knowledge base and respond with generated answer', async () => {
      (ragService.askQuestion as jest.Mock).mockResolvedValue('3 days remote.');
      const ack = jest.fn();
      const respond = jest.fn();

      await commands['/ask']({
        command: { team_id: 'T1', text: 'Remote days?' },
        ack,
        respond,
      });

      expect(ragService.askQuestion).toHaveBeenCalledWith('T1', 'Remote days?');
      expect(respond).toHaveBeenNthCalledWith(1, expect.stringContaining('Searching'));
      expect(respond).toHaveBeenNthCalledWith(2, expect.stringContaining('3 days remote.'));
    });

    it('should handle errors gracefully when askQuestion fails', async () => {
      (ragService.askQuestion as jest.Mock).mockRejectedValue(new Error('AI timeout'));
      const ack = jest.fn();
      const respond = jest.fn();

      await commands['/ask']({
        command: { team_id: 'T1', text: 'Remote days?' },
        ack,
        respond,
      });

      expect(respond).toHaveBeenLastCalledWith(expect.stringContaining('Unable to generate'));
    });
  });
});
