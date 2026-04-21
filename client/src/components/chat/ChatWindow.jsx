import { useEffect, useRef } from 'react';
import { useChatStore } from '../../store/chatStore';
import { useAuthStore } from '../../store/authStore';
import Avatar from '../ui/Avatar';
import MessageBubble from './MessageBubble';
import MessageInput from './MessageInput';

export default function ChatWindow({ conversation }) {
  const me = useAuthStore((s) => s.user);
  const { messages, loadMessages, typingUsers, onlineUsers } = useChatStore();
  const bottomRef = useRef(null);
  const convId = conversation.id;
  const convMessages = messages[convId] || [];
  const typing = typingUsers[convId] || {};

  const isGroup = conversation.is_group === 1;
  const otherUser = conversation.other_user;
  const name = isGroup ? conversation.name : (otherUser?.username || 'Unknown');
  const color = isGroup ? conversation.avatar_color : (otherUser?.avatar_color || '#5b8dee');
  const isOnline = !isGroup && otherUser && onlineUsers.has(otherUser.id);

  useEffect(() => {
    loadMessages(convId);
  }, [convId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [convMessages.length]);

  const typingNames = Object.values(typing).filter(Boolean);
  const typingText = typingNames.length === 0
    ? null
    : typingNames.length === 1
    ? `${typingNames[0]} is typing`
    : `${typingNames.slice(0, -1).join(', ')} and ${typingNames.at(-1)} are typing`;

  return (
    <>
      {/* Header */}
      <div className="chat-header">
        <Avatar name={name} color={color} online={isOnline} />
        <div className="chat-header-info">
          <div className="chat-header-name">{name}</div>
          <div className={`chat-header-status ${isOnline ? '' : 'offline'}`}>
            {isGroup
              ? `${conversation.members?.length || 0} members`
              : isOnline
              ? 'Online'
              : 'Last seen recently'}
          </div>
        </div>
      </div>

      {/* Messages */}
      <div className="messages-area" id="messages-area" role="log" aria-live="polite">
        {convMessages.length === 0 && (
          <div className="empty-list" style={{ margin: 'auto' }}>
            No messages yet — say hello! 👋
          </div>
        )}
        {convMessages.map((msg, i) => (
          <MessageBubble
            key={msg.id}
            message={msg}
            prevMessage={convMessages[i - 1]}
            showSender={isGroup}
          />
        ))}
        <div ref={bottomRef} />
      </div>

      {/* Typing indicator */}
      <div className="typing-indicator">
        {typingText && (
          <>
            <div className="typing-dots">
              <span /><span /><span />
            </div>
            <span>{typingText}…</span>
          </>
        )}
      </div>

      {/* Input */}
      <MessageInput conversationId={convId} />
    </>
  );
}
