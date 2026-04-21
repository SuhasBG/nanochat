import { create } from 'zustand';
import { api } from '../api/client';

export const useAuthStore = create((set, get) => ({
  user: null,
  token: localStorage.getItem('nanochat_token') || null,
  loading: true,
  error: null,

  init: async () => {
    const token = localStorage.getItem('nanochat_token');
    if (!token) { set({ loading: false }); return; }
    try {
      const { user } = await api.me();
      set({ user, token, loading: false });
    } catch {
      localStorage.removeItem('nanochat_token');
      set({ user: null, token: null, loading: false });
    }
  },

  login: async (email, password) => {
    set({ error: null });
    const { user, token } = await api.login({ email, password });
    localStorage.setItem('nanochat_token', token);
    set({ user, token });
  },

  register: async (username, email, password) => {
    set({ error: null });
    const { user, token } = await api.register({ username, email, password });
    localStorage.setItem('nanochat_token', token);
    set({ user, token });
  },

  logout: () => {
    localStorage.removeItem('nanochat_token');
    set({ user: null, token: null });
  },

  updateUser: (user) => set({ user }),
}));
