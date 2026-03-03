import { useState, useEffect } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../contexts/AuthContext'
import type { Post } from '../types/database'
import { formatDate, formatCurrency, statusBadgeClass, statusLabel } from '../lib/utils'

const CITIES = ['São Paulo', 'Rio de Janeiro', 'Curitiba', 'Belo Horizonte', 'Porto Alegre', 'Salvador', 'Fortaleza', 'Manaus', 'Recife', 'Goiânia']

export default function FeedPage() {
    const { user } = useAuth()
    const navigate = useNavigate()
    const [posts, setPosts] = useState<Post[]>([])
    const [loading, setLoading] = useState(true)
    const [filters, setFilters] = useState({ origin: '', destination: '', type: '', dateFrom: '', dateTo: '' })

    useEffect(() => { fetchPosts() }, [filters])

    const fetchPosts = async () => {
        setLoading(true)
        let query = supabase
            .from('posts')
            .select('*, author:profiles(id, full_name, avatar_url)')
            .eq('status', 'open')
            .order('departure_date', { ascending: true })

        if (filters.origin) query = query.ilike('origin_city', `%${filters.origin}%`)
        if (filters.destination) query = query.ilike('destination_city', `%${filters.destination}%`)
        if (filters.type) query = query.eq('type', filters.type)
        if (filters.dateFrom) query = query.gte('departure_date', filters.dateFrom)
        if (filters.dateTo) query = query.lte('departure_date', filters.dateTo)

        const { data } = await query.limit(50)
        setPosts(data ?? [])
        setLoading(false)
    }

    const clearFilters = () => setFilters({ origin: '', destination: '', type: '', dateFrom: '', dateTo: '' })
    const hasFilters = Object.values(filters).some(Boolean)

    return (
        <div>
            {/* Hero */}
            {!user && (
                <div className="hero">
                    <div className="feature-chips">
                        <span className="feature-chip">🔒 Escrow seguro</span>
                        <span className="feature-chip">✅ Transportadores verificados</span>
                        <span className="feature-chip">📸 Prova de entrega com OTP</span>
                        <span className="feature-chip">⭐ Reputação verificada</span>
                    </div>
                    <h1>Fretes com<br />segurança e ordem</h1>
                    <p>A plataforma que organiza grupos de frete: rotas, cargas, pagamento em escrow e entrega verificada.</p>
                    <div className="hero-actions">
                        <Link to="/auth" className="btn btn-primary btn-lg">Começar agora →</Link>
                        <a href="#feed" className="btn btn-secondary btn-lg">Ver posts</a>
                    </div>
                </div>
            )}

            <div className="page-wide" id="feed">
                {/* Filters */}
                <div className="filters-bar">
                    <div className="filters-grid">
                        <div className="form-group">
                            <label className="form-label">Origem</label>
                            <input
                                className="form-input" placeholder="Cidade de origem..."
                                value={filters.origin}
                                onChange={e => setFilters(f => ({ ...f, origin: e.target.value }))}
                                list="cities-list"
                            />
                        </div>
                        <div className="form-group">
                            <label className="form-label">Destino</label>
                            <input
                                className="form-input" placeholder="Cidade de destino..."
                                value={filters.destination}
                                onChange={e => setFilters(f => ({ ...f, destination: e.target.value }))}
                                list="cities-list"
                            />
                        </div>
                        <div className="form-group">
                            <label className="form-label">Tipo</label>
                            <select className="form-select" value={filters.type} onChange={e => setFilters(f => ({ ...f, type: e.target.value }))}>
                                <option value="">Todos</option>
                                <option value="route">🛣️ Rota (transportador)</option>
                                <option value="cargo">📦 Carga (embarcador)</option>
                            </select>
                        </div>
                        <div className="form-group">
                            <label className="form-label">Data de</label>
                            <input type="date" className="form-input" value={filters.dateFrom} onChange={e => setFilters(f => ({ ...f, dateFrom: e.target.value }))} />
                        </div>
                        <div className="form-group">
                            <label className="form-label">Data até</label>
                            <input type="date" className="form-input" value={filters.dateTo} onChange={e => setFilters(f => ({ ...f, dateTo: e.target.value }))} />
                        </div>
                        <div className="form-group" style={{ justifyContent: 'flex-end' }}>
                            {hasFilters && <button className="btn btn-ghost btn-sm" onClick={clearFilters}>Limpar filtros</button>}
                        </div>
                    </div>
                    <datalist id="cities-list">
                        {CITIES.map(c => <option key={c} value={c} />)}
                    </datalist>
                </div>

                {/* Post list */}
                <div className="flex-between mb-3">
                    <h2 style={{ fontSize: '1.1rem', fontWeight: 700 }}>
                        {loading ? 'Carregando...' : `${posts.length} publicações abertas`}
                    </h2>
                    {user && (
                        <Link to="/posts/new" className="btn btn-primary btn-sm">+ Nova publicação</Link>
                    )}
                </div>

                {loading && <div className="loading-center"><div className="spinner" /></div>}

                {!loading && posts.length === 0 && (
                    <div className="empty-state">
                        <div style={{ fontSize: '3rem', marginBottom: '1rem' }}>🔍</div>
                        <h3>Nenhuma publicação encontrada</h3>
                        <p>Tente ajustar os filtros ou {user ? <Link to="/posts/new" className="btn btn-primary btn-sm" style={{ display: 'inline-flex' }}>publique uma</Link> : 'faça login para publicar'}.</p>
                    </div>
                )}

                <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                    {posts.map(post => (
                        <PostCard key={post.id} post={post} onClick={() => navigate(`/posts/${post.id}`)} />
                    ))}
                </div>
            </div>
        </div>
    )
}

function PostCard({ post, onClick }: { post: Post; onClick: () => void }) {
    const isRoute = post.type === 'route'
    return (
        <div
            className={`card post-card post-card-${post.type}`}
            onClick={onClick}
            style={{ cursor: 'pointer' }}
        >
            <div className="post-card-header">
                <div style={{ flex: 1 }}>
                    <div className="post-card-route-line">
                        <span>{post.origin_city}</span>
                        <span className="post-card-arrow">→</span>
                        <span>{post.destination_city}</span>
                    </div>
                    {isRoute ? (
                        <p className="text-secondary text-sm">
                            {post.capacity_desc ?? (post.capacity_kg ? `${post.capacity_kg}kg disponíveis` : 'Capacidade a combinar')}
                        </p>
                    ) : (
                        <p className="text-secondary text-sm">{post.cargo_title ?? 'Carga sem título'}</p>
                    )}
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '0.375rem' }}>
                    <span className={`badge badge-${isRoute ? 'route' : 'cargo'}`}>{isRoute ? '🛣️ Rota' : '📦 Carga'}</span>
                    <span className={statusBadgeClass(post.status)}>{statusLabel(post.status)}</span>
                </div>
            </div>

            <div className="post-meta">
                <span className="post-meta-item">📅 {formatDate(post.departure_date)}</span>
                {post.departure_time && <span className="post-meta-item">🕐 {post.departure_time.slice(0, 5)}</span>}
                {post.weight_kg && <span className="post-meta-item">⚖️ {post.weight_kg}kg</span>}
                {post.declared_value_brl && <span className="post-meta-item">💰 {formatCurrency(post.declared_value_brl)}</span>}
                {post.dimensions_cm && <span className="post-meta-item">📐 {post.dimensions_cm}</span>}
                {(post.author as any)?.full_name && (
                    <span className="post-meta-item text-muted">👤 {(post.author as any).full_name}</span>
                )}
            </div>
        </div>
    )
}
