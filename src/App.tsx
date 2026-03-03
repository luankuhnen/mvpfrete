import { Routes, Route, Navigate } from 'react-router-dom'
import { useAuth } from './contexts/AuthContext'
import Navbar from './components/Navbar'
import FeedPage from './pages/FeedPage'
import AuthPage from './pages/AuthPage'
import CreatePostPage from './pages/CreatePostPage'
import PostDetailPage from './pages/PostDetailPage'
import MyOffersPage from './pages/MyOffersPage'
import ShipmentDetailPage from './pages/ShipmentDetailPage'
import ProfilePage from './pages/ProfilePage'
import AdminPage from './pages/AdminPage'
import MyShipmentsPage from './pages/MyShipmentsPage'

function RequireAuth({ children }: { children: React.ReactNode }) {
    const { user, loading } = useAuth()
    if (loading) return <div className="loading-center"><div className="spinner" /></div>
    if (!user) return <Navigate to="/auth" replace />
    return <>{children}</>
}

function RequireAdmin({ children }: { children: React.ReactNode }) {
    const { profile, loading } = useAuth()
    if (loading) return <div className="loading-center"><div className="spinner" /></div>
    if (profile?.role !== 'admin') return <Navigate to="/" replace />
    return <>{children}</>
}

export default function App() {
    return (
        <>
            <Navbar />
            <Routes>
                <Route path="/" element={<FeedPage />} />
                <Route path="/auth" element={<AuthPage />} />
                <Route path="/posts/:id" element={<PostDetailPage />} />

                <Route path="/posts/new" element={
                    <RequireAuth><CreatePostPage /></RequireAuth>
                } />
                <Route path="/offers" element={
                    <RequireAuth><MyOffersPage /></RequireAuth>
                } />
                <Route path="/shipments" element={
                    <RequireAuth><MyShipmentsPage /></RequireAuth>
                } />
                <Route path="/shipments/:id" element={
                    <RequireAuth><ShipmentDetailPage /></RequireAuth>
                } />
                <Route path="/profile" element={
                    <RequireAuth><ProfilePage /></RequireAuth>
                } />
                <Route path="/admin" element={
                    <RequireAuth><RequireAdmin><AdminPage /></RequireAdmin></RequireAuth>
                } />

                <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
        </>
    )
}
