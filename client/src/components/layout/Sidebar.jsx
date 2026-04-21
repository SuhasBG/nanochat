import { useState } from 'react';
import ConversationItem from '../conversation/ConversationItem';
import Modal from '../ui/Modal';
import Avatar from '../ui/Avatar';
import { useChatStore } from '../../store/chatStore';
import { useAuthStore } from '../../store/authStore';
import { api } from '../../api/client';

export default function Sidebar() {
  const me = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const { conversations, activeConversationId, setActiveConversation, upsertConversation, loadConversations } = useChatStore();

  const [search, setSearch] = useState('');
  const [showNewDM, setShowNewDM] = useState(false);
  const [showNewGroup, setShowNewGroup] = useState(false);
  const [showProfile, setShowProfile] = useState(false);

  const filtered = search.trim()
    ? conversations.filter((c) => {
        const name = c.is_group ? c.name : c.other_user?.username;
        return name?.toLowerCase().includes(search.toLowerCase());
      })
    : conversations;

  const handleSelectConv = (conv) => {
    setActiveConversation(conv.id);
  };

  return (
    <aside className="sidebar">
      {/* Header */}
      <div className="sidebar-header">
        <span className="logo">⚡ NanoChat</span>
        <div style={{ marginLeft: 'auto', display: 'flex', gap: 6 }}>
          <button
            id="btn-new-dm"
            className="btn btn-ghost"
            style={{ padding: '6px 10px', fontSize: 18 }}
            onClick={() => setShowNewDM(true)}
            title="New Direct Message"
            aria-label="New Direct Message"
          >✉️</button>
          <button
            id="btn-new-group"
            className="btn btn-ghost"
            style={{ padding: '6px 10px', fontSize: 18 }}
            onClick={() => setShowNewGroup(true)}
            title="New Group"
            aria-label="New Group Chat"
          >👥</button>
        </div>
      </div>

      {/* Search */}
      <div className="sidebar-search">
        <input
          id="conv-search"
          className="search-input"
          placeholder="Search conversations…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          aria-label="Search conversations"
        />
      </div>

      {/* Conversation list */}
      <div className="sidebar-conversations">
        {filtered.length === 0 && (
          <div className="empty-list">
            {search ? 'No conversations found' : 'No chats yet — start one!'}
          </div>
        )}
        {filtered.map((conv) => (
          <ConversationItem
            key={conv.id}
            conv={conv}
            active={conv.id === activeConversationId}
            onClick={() => handleSelectConv(conv)}
          />
        ))}
      </div>

      {/* Profile footer */}
      <div
        className="profile-header"
        onClick={() => setShowProfile(true)}
        role="button"
        tabIndex={0}
        aria-label="Your profile"
      >
        <Avatar name={me?.username} color={me?.avatar_color} online />
        <div>
          <div className="profile-name">{me?.username}</div>
          <div className="profile-status">● Online</div>
        </div>
        <div style={{ marginLeft: 'auto' }}>
          <button
            id="btn-logout"
            className="btn btn-ghost"
            style={{ padding: '4px 10px', fontSize: 12 }}
            onClick={(e) => { e.stopPropagation(); logout(); }}
            aria-label="Logout"
          >Logout</button>
        </div>
      </div>

      {/* Modals */}
      {showNewDM    && <NewDMModal    onClose={() => setShowNewDM(false)}    onDone={(c) => { upsertConversation(c); setActiveConversation(c.id); loadConversations(); }} />}
      {showNewGroup && <NewGroupModal onClose={() => setShowNewGroup(false)} onDone={(c) => { upsertConversation(c); setActiveConversation(c.id); loadConversations(); }} />}
      {showProfile  && <ProfileModal  onClose={() => setShowProfile(false)} />}
    </aside>
  );
}

// ── New DM Modal ──────────────────────────────────────────────────────────────

function NewDMModal({ onClose, onDone }) {
  const [q, setQ] = useState('');
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);

  const handleSearch = async (val) => {
    setQ(val);
    if (!val.trim()) { setResults([]); return; }
    setLoading(true);
    try {
      const { users } = await api.searchUsers(val);
      setResults(users);
    } finally { setLoading(false); }
  };

  const handleSelect = async (user) => {
    const { conversation } = await api.getDM(user.id);
    onDone(conversation);
    onClose();
  };

  return (
    <Modal title="New Message" onClose={onClose}>
      <div className="form-group">
        <label className="form-label">Search by username</label>
        <input
          id="dm-search-input"
          className="form-input"
          placeholder="Type a username…"
          value={q}
          onChange={(e) => handleSearch(e.target.value)}
          autoFocus
        />
      </div>
      {loading && <div className="text-muted" style={{ textAlign: 'center', padding: 12 }}>Searching…</div>}
      {results.length > 0 && (
        <div className="search-results-dropdown">
          {results.map((u) => (
            <div key={u.id} className="user-search-result" onClick={() => handleSelect(u)} id={`user-result-${u.id}`}>
              <Avatar name={u.username} color={u.avatar_color} size="sm" />
              <div>
                <div className="user-search-result-name">{u.username}</div>
                <div className="user-search-result-email">{u.email}</div>
              </div>
            </div>
          ))}
        </div>
      )}
    </Modal>
  );
}

// ── New Group Modal ───────────────────────────────────────────────────────────

function NewGroupModal({ onClose, onDone }) {
  const [name, setName] = useState('');
  const [q, setQ] = useState('');
  const [results, setResults] = useState([]);
  const [selected, setSelected] = useState([]);
  const [loading, setLoading] = useState(false);
  const [creating, setCreating] = useState(false);

  const handleSearch = async (val) => {
    setQ(val);
    if (!val.trim()) { setResults([]); return; }
    const { users } = await api.searchUsers(val);
    setResults(users.filter((u) => !selected.find((s) => s.id === u.id)));
  };

  const addMember = (u) => {
    setSelected((p) => [...p, u]);
    setResults([]);
    setQ('');
  };

  const removeMember = (id) => setSelected((p) => p.filter((u) => u.id !== id));

  const handleCreate = async () => {
    if (!name.trim() || selected.length === 0) return;
    setCreating(true);
    try {
      const { conversation } = await api.createGroup({ name, memberIds: selected.map((u) => u.id) });
      onDone(conversation);
      onClose();
    } finally { setCreating(false); }
  };

  return (
    <Modal title="New Group Chat" onClose={onClose}>
      <div className="form-group">
        <label className="form-label">Group Name</label>
        <input
          id="group-name-input"
          className="form-input"
          placeholder="e.g. Dev Team"
          value={name}
          onChange={(e) => setName(e.target.value)}
          autoFocus
        />
      </div>

      <div className="form-group">
        <label className="form-label">Add Members</label>
        <input
          id="group-member-search"
          className="form-input"
          placeholder="Search username…"
          value={q}
          onChange={(e) => handleSearch(e.target.value)}
        />
      </div>

      {results.length > 0 && (
        <div className="search-results-dropdown" style={{ marginBottom: 12 }}>
          {results.map((u) => (
            <div key={u.id} className="user-search-result" onClick={() => addMember(u)}>
              <Avatar name={u.username} color={u.avatar_color} size="sm" />
              <span className="user-search-result-name">{u.username}</span>
            </div>
          ))}
        </div>
      )}

      {selected.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 16 }}>
          {selected.map((u) => (
            <span key={u.id} style={{ display: 'flex', alignItems: 'center', gap: 4, background: 'var(--bg-elevated)', borderRadius: 'var(--radius-full)', padding: '3px 10px 3px 6px', fontSize: 13 }}>
              <Avatar name={u.username} color={u.avatar_color} size="sm" />
              {u.username}
              <button onClick={() => removeMember(u.id)} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', fontSize: 14, marginLeft: 2 }}>✕</button>
            </span>
          ))}
        </div>
      )}

      <button
        id="btn-create-group"
        className="btn btn-primary btn-full"
        onClick={handleCreate}
        disabled={!name.trim() || selected.length === 0 || creating}
      >
        {creating ? <span className="spinner" /> : `Create Group (${selected.length + 1} members)`}
      </button>
    </Modal>
  );
}

// ── Profile Modal ─────────────────────────────────────────────────────────────

function ProfileModal({ onClose }) {
  const me = useAuthStore((s) => s.user);
  const updateUser = useAuthStore((s) => s.updateUser);
  const [bio, setBio] = useState(me?.bio || '');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  const handleSave = async () => {
    setSaving(true);
    try {
      const { user } = await api.updateProfile({ bio, avatar_color: me.avatar_color });
      updateUser(user);
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } finally { setSaving(false); }
  };

  return (
    <Modal title="Your Profile" onClose={onClose}>
      <div style={{ textAlign: 'center', marginBottom: 20 }}>
        <Avatar name={me?.username} color={me?.avatar_color} size="lg" />
        <div style={{ marginTop: 10, fontWeight: 600, fontSize: 16 }}>{me?.username}</div>
        <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>{me?.email}</div>
      </div>
      <div className="form-group">
        <label className="form-label">Bio</label>
        <textarea
          id="bio-input"
          className="form-input"
          style={{ resize: 'vertical', minHeight: 80 }}
          placeholder="Tell people about yourself…"
          value={bio}
          onChange={(e) => setBio(e.target.value)}
        />
      </div>
      <button
        id="btn-save-profile"
        className="btn btn-primary btn-full"
        onClick={handleSave}
        disabled={saving}
      >
        {saved ? '✓ Saved!' : saving ? <span className="spinner" /> : 'Save Profile'}
      </button>
    </Modal>
  );
}
