import Avatar from '../ui/Avatar';
import { useChatStore } from '../../store/chatStore';
import { useAuthStore } from '../../store/authStore';

function formatTime(dateStr) {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  const now = new Date();
  const isToday = d.toDateString() === now.toDateString();
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const isYesterday = d.toDateString() === yesterday.toDateString();

  if (isToday) return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  if (isYesterday) return 'Yesterday';
  return d.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

export default function ConversationItem({ conv, active, onClick }) {
  const onlineUsers = useChatStore((s) => s.onlineUsers);
  const me = useAuthStore((s) => s.user);

  const isGroup = conv.is_group === 1;
  const name = isGroup ? conv.name : (conv.other_user?.username || 'Unknown');
  const color = isGroup ? conv.avatar_color : (conv.other_user?.avatar_color || '#5b8dee');
  const isOnline = !isGroup && conv.other_user && onlineUsers.has(conv.other_user.id);

  const preview = conv.last_message
    ? (conv.last_message_sender === me?.username ? `You: ${conv.last_message}` : conv.last_message)
    : 'No messages yet';

  return (
    <div
      className={`conv-item ${active ? 'active' : ''}`}
      onClick={onClick}
      id={`conv-item-${conv.id}`}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => e.key === 'Enter' && onClick()}
    >
      <Avatar name={name} color={color} online={isOnline} />
      <div className="conv-item-info">
        <div className="conv-item-top">
          <span className="conv-item-name">
            {isGroup && <span className="group-icon" style={{ marginRight: 4 }}>👥</span>}
            {name}
          </span>
          <span className="conv-item-time">{formatTime(conv.last_message_at || conv.created_at)}</span>
        </div>
        <div className="conv-item-preview">
          <span className="conv-item-preview-text">{preview}</span>
          {conv.unread_count > 0 && (
            <span className="unread-badge">{conv.unread_count > 99 ? '99+' : conv.unread_count}</span>
          )}
        </div>
      </div>
    </div>
  );
}
