// @ts-check
import { WebClient } from '@slack/web-api';
import { TicketRepository } from '../infrastructure/prisma/ticketRepository';
import { ApprovalRepository } from '../infrastructure/prisma/approvalRepository';
import { WorkspaceRepository } from '../infrastructure/prisma/WorkspaceRepository';

import { TicketService } from '../domain/services/ticketService';
import { ApprovalWorkflow } from '../domain/services/approval-workflow';
import { WorkspaceService } from '../domain/services/WorkspaceService';

import { NotificationManager } from '../domain/services/notificationManager';
import { DashboardService } from '../domain/services/dashboardService'; 

import logger from '../utils/logger';

// Repositories
const ticketRepo = new TicketRepository();
const approvalRepo = new ApprovalRepository();
const workspaceRepository = new WorkspaceRepository();

// Services & Domain
export const ticketService = new TicketService(ticketRepo);
export const approvalWorkflow = new ApprovalWorkflow(approvalRepo);
export const dashboardService = new DashboardService(ticketRepo);
export const workspaceService = new WorkspaceService(workspaceRepository);

// --- Slack Client Conditional Initialization ---
const slackToken = process.env.SLACK_BOT_TOKEN;

if (!slackToken && process.env.NODE_ENV === 'production') {
  logger.error('❌ FATAL: SLACK_BOT_TOKEN is required in production');
  throw new Error('Missing SLACK_BOT_TOKEN environment variable');
}

const slackClient = new WebClient(slackToken || 'xoxb-dummy-token-for-tests');
export const notificationManager = new NotificationManager(slackClient);