import { useState, useEffect } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { callEdgeFunction } from '../lib/supabase'
import { useAuth } from '../contexts/AuthContext'
import type { Offer } from '../types/database'
import { formatDateTime, formatCurrency, statusLabel, statusBadgeClass } from '../lib/utils'
import toast from 'react-hot-toast'

export default function MyOffersPage() {
    const { user } = useAuth()
    const navigate = useNavigate()
    const [params] = useSearchParams()
    const [tab, setTab] = useState<'received' | 'sent'>('received')
    const [offers, setOffers] = useState<Offer[]>([])
    const [loading, setLoading] = useState(true)

    // Accept offer modal state
    const [acceptOffer, setAcceptOffer] = useState<Offer | null>(null)
    const [pickupAddress, setPickupAddress] = useState('')
    const [dropoffAddress, setDropoffAddress] = useState('')
    const [requiresInvoice, setRequiresInvoice] = useState(false)
    const [accepting, setAccepting] = useState(false)

    useEffect(() => { fetchOffers() }, [tab, user])

    useEffect(() => {
        const acceptId = params.get('accept')
        if (acceptId && offers.length > 0) {
            const offer = offers.find(o => o.id === acceptId)
            if (offer) setAcceptOffer(offer)
        }
    }, [params, offers])

    const fetchOffers = async () => {
        if (!user) return
        setLoading(true)

        const column = tab === 'received' ? 'to_user_id' : 'from_user_id'
        const { data } = await supabase
            .from('offers')
            .select('*, post:posts(*), from_user:profiles!offers_from_user_id_fkey(*), to_user:profiles!offers_to_user_id_fkey(*)')
            .eq(column, user.id)
            .order('created_at', { ascending: false })

        setOffers(data ?? [])
        setLoading(false)
    }

    const handleReject = async (offerId: string) => {
        const { error } = await supabase.from('offers').update({ status: 'rejected' }).eq('id', offerId)
        if (error) toast.error('Erro ao recusar proposta')
        else { toast.success('Proposta recusada'); fetchOffers() }
    }

    const handleCancel = async (offerId: string) => {
        const { error } = await supabase.from('offers').update({ status: 'cancelled' }).eq('id', offerId)
        if (error) toast.error('Erro ao cancelar proposta')
        else { toast.success('Proposta cancelada'); fetchOffers() }
    }

    const handleAccept = async (e: React.FormEvent) => {
        e.preventDefault()
        if (!acceptOffer || !pickupAddress || !dropoffAddress) {
            toast.error('Informe os endereços completos')
            return
        }
        setAccepting(true)
        try {
            const result = await callEdgeFunction<{ shipment_id: string }>('accept_offer', {
                offer_id: acceptOffer.id,
                pickup_address: pickupAddress,
                dropoff_address: dropoffAddress,
                requires_invoice: requiresInvoice,
            })
            toast.success('Oferta aceita! Frete criado.')
            setAcceptOffer(null)
            navigate(`/shipments/${result.shipment_id}`)
        } catch (err: any) {
            toast.error(err.message ?? 'Erro ao aceitar oferta')
        } finally { setAccepting(false) }
    }

    return (
        <div className="page-narrow">
            <div className="page-header">
                <h1>Propostas</h1>
                <p className="text-secondary">Gerencie propostas enviadas e recebidas</p>
            </div>

            <div className="tabs">
                <button className={`tab-btn ${tab === 'received' ? 'active' : ''}`} onClick={() => setTab('received')}>📥 Recebidas</button>
                <button className={`tab-btn ${tab === 'sent' ? 'active' : ''}`} onClick={() => setTab('sent')}>📤 Enviadas</button>
            </div>

            {loading && <div className="loading-center"><div className="spinner" /></div>}

            {!loading && offers.length === 0 && (
                <div className="empty-state">
                    <div style={{ fontSize: '2.5rem', marginBottom: '0.75rem' }}>{tab === 'received' ? '📥' : '📤'}</div>
                    <h3>Nenhuma proposta {tab === 'received' ? 'recebida' : 'enviada'}</h3>
                    <p className="text-muted">Explore o feed e faça sua primeira proposta</p>
                </div>
            )}

            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                {offers.map(offer => {
                    const post = offer.post as any
                    const fromUser = (offer as any).from_user
                    const toUser = (offer as any).to_user

                    return (
                        <div key={offer.id} className="card">
                            <div className="flex-between mb-2">
                                <div>
                                    <p className="font-semibold text-sm">
                                        {post?.origin_city} → {post?.destination_city}
                                    </p>
                                    {post?.cargo_title && <p className="text-xs text-muted">{post.cargo_title}</p>}
                                </div>
                                <span className={statusBadgeClass(offer.status)}>{statusLabel(offer.status)}</span>
                            </div>

                            <div className="flex-between mb-2">
                                <div className="flex-center gap-2">
                                    <div className="avatar avatar-sm">{fromUser?.full_name?.[0] ?? '?'}</div>
                                    <div>
                                        <p className="text-xs text-muted">{tab === 'received' ? 'De' : 'Para'}</p>
                                        <p className="text-sm font-semibold">
                                            {tab === 'received' ? fromUser?.full_name : toUser?.full_name}
                                        </p>
                                    </div>
                                </div>
                                <strong style={{ color: 'var(--brand-secondary)' }}>{formatCurrency(offer.price_brl)}</strong>
                            </div>

                            {offer.message && (
                                <p className="text-sm text-secondary mb-2" style={{ background: 'var(--bg-input)', padding: '0.5rem 0.75rem', borderRadius: 'var(--radius-sm)' }}>
                                    "{offer.message}"
                                </p>
                            )}

                            <div className="flex-between">
                                <span className="text-xs text-muted">{formatDateTime(offer.created_at)}</span>
                                <div style={{ display: 'flex', gap: '0.5rem' }}>
                                    {/* Author (received) actions */}
                                    {tab === 'received' && offer.status === 'sent' && (
                                        <>
                                            <button className="btn btn-success btn-sm" onClick={() => setAcceptOffer(offer)}>✓ Aceitar</button>
                                            <button className="btn btn-danger btn-sm" onClick={() => handleReject(offer.id)}>✗ Recusar</button>
                                        </>
                                    )}
                                    {/* Sender (sent) actions */}
                                    {tab === 'sent' && offer.status === 'sent' && (
                                        <button className="btn btn-secondary btn-sm" onClick={() => handleCancel(offer.id)}>Cancelar</button>
                                    )}
                                </div>
                            </div>
                        </div>
                    )
                })}
            </div>

            {/* Accept Offer Modal */}
            {acceptOffer && (
                <div className="modal-overlay" onClick={e => { if (e.target === e.currentTarget) setAcceptOffer(null) }}>
                    <div className="modal-box">
                        <div className="modal-header">
                            <h2 className="modal-title">Aceitar proposta</h2>
                            <button className="modal-close" onClick={() => setAcceptOffer(null)}>✕</button>
                        </div>

                        <div className="alert alert-info mb-3">
                            Ao aceitar, o frete é criado e o post é fechado. Os endereços serão visíveis ao transportador <strong>após o pagamento</strong>.
                        </div>

                        <form onSubmit={handleAccept} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                            <div className="form-group">
                                <label className="form-label">Endereço completo de coleta *</label>
                                <textarea className="form-textarea" placeholder="Rua, número, complemento, bairro, cidade, CEP" required
                                    value={pickupAddress} onChange={e => setPickupAddress(e.target.value)} style={{ minHeight: '70px' }} />
                            </div>
                            <div className="form-group">
                                <label className="form-label">Endereço completo de entrega *</label>
                                <textarea className="form-textarea" placeholder="Rua, número, complemento, bairro, cidade, CEP" required
                                    value={dropoffAddress} onChange={e => setDropoffAddress(e.target.value)} style={{ minHeight: '70px' }} />
                            </div>
                            <div className="form-group">
                                <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer' }}>
                                    <input type="checkbox" checked={requiresInvoice} onChange={e => setRequiresInvoice(e.target.checked)} />
                                    <span className="form-label" style={{ margin: 0 }}>Exigir Nota Fiscal / Declaração de conteúdo</span>
                                </label>
                            </div>

                            <div style={{ display: 'flex', gap: '0.75rem' }}>
                                <button type="button" className="btn btn-secondary flex-1" onClick={() => setAcceptOffer(null)}>Cancelar</button>
                                <button type="submit" className="btn btn-success flex-1" disabled={accepting}>
                                    {accepting ? <span className="spinner spinner-sm" /> : '✓ Confirmar aceite'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    )
}
