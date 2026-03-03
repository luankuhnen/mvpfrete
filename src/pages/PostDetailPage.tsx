import { useState, useEffect } from 'react'
import { useParams, useNavigate, Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../contexts/AuthContext'
import type { Post, Offer } from '../types/database'
import { formatDate, formatDateTime, formatCurrency, statusLabel, statusBadgeClass } from '../lib/utils'
import toast from 'react-hot-toast'

export default function PostDetailPage() {
    const { id } = useParams<{ id: string }>()
    const { user, profile } = useAuth()
    const navigate = useNavigate()
    const [post, setPost] = useState<Post | null>(null)
    const [offers, setOffers] = useState<Offer[]>([])
    const [loading, setLoading] = useState(true)
    const [offerPrice, setOfferPrice] = useState('')
    const [offerMsg, setOfferMsg] = useState('')
    const [submitting, setSubmitting] = useState(false)

    useEffect(() => { fetchPost() }, [id])

    const fetchPost = async () => {
        if (!id) return
        const { data } = await supabase.from('posts').select('*, author:profiles(*)').eq('id', id).single()
        setPost(data)

        if (data && user) {
            // Fetch offers for this post if user is author or involved
            const { data: ofrs } = await supabase
                .from('offers')
                .select('*, from_user:profiles!offers_from_user_id_fkey(*)')
                .eq('post_id', id)
                .order('created_at', { ascending: false })
            setOffers(ofrs ?? [])
        }
        setLoading(false)
    }

    const handleSendOffer = async (e: React.FormEvent) => {
        e.preventDefault()
        if (!user || !post) return
        const price = parseFloat(offerPrice)
        if (!price || price <= 0) { toast.error('Informe um valor válido'); return }

        setSubmitting(true)
        try {
            const { error } = await supabase.from('offers').insert({
                post_id: post.id,
                from_user_id: user.id,
                to_user_id: post.author_id,
                price_brl: price,
                message: offerMsg || null,
                status: 'sent',
            })
            if (error) throw error
            toast.success('Proposta enviada!')
            setOfferPrice('')
            setOfferMsg('')
            fetchPost()
        } catch (err: any) {
            toast.error(err.message ?? 'Erro ao enviar proposta')
        } finally { setSubmitting(false) }
    }

    const handleUpdateOfferStatus = async (offerId: string, newStatus: string) => {
        const { error } = await supabase.from('offers').update({ status: newStatus }).eq('id', offerId)
        if (error) toast.error('Erro ao atualizar proposta')
        else { toast.success(`Proposta ${statusLabel(newStatus as any)}!`); fetchPost() }
    }

    if (loading) return <div className="loading-center"><div className="spinner" /></div>
    if (!post) return <div className="page-narrow"><div className="empty-state"><h3>Post não encontrado</h3></div></div>

    const isAuthor = user?.id === post.author_id
    const isRoute = post.type === 'route'
    const author = post.author as any

    return (
        <div className="page-narrow">
            <button className="btn btn-ghost btn-sm mb-3" onClick={() => navigate(-1)}>← Voltar</button>

            {/* Post info */}
            <div className={`card mb-3 post-card-${post.type}`} style={{ borderLeft: `3px solid ${isRoute ? 'var(--brand-primary)' : '#8b5cf6'}` }}>
                <div className="flex-between mb-2">
                    <span className={`badge badge-${isRoute ? 'route' : 'cargo'}`}>{isRoute ? '🛣️ Rota' : '📦 Carga'}</span>
                    <span className={statusBadgeClass(post.status)}>{statusLabel(post.status)}</span>
                </div>

                <h1 style={{ fontSize: '1.5rem', fontWeight: 800, marginBottom: '0.5rem' }}>
                    {post.origin_city} → {post.destination_city}
                </h1>

                {!isRoute && post.cargo_title && <h2 style={{ fontSize: '1.1rem', color: 'var(--text-secondary)', marginBottom: '1rem' }}>{post.cargo_title}</h2>}

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem', marginBottom: '1rem' }}>
                    <InfoRow icon="📅" label="Partida" value={formatDate(post.departure_date) + (post.departure_time ? ` às ${post.departure_time.slice(0, 5)}` : '')} />
                    {isRoute && post.capacity_kg && <InfoRow icon="🏋️" label="Capacidade" value={`${post.capacity_kg} kg`} />}
                    {isRoute && post.capacity_desc && <InfoRow icon="📦" label="Descrição" value={post.capacity_desc} />}
                    {!isRoute && post.weight_kg && <InfoRow icon="⚖️" label="Peso" value={`${post.weight_kg} kg`} />}
                    {!isRoute && post.dimensions_cm && <InfoRow icon="📐" label="Dimensões" value={post.dimensions_cm} />}
                    {!isRoute && post.declared_value_brl && <InfoRow icon="💰" label="Valor declarado" value={formatCurrency(post.declared_value_brl)} />}
                </div>

                {!isRoute && post.cargo_desc && (
                    <div className="mb-2">
                        <p className="text-secondary text-sm">{post.cargo_desc}</p>
                    </div>
                )}

                <div className="divider" />
                <div className="flex-center gap-2">
                    <div className="avatar avatar-sm">{author?.full_name?.[0] ?? '?'}</div>
                    <span className="text-sm text-secondary">Publicado por <strong>{author?.full_name ?? 'Usuário'}</strong></span>
                    <span className="text-xs text-muted">{formatDateTime(post.created_at)}</span>
                </div>
            </div>

            {/* Offer form — for non-author, authenticated users, when post is open */}
            {user && !isAuthor && post.status === 'open' && (
                <div className="card mb-3">
                    <h2 className="section-title mb-3">Enviar proposta</h2>
                    <form onSubmit={handleSendOffer} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                        <div className="form-group">
                            <label className="form-label">Valor da proposta (R$) *</label>
                            <input type="number" className="form-input" placeholder="ex: 150.00" min="1" step="0.01" required
                                value={offerPrice} onChange={e => setOfferPrice(e.target.value)} />
                        </div>
                        <div className="form-group">
                            <label className="form-label">Mensagem (opcional)</label>
                            <textarea className="form-textarea" placeholder="Apresente-se, informe seu veículo, disponibilidade..."
                                value={offerMsg} onChange={e => setOfferMsg(e.target.value)} />
                        </div>
                        {profile?.role === 'carrier' && (profile as any)?.carrier_profile?.verification_status !== 'verified' && (
                            <div className="alert alert-warning">
                                ⚠️ Você precisa ser <strong>verificado</strong> para que sua proposta possa ser aceita. Complete seu perfil de transportador.
                            </div>
                        )}
                        <button type="submit" className="btn btn-primary" disabled={submitting}>
                            {submitting ? <span className="spinner spinner-sm" /> : 'Enviar proposta'}
                        </button>
                    </form>
                </div>
            )}

            {!user && (
                <div className="alert alert-info mb-3">
                    <Link to="/auth">Faça login</Link> para enviar uma proposta.
                </div>
            )}

            {/* Offers list — visible to post author */}
            {isAuthor && offers.length > 0 && (
                <div className="card mb-3">
                    <h2 className="section-title mb-3">Propostas recebidas ({offers.length})</h2>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                        {offers.map(offer => (
                            <OfferCard
                                key={offer.id}
                                offer={offer}
                                isAuthor={isAuthor}
                                onAccept={() => navigate(`/offers?accept=${offer.id}&post_id=${post.id}`)}
                                onReject={() => handleUpdateOfferStatus(offer.id, 'rejected')}
                            />
                        ))}
                    </div>
                </div>
            )}

            {isAuthor && offers.length === 0 && (
                <div className="card">
                    <div className="empty-state" style={{ padding: '2rem' }}>
                        <p>Ainda não há propostas para esta publicação.</p>
                    </div>
                </div>
            )}
        </div>
    )
}

function InfoRow({ icon, label, value }: { icon: string; label: string; value: string }) {
    return (
        <div>
            <p className="text-xs text-muted">{icon} {label}</p>
            <p className="text-sm font-semibold">{value}</p>
        </div>
    )
}

function OfferCard({ offer, isAuthor, onAccept, onReject }: { offer: Offer; isAuthor: boolean; onAccept: () => void; onReject: () => void }) {
    const from = (offer as any).from_user
    const initials = from?.full_name ? from.full_name.split(' ').map((n: string) => n[0]).join('').slice(0, 2) : '?'

    return (
        <div className="card card-sm" style={{ background: 'var(--bg-surface)' }}>
            <div className="flex-between mb-2">
                <div className="flex-center gap-2">
                    <div className="avatar avatar-sm">{initials}</div>
                    <div>
                        <p className="text-sm font-semibold">{from?.full_name ?? 'Transportador'}</p>
                        <p className="text-xs text-muted">{formatDateTime(offer.created_at)}</p>
                    </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <strong style={{ color: 'var(--brand-secondary)', fontSize: '1rem' }}>{formatCurrency(offer.price_brl)}</strong>
                    <span className={`badge badge-${offer.status}`}>{statusLabel(offer.status)}</span>
                </div>
            </div>
            {offer.message && <p className="text-sm text-secondary mb-2">{offer.message}</p>}
            {isAuthor && offer.status === 'sent' && (
                <div style={{ display: 'flex', gap: '0.5rem' }}>
                    <button className="btn btn-success btn-sm" onClick={onAccept}>✓ Aceitar</button>
                    <button className="btn btn-danger btn-sm" onClick={onReject}>✗ Recusar</button>
                </div>
            )}
        </div>
    )
}
