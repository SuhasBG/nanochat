const API_BASE = '/api';

async function apiFetch(path, options = {}) {
  const token = localStorage.getItem('nanochat_token');
  const headers = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...options.headers,
  };

  const res = await fetch(`${API_BASE}${path}`, { ...options, headers });
  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    throw Object.assign(new Error(data.error || 'Request failed'), { status: res.status, data });
  }
  return data;
}

export const api = {
  // Auth
  register: (body) => apiFetch('/auth/register', { method: 'POST', body: JSON.stringify(body) }),
  login:    (body) => apiFetch('/auth/login',    { method: 'POST', body: JSON.stringify(body) }),
  me:       ()     => apiFetch('/auth/me'),

  // Users
  searchUsers:   (q)    => apiFetch(`/users/search?q=${encodeURIComponent(q)}`),
  getUser:       (id)   => apiFetch(`/users/${id}`),
  updateProfile: (body) => apiFetch('/users/profile', { method: 'PUT', body: JSON.stringify(body) }),

  // Conversations
  getConversations: ()         => apiFetch('/conversations'),
  getDM:            (userId)   => apiFetch('/conversations/dm',    { method: 'POST', body: JSON.stringify({ userId }) }),
  createGroup:      (body)     => apiFetch('/conversations/group', { method: 'POST', body: JSON.stringify(body) }),
  getConversation:  (id)       => apiFetch(`/conversations/${id}`),

  // Messages
  getMessages: (convId, params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return apiFetch(`/messages/${convId}${qs ? '?' + qs : ''}`);
  },
  sendMessage: (convId, content) =>
    apiFetch(`/messages/${convId}`, { method: 'POST', body: JSON.stringify({ content }) }),
};
