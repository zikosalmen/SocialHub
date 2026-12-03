import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import Layout from './components/Layout';
import LoginPage from './pages/LoginPage';
import DashboardPage from './pages/DashboardPage';
import CataloguePage from './pages/CataloguePage';
import InboxPage from './pages/InboxPage';
import CommentsPage from './pages/CommentsPage';
import AutoPostsPage from './pages/AutoPostsPage';
import ContentPage from './pages/ContentPage';
import ProfilePage from './pages/ProfilePage';
import ApiKeysPage from './pages/ApiKeysPage';

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/" element={<Layout />}>
              <Route index element={<Navigate to="/dashboard" replace />} />
              <Route path="dashboard" element={<DashboardPage />} />
              <Route path="keys" element={<ApiKeysPage />} />
              <Route path="catalogue" element={<CataloguePage />} />
              <Route path="inbox" element={<InboxPage />} />
              <Route path="comments" element={<CommentsPage />} />
              <Route path="autoposts" element={<AutoPostsPage />} />
              <Route path="content" element={<ContentPage />} />
              <Route path="pages" element={<Navigate to="/keys" replace />} />
              <Route path="profile" element={<ProfilePage />} />
            </Route>
            <Route path="*" element={<Navigate to="/dashboard" replace />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </ThemeProvider>
  );
}
