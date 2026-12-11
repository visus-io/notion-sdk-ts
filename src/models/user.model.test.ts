import { describe, expect, it } from 'vitest';
import { User } from '.';
import { buildBotUserResponse, buildUserResponse } from '../testUtils/fixtures';

describe('User', () => {
  it('should create a valid person user model', () => {
    const userData = {
      object: 'user' as const,
      id: '123e4567-e89b-12d3-a456-426614174000',
      type: 'person' as const,
      name: 'John Doe',
      avatar_url: 'https://example.com/avatar.png',
      person: {
        email: 'test@test.com',
      },
    };

    const user = new User(userData);
    expect(user.object).toBe('user');
    expect(user.id).toBe('123e4567-e89b-12d3-a456-426614174000');
    expect(user.type).toBe('person');
    expect(user.name).toBe('John Doe');
    expect(user.avatarUrl).toBe('https://example.com/avatar.png');
    expect(user.isPerson()).toBe(true);
    expect(user.isBot()).toBe(false);
    expect(user.getEmail()).toBe('test@test.com');
  });

  it('should identify bot users', () => {
    const botData = {
      object: 'user' as const,
      id: '123e4567-e89b-12d3-a456-426614174000',
      type: 'bot' as const,
      name: 'Bot Assistant',
      avatar_url: null,
      bot: {
        owner: {
          type: 'workspace' as const,
          workspace: true as const,
        },
        workspace_name: 'Test Workspace',
      },
    };

    const bot = new User(botData);
    expect(bot.isBot()).toBe(true);
    expect(bot.isPerson()).toBe(false);
    expect(bot.getBotInfo()?.workspace_name).toBe('Test Workspace');
  });

  it('should handle partial users', () => {
    const partialData = {
      object: 'user' as const,
      id: '123e4567-e89b-12d3-a456-426614174000',
    };

    const user = new User(partialData);
    expect(user.object).toBe('user');
    expect(user.id).toBe('123e4567-e89b-12d3-a456-426614174000');
    expect(user.type).toBeUndefined();
    expect(user.name).toBeUndefined();
    expect(user.avatarUrl).toBeUndefined();
    expect(user.isPerson()).toBe(false);
    expect(user.isBot()).toBe(false);
  });

  it('should serialize to JSON', () => {
    const userData = {
      object: 'user' as const,
      id: '123e4567-e89b-12d3-a456-426614174000',
      type: 'person' as const,
      name: 'Jane Doe',
      person: {
        email: 'test@test.com',
      },
    };

    const user = new User(userData);
    const json = user.toJSON();
    expect(json).toEqual(userData);
  });

  it('should return undefined for getEmail when not a person', () => {
    const botData = {
      object: 'user' as const,
      id: '123e4567-e89b-12d3-a456-426614174000',
      type: 'bot' as const,
      name: 'Bot Assistant',
      avatar_url: null,
      bot: {
        owner: {
          type: 'workspace' as const,
          workspace: true as const,
        },
      },
    };

    const bot = new User(botData);
    expect(bot.getEmail()).toBeUndefined();
  });

  it('should return undefined for getBotInfo when not a bot', () => {
    const userData = {
      object: 'user' as const,
      id: '123e4567-e89b-12d3-a456-426614174000',
      type: 'person' as const,
      name: 'John Doe',
      avatar_url: 'https://example.com/avatar.png',
      person: {
        email: 'test@test.com',
      },
    };

    const user = new User(userData);
    expect(user.getBotInfo()).toBeUndefined();
  });

  it('should report email verification status for a person user', () => {
    const verifiedData = {
      object: 'user' as const,
      id: '123e4567-e89b-12d3-a456-426614174000',
      type: 'person' as const,
      name: 'John Doe',
      person: {
        email: 'test@test.com',
        email_verified: true,
      },
    };

    const user = new User(verifiedData);
    expect(user.getEmailVerified()).toBe(true);
  });

  it('should return undefined for getEmailVerified when not a person', () => {
    const botData = {
      object: 'user' as const,
      id: '123e4567-e89b-12d3-a456-426614174000',
      type: 'bot' as const,
      name: 'Bot Assistant',
      avatar_url: null,
      bot: {
        owner: {
          type: 'workspace' as const,
          workspace: true as const,
        },
      },
    };

    const bot = new User(botData);
    expect(bot.getEmailVerified()).toBeUndefined();
  });

  it('should return undefined for getEmailVerified when email_verified is absent', () => {
    const unverifiedData = {
      object: 'user' as const,
      id: '123e4567-e89b-12d3-a456-426614174000',
      type: 'person' as const,
      name: 'John Doe',
      person: {
        email: 'test@test.com',
      },
    };

    const user = new User(unverifiedData);
    expect(user.getEmailVerified()).toBeUndefined();
  });

  // ---------------------------------------------------------------------------
  // Custom Agents
  // ---------------------------------------------------------------------------

  it('should identify a Custom Agent bot user and return its agent ID', () => {
    const user = new User(buildBotUserResponse({ agent_id: 'agent-123' }));
    expect(user.isBot()).toBe(true);
    expect(user.isCustomAgent()).toBe(true);
    expect(user.agentId).toBe('agent-123');
  });

  it('should not identify a bot user without agent_id as a Custom Agent', () => {
    const user = new User(buildBotUserResponse());
    expect(user.isCustomAgent()).toBe(false);
    expect(user.agentId).toBeUndefined();
  });

  it('should not identify a person user as a Custom Agent', () => {
    const user = new User(buildUserResponse());
    expect(user.isCustomAgent()).toBe(false);
    expect(user.agentId).toBeUndefined();
  });

  it('should return a null name and an email fallback for a person without a name', () => {
    const user = new User({
      object: 'user',
      id: '123e4567-e89b-12d3-a456-426614174000',
      type: 'person',
      name: null,
      person: { email: 'nameless@example.com' },
    });

    expect(user.name).toBeNull();
    expect(user.getEmail()).toBe('nameless@example.com');
  });
});
