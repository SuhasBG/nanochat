import { create } from 'zustand';
import { api } from '../api/client';

export const useChatStore = create((set, get) => ({
  conversations: [],
  activeConversationId: null,
  messages: {},       // { [convId]: Message[] }
  typingUsers: {},    // { [convId]: { [userId]: username } }
  onlineUsers: new Set(),

  // ── Conversations ──────────────────────────────────────────────────────────

  loadConversations: async () => {
    const { conversations } = await api.getConversations();
    set({ conversations });
  },

  setActiveConversation: (id) => set({ activeConversationId: id }),

  upsertConversation: (conv) => {
    set((s) => {
      const idx = s.conversations.findIndex((c) => c.id === conv.id);
      if (idx >= 0) {
        const updated = [...s.conversations];
        updated[idx] = { ...updated[idx], ...conv };
        return { conversations: updated };
      }
      return { conversations: [conv, ...s.conversations] };
    });
  },

  // ── Messages ───────────────────────────────────────────────────────────────

  loadMessages: async (convId) => {
    const { messages } = await api.getMessages(convId, { limit: 50 });
    set((s) => ({ messages: { ...s.messages, [convId]: messages } }));
  },

  addMessage: (message) => {
    const convId = message.conversation_id;
    set((s) => {
      const existing = s.messages[convId] || [];
      const alreadyExists = existing.some((m) => m.id === message.id);
      if (alreadyExists) return {};
      return { messages: { ...s.messages, [convId]: [...existing, message] } };
    });
    // Update last_message in conversation list
    set((s) => ({
      conversations: s.conversations.map((c) =>
        c.id === convId
          ? { ...c, last_message: message.content, last_message_at: message.created_at, last_message_sender: message.sender_username }
          : c
      ),
    }));
  },

  // ── Typing ─────────────────────────────────────────────────────────────────

  setTyping: (convId, userId, username) => {
    set((s) => ({
      typingUsers: {
        ...s.typingUsers,
        [convId]: { ...(s.typingUsers[convId] || {}), [userId]: username },
      },
    }));
  },

  clearTyping: (convId, userId) => {
    set((s) => {
      const convTyping = { ...(s.typingUsers[convId] || {}) };
      delete convTyping[userId];
      return { typingUsers: { ...s.typingUsers, [convId]: convTyping } };
    });
  },

  // ── Presence ───────────────────────────────────────────────────────────────

  setUserOnline: (userId) => {
    set((s) => {
      const next = new Set(s.onlineUsers);
      next.add(userId);
      return { onlineUsers: next };
    });
  },

  setUserOffline: (userId) => {
    set((s) => {
      const next = new Set(s.onlineUsers);
      next.delete(userId);
      return { onlineUsers: next };
    });
  },
}));
