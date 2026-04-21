import { useState, useEffect } from 'react';
import { useAuthStore } from './store/authStore';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import ChatPage from './pages/ChatPage';

export default function App() {
  const { user, token, loading, init } = useAuthStore();
  const [view, setView] = useState('login'); // 'login' | 'register'

  useEffect(() => {
    init();
  }, []);

  if (loading) {
    return (
      <div className="loading-screen">
        <div className="spinner" style={{ width: 36, height: 36, borderWidth: 3 }} />
      </div>
    );
  }

  if (user && token) {
    return <ChatPage />;
  }

  return view === 'login'
    ? <LoginPage    onSwitchToRegister={() => setView('register')} />
    : <RegisterPage onSwitchToLogin={() => setView('login')} />;
}
