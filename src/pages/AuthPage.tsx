import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import toast from 'react-hot-toast'

export default function AuthPage() {
    const { signIn, signUp, user } = useAuth()
    const navigate = useNavigate()
    const [params] = useSearchParams()
    const [tab, setTab] = useState<'login' | 'signup'>(params.get('tab') === 'signup' ? 'signup' : 'login')
    const [loading, setLoading] = useState(false)
    const [emailConfirmPending, setEmailConfirmPending] = useState(false)

    // Login state
    const [loginEmail, setLoginEmail] = useState('')
    const [loginPass, setLoginPass] = useState('')

    // Signup state
    const [signupEmail, setSignupEmail] = useState('')
    const [signupPass, setSignupPass] = useState('')
    const [signupName, setSignupName] = useState('')
    const [signupRole, setSignupRole] = useState<'shipper' | 'carrier'>('shipper')

    if (user) { navigate('/'); return null }

    const handleLogin = async (e: React.FormEvent) => {
        e.preventDefault()
        setLoading(true)
        try {
            await signIn(loginEmail, loginPass)
            toast.success('Bem-vindo de volta!')
            navigate('/')
        } catch (err: any) {
            const msg = err.message ?? 'Erro ao entrar'
            toast.error(msg, { duration: 6000 })
        } finally { setLoading(false) }
    }

    const handleSignup = async (e: React.FormEvent) => {
        e.preventDefault()
        if (!signupName.trim()) { toast.error('Informe seu nome completo'); return }
        if (signupPass.length < 6) { toast.error('Senha deve ter no mínimo 6 caracteres'); return }
        setLoading(true)
        try {
            const { needsEmailConfirmation } = await signUp(signupEmail, signupPass, signupName, signupRole)
            if (needsEmailConfirmation) {
                setEmailConfirmPending(true)
            } else {
                toast.success('Conta criada e login realizado!')
                navigate('/')
            }
        } catch (err: any) {
            toast.error(err.message ?? 'Erro ao criar conta', { duration: 6000 })
        } finally { setLoading(false) }
    }

    // Email confirmation pending screen
    if (emailConfirmPending) {
        return (
            <div className="page-narrow" style={{ paddingTop: '4rem' }}>
                <div className="card" style={{ textAlign: 'center', padding: '3rem 2rem' }}>
                    <div style={{ fontSize: '3rem', marginBottom: '1rem' }}>📧</div>
                    <h2 style={{ fontSize: '1.4rem', fontWeight: 800, marginBottom: '0.75rem' }}>Confirme seu email</h2>
                    <p className="text-secondary" style={{ marginBottom: '1.5rem' }}>
                        Enviamos um link de confirmação para <strong>{signupEmail}</strong>.
                        <br />Clique no link e depois volte aqui para fazer login.
                    </p>
                    <div className="alert alert-info" style={{ textAlign: 'left', marginBottom: '1.5rem' }}>
                        💡 <strong>Dica:</strong> Verifique também a pasta de Spam/Lixo eletrônico.
                    </div>
                    <div className="divider" />
                    <p className="text-muted text-sm mb-2">Já confirmou? Faça login abaixo:</p>
                    <button className="btn btn-primary btn-block" onClick={() => { setEmailConfirmPending(false); setTab('login'); setLoginEmail(signupEmail) }}>
                        Ir para login
                    </button>
                </div>
            </div>
        )
    }

    return (
        <div className="page-narrow" style={{ paddingTop: '4rem' }}>
            <div style={{ textAlign: 'center', marginBottom: '2rem' }}>
                <div style={{ fontSize: '2.5rem', marginBottom: '0.5rem' }}>🚚</div>
                <h1 style={{ fontSize: '1.75rem', fontWeight: 800 }}>FreteSeguro</h1>
                <p className="text-secondary">Fretes com segurança e ordem</p>
            </div>

            <div className="card">
                <div className="tabs">
                    <button className={`tab-btn ${tab === 'login' ? 'active' : ''}`} onClick={() => setTab('login')}>Entrar</button>
                    <button className={`tab-btn ${tab === 'signup' ? 'active' : ''}`} onClick={() => setTab('signup')}>Criar conta</button>
                </div>

                {tab === 'login' && (
                    <form onSubmit={handleLogin} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                        <div className="form-group">
                            <label className="form-label">E-mail</label>
                            <input type="email" className="form-input" placeholder="seu@email.com" required autoComplete="email"
                                value={loginEmail} onChange={e => setLoginEmail(e.target.value)} />
                        </div>
                        <div className="form-group">
                            <label className="form-label">Senha</label>
                            <input type="password" className="form-input" placeholder="••••••••" required autoComplete="current-password"
                                value={loginPass} onChange={e => setLoginPass(e.target.value)} />
                        </div>

                        <button type="submit" className="btn btn-primary btn-block" disabled={loading}>
                            {loading ? <span className="spinner spinner-sm" /> : 'Entrar'}
                        </button>

                        <p className="text-center text-sm text-muted" style={{ textAlign: 'center' }}>
                            Não tem conta?{' '}
                            <button type="button" className="btn btn-ghost btn-sm" style={{ padding: '0', textDecoration: 'underline', color: 'var(--text-link)' }} onClick={() => setTab('signup')}>
                                Criar agora
                            </button>
                        </p>
                    </form>
                )}

                {tab === 'signup' && (
                    <form onSubmit={handleSignup} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                        <div className="form-group">
                            <label className="form-label">Nome completo</label>
                            <input type="text" className="form-input" placeholder="João Silva" required autoComplete="name"
                                value={signupName} onChange={e => setSignupName(e.target.value)} />
                        </div>
                        <div className="form-group">
                            <label className="form-label">E-mail</label>
                            <input type="email" className="form-input" placeholder="seu@email.com" required autoComplete="email"
                                value={signupEmail} onChange={e => setSignupEmail(e.target.value)} />
                        </div>
                        <div className="form-group">
                            <label className="form-label">Senha</label>
                            <input type="password" className="form-input" placeholder="Mínimo 6 caracteres" required autoComplete="new-password"
                                value={signupPass} onChange={e => setSignupPass(e.target.value)} />
                        </div>
                        <div className="form-group">
                            <label className="form-label">Tipo de conta</label>
                            <div className="toggle-group">
                                <button type="button" className={`toggle-btn ${signupRole === 'shipper' ? 'active' : ''}`} onClick={() => setSignupRole('shipper')}>
                                    📦 Embarcador
                                </button>
                                <button type="button" className={`toggle-btn ${signupRole === 'carrier' ? 'active' : ''}`} onClick={() => setSignupRole('carrier')}>
                                    🚚 Transportador
                                </button>
                            </div>
                            <p className="form-help">
                                {signupRole === 'carrier'
                                    ? 'Transportadores precisam ser verificados antes de aceitar fretes'
                                    : 'Embarcadores podem publicar cargas e contratar transportadores'}
                            </p>
                        </div>

                        <button type="submit" className="btn btn-primary btn-block" disabled={loading}>
                            {loading ? <span className="spinner spinner-sm" /> : 'Criar conta'}
                        </button>

                        <p className="text-sm text-muted" style={{ textAlign: 'center' }}>
                            Já tem conta?{' '}
                            <button type="button" className="btn btn-ghost btn-sm" style={{ padding: '0', textDecoration: 'underline', color: 'var(--text-link)' }} onClick={() => setTab('login')}>
                                Entrar
                            </button>
                        </p>
                    </form>
                )}
            </div>
        </div>
    )
}
