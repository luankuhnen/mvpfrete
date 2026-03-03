import { Link, NavLink, useNavigate } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import toast from 'react-hot-toast'

export default function Navbar() {
    const { user, profile, signOut } = useAuth()
    const navigate = useNavigate()

    const handleSignOut = async () => {
        await signOut()
        toast.success('Até logo!')
        navigate('/')
    }

    const initials = profile?.full_name
        ? profile.full_name.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase()
        : user?.email?.[0]?.toUpperCase() ?? '?'

    return (
        <nav className="navbar">
            <div className="navbar-inner">
                <Link to="/" className="navbar-brand">
                    🚚 Frete<span>Seguro</span>
                </Link>
                <div className="navbar-links">
                    <NavLink to="/" className={({ isActive }) => `navbar-link ${isActive ? 'active' : ''}`} end>
                        Feed
                    </NavLink>
                    {user && (
                        <>
                            <NavLink to="/posts/new" className={({ isActive }) => `navbar-link ${isActive ? 'active' : ''}`}>
                                + Publicar
                            </NavLink>
                            <NavLink to="/offers" className={({ isActive }) => `navbar-link ${isActive ? 'active' : ''}`}>
                                Propostas
                            </NavLink>
                            <NavLink to="/shipments" className={({ isActive }) => `navbar-link ${isActive ? 'active' : ''}`}>
                                Meus Fretes
                            </NavLink>
                            {profile?.role === 'admin' && (
                                <NavLink to="/admin" className={({ isActive }) => `navbar-link ${isActive ? 'active' : ''}`}>
                                    Admin
                                </NavLink>
                            )}
                            <NavLink to="/profile" className={({ isActive }) => `navbar-link ${isActive ? 'active' : ''}`}>
                                <div className="avatar avatar-sm">{initials}</div>
                            </NavLink>
                            <button className="btn btn-ghost btn-sm" onClick={handleSignOut}>Sair</button>
                        </>
                    )}
                    {!user && (
                        <Link to="/auth" className="btn btn-primary btn-sm">Entrar</Link>
                    )}
                </div>
            </div>
        </nav>
    )
}
