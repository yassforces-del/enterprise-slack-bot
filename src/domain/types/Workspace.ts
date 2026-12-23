// src/domain/types/workspace.ts

export interface Workspace {
  teamId: string;
  teamName?: string | null;
  botToken: string;
  installedAt: Date;
  updatedAt: Date;
}

export const testLintError: any = "interdit";
