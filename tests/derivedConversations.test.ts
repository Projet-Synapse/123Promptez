import { describe, it, expect } from 'vitest';
import { listDerivedConversations, findExistingBranchForChoice } from '@/services/simulationEndingActions';

const msgs = (ids: string[]) => ids.map((id) => ({ id, role: 'assistant', content: id }));

const ended = {
  id: 'ended', title: 'Partie', messages: msgs(['m1', 'm2', 'm3']),
  simulation: { ending: { result: 'won', at: 'x' } }, updatedAt: '2026-12-30T20:10:00Z',
};
const branchOld = {
  id: 'branch-old', title: 'Partie — autre choix', messages: msgs(['m1', 'm2', 'a1', 'a2', 'a3']),
  simulation: { originConversation: { conversationId: 'ended', kind: 'branch', endingResult: 'won' } },
  updatedAt: '2026-12-30T21:59:00Z',
};
const branchNew = {
  id: 'branch-new', title: 'Partie — autre choix', messages: msgs(['m1', 'm2', 'b1']),
  simulation: { originConversation: { conversationId: 'ended', kind: 'branch', endingResult: 'won' } },
  updatedAt: '2026-12-30T22:03:00Z',
};
const other = { id: 'other', title: 'Autre', messages: [], simulation: {} };
const selfLinked = {
  id: 'self', title: 'Self', messages: [],
  simulation: { originConversation: { conversationId: 'self', kind: 'replay' } },
};

const workspaces = () => [
  { id: 'ws', conversations: [ended, branchOld, other, selfLinked] },
  { id: 'ws2', conversations: [branchNew] },
];

describe('listDerivedConversations', () => {
  it('retrouve les branches issues d’une partie, tous workspaces confondus, plus récente d’abord', () => {
    const list = listDerivedConversations(workspaces() as any, 'ended');
    expect(list.map((d) => d.conversation.id)).toEqual(['branch-new', 'branch-old']);
    expect(list[0].workspaceId).toBe('ws2');
  });

  it('ignore une conversation qui se référence elle-même et les ids vides', () => {
    expect(listDerivedConversations(workspaces() as any, 'self')).toEqual([]);
    expect(listDerivedConversations(workspaces() as any, undefined)).toEqual([]);
  });

  it('revenir à la partie terminée (changer de conversation active) ne retire aucune branche', () => {
    const ws = workspaces() as any;
    ws[0].activeConversationId = 'branch-old';
    // Navigation : seul l’id actif change.
    ws[0].activeConversationId = 'ended';
    const ids = ws.flatMap((w: any) => w.conversations.map((c: any) => c.id));
    expect(ids).toContain('branch-old');
    expect(listDerivedConversations(ws, 'ended')).toHaveLength(2);
    expect(branchOld.messages).toHaveLength(5);
  });
});

describe('findExistingBranchForChoice', () => {
  it('retrouve la branche partie du même point (même dernier message conservé)', () => {
    const kept = msgs(['m1', 'm2']);
    const found = findExistingBranchForChoice(workspaces() as any, 'ended', kept, ended.messages);
    expect(found?.conversation.id).toBe('branch-new');
  });

  it('ne confond pas une branche partie d’un autre point', () => {
    const kept = msgs(['m1']);
    expect(findExistingBranchForChoice(workspaces() as any, 'ended', kept, ended.messages)).toBeNull();
  });

  it('retourne null sans message conservé ou sans branche', () => {
    expect(findExistingBranchForChoice(workspaces() as any, 'ended', [], ended.messages)).toBeNull();
    expect(findExistingBranchForChoice(workspaces() as any, 'other', msgs(['m1']), ended.messages)).toBeNull();
  });
});
