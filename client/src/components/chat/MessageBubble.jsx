import Avatar from '../ui/Avatar';
import { useAuthStore } from '../../store/authStore';

function formatTime(dateStr) {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function formatDateLabel(dateStr) {
  const d = new Date(dateStr);
  const now = new Date();
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (d.toDateString() === now.toDateString()) return 'Today';
  if (d.toDateString() === yesterday.toDateString()) return 'Yesterday';
  return d.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' });
}

export default function MessageBubble({ message, prevMessage, showSender = false }) {
  const me = useAuthStore((s) => s.user);
  const isOwn = message.sender_id === me?.id;

  // Show date divider when date changes
  const showDateDivider =
    !prevMessage ||
    new Date(message.created_at).toDateString() !== new Date(prevMessage.created_at).toDateString();

  return (
    <>
      {showDateDivider && (
        <div className="message-date-divider">{formatDateLabel(message.created_at)}</div>
      )}
      <div className={`message-group ${isOwn ? 'own' : ''}`}>
        {!isOwn && (
          <Avatar
            name={message.sender_username}
            color={message.sender_avatar_color || '#5b8dee'}
            size="sm"
          />
        )}
        <div className="message-bubble-wrapper">
          {showSender && !isOwn && (
            <span className="message-sender-name">{message.sender_username}</span>
          )}
          <div className={`message-bubble ${isOwn ? 'own' : 'incoming'}`}>
            {message.content}
          </div>
          <div className="message-meta">
            <span className="message-time">{formatTime(message.created_at)}</span>
            {isOwn && <span className="message-ticks">✓✓</span>}
          </div>
        </div>
      </div>
    </>
  );
}
