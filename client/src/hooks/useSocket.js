import { useEffect, useRef } from 'react';
import { io } from 'socket.io-client';
import { useAuthStore } from '../store/authStore';
import { useChatStore } from '../store/chatStore';

let socketInstance = null;

export function useSocket() {
  const token = useAuthStore((s) => s.token);
  const { addMessage, setTyping, clearTyping, setUserOnline, setUserOffline } = useChatStore();
  const initialized = useRef(false);

  useEffect(() => {
    if (!token) {
      if (socketInstance) { socketInstance.disconnect(); socketInstance = null; }
      return;
    }
    if (initialized.current && socketInstance?.connected) return;

    socketInstance = io('/', {
      auth: { token },
      transports: ['websocket'],
      reconnection: true,
      reconnectionDelay: 1000,
    });

    socketInstance.on('new_message', ({ message }) => addMessage(message));

    socketInstance.on('user_typing', ({ userId, username, conversationId }) =>
      setTyping(conversationId, userId, username)
    );
    socketInstance.on('user_stop_typing', ({ userId, conversationId }) =>
      clearTyping(conversationId, userId)
    );

    socketInstance.on('user_online',  ({ userId }) => setUserOnline(userId));
    socketInstance.on('user_offline', ({ userId }) => setUserOffline(userId));

    initialized.current = true;

    return () => {
      // Keep socket alive across re-renders; only kill on logout (token=null)
    };
  }, [token]);

  return socketInstance;
}

export function getSocket() {
  return socketInstance;
}
