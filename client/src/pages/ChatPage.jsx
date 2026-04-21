import { useEffect } from 'react';
import Sidebar from '../components/layout/Sidebar';
import ChatWindow from '../components/chat/ChatWindow';
import { useChatStore } from '../store/chatStore';
import { useSocket } from '../hooks/useSocket';

export default function ChatPage() {
  const { conversations, activeConversationId, loadConversations } = useChatStore();
  useSocket(); // initialise global socket connection

  useEffect(() => {
    loadConversations();
  }, []);

  const activeConversation = conversations.find((c) => c.id === activeConversationId);

  return (
    <div className="app-layout">
      <Sidebar />
      <main className="chat-main" role="main">
        {activeConversation ? (
          <ChatWindow conversation={activeConversation} />
        ) : (
          <div className="chat-empty">
            <div className="chat-empty-icon">💬</div>
            <h2>Welcome to NanoChat</h2>
            <p>Select a conversation or start a new one</p>
          </div>
        )}
      </main>
    </div>
  );
}
