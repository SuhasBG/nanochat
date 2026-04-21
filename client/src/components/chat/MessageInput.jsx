import { useState, useRef, useCallback } from 'react';
import { getSocket } from '../../hooks/useSocket';

const TYPING_THROTTLE = 2000;

export default function MessageInput({ conversationId }) {
  const [text, setText] = useState('');
  const typingRef = useRef(null);
  const isTypingRef = useRef(false);
  const textareaRef = useRef(null);

  const stopTyping = useCallback(() => {
    if (isTypingRef.current) {
      isTypingRef.current = false;
      getSocket()?.emit('typing_stop', { conversationId });
    }
  }, [conversationId]);

  const handleInput = (e) => {
    const val = e.target.value;
    setText(val);

    // Auto-resize
    const ta = textareaRef.current;
    if (ta) { ta.style.height = 'auto'; ta.style.height = Math.min(ta.scrollHeight, 120) + 'px'; }

    // Typing events
    if (val.trim()) {
      if (!isTypingRef.current) {
        isTypingRef.current = true;
        getSocket()?.emit('typing_start', { conversationId });
      }
      clearTimeout(typingRef.current);
      typingRef.current = setTimeout(stopTyping, TYPING_THROTTLE);
    } else {
      stopTyping();
    }
  };

  const handleSend = () => {
    const content = text.trim();
    if (!content) return;
    stopTyping();
    clearTimeout(typingRef.current);
    getSocket()?.emit('send_message', { conversationId, content });
    setText('');
    if (textareaRef.current) { textareaRef.current.style.height = 'auto'; }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <div className="message-input-area">
      <div className="message-input-wrapper">
        <textarea
          ref={textareaRef}
          id="message-input"
          className="message-textarea"
          placeholder="Write a message…"
          value={text}
          onChange={handleInput}
          onKeyDown={handleKeyDown}
          rows={1}
          aria-label="Message input"
        />
        <button
          id="send-btn"
          className="send-btn"
          onClick={handleSend}
          disabled={!text.trim()}
          aria-label="Send message"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
            <line x1="22" y1="2" x2="11" y2="13" />
            <polygon points="22 2 15 22 11 13 2 9 22 2" />
          </svg>
        </button>
      </div>
    </div>
  );
}
