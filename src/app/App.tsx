import { BrowserRouter, Link, Route, Routes } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { AuthProvider } from '../features/auth/AuthContext';
import AppLayout from '../layouts/AppLayout';
import { RequireAdminArea, RequireAuth, RequireProtected } from './guards';
import Home from '../pages/Home';
import Login from '../pages/Login';
import Register from '../pages/Register';
import { ForgotPassword, ResetPassword } from '../pages/Recovery';
import Dashboard from '../pages/Dashboard';
import { GuildDirectory, GuildPage } from '../pages/Guilds';
import Members from '../pages/Members';
import ProfilePage from '../pages/Profile';
import Ranks from '../pages/Ranks';
import News from '../pages/News';
import Wallet from '../pages/Wallet';
import Support from '../pages/Support';
import Programmers from '../pages/Programmers';
import HelpCenter from '../pages/HelpCenter';
import Notifications from '../pages/Notifications';
import Settings from '../pages/Settings';
import Admin from '../pages/Admin';
import Control from '../pages/Control';
import Reports from '../pages/Reports';
import Leadership from '../pages/Leadership';
import Rules from '../pages/Rules';
import Games from '../pages/Games';
import Assistant from '../pages/Assistant';
import Rewards from '../pages/Rewards';
import Shop from '../pages/Shop';
import Bank from '../pages/Bank';

function NotFound() {
  const { t } = useTranslation();
  return (
    <div className="space-y-3">
      <p className="muted">{t('common.notFound')}</p>
      <Link to="/" className="btn btn-gold">
        {t('nav.home')}
      </Link>
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter basename={import.meta.env.BASE_URL}>
      <AuthProvider>
        <Routes>
          <Route element={<AppLayout />}>
            <Route index element={<Home />} />
            <Route path="login" element={<Login />} />
            <Route path="register" element={<Register />} />
            <Route path="forgot-password" element={<ForgotPassword />} />
            <Route path="reset-password" element={<ResetPassword />} />
            <Route path="guilds" element={<GuildDirectory />} />
            <Route path="ranks" element={<Ranks />} />
            <Route path="games" element={<Games />} />
            <Route path="rewards" element={<Rewards />} />
            <Route path="shop" element={<Shop />} />
            <Route path="bank" element={<Bank />} />
            <Route path="assistant" element={<Assistant />} />
            <Route path="help" element={<HelpCenter />} />
            <Route path="support" element={<Support />} />
            <Route path="programmers" element={<Programmers />} />
            <Route
              path="dashboard"
              element={
                <RequireAuth>
                  <Dashboard />
                </RequireAuth>
              }
            />
            <Route path="guilds/:slug" element={<GuildPage />} />
            <Route path="members" element={<Members />} />
            <Route
              path="members/:username"
              element={
                <RequireAuth>
                  <ProfilePage />
                </RequireAuth>
              }
            />
            <Route path="news" element={<News />} />
            <Route
              path="wallet"
              element={
                <RequireAuth>
                  <Wallet />
                </RequireAuth>
              }
            />
            <Route
              path="notifications"
              element={
                <RequireAuth>
                  <Notifications />
                </RequireAuth>
              }
            />
            <Route
              path="settings"
              element={
                <RequireAuth>
                  <Settings />
                </RequireAuth>
              }
            />
            <Route
              path="reports"
              element={
                <RequireAuth>
                  <Reports />
                </RequireAuth>
              }
            />
            <Route path="leadership" element={<Leadership />} />
            <Route path="rules" element={<Rules />} />
            <Route
              path="admin"
              element={
                <RequireAuth>
                  <RequireAdminArea>
                    <Admin />
                  </RequireAdminArea>
                </RequireAuth>
              }
            />
            <Route
              path="control"
              element={
                <RequireAuth>
                  <RequireProtected>
                    <Control />
                  </RequireProtected>
                </RequireAuth>
              }
            />
            <Route path="*" element={<NotFound />} />
          </Route>
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}
