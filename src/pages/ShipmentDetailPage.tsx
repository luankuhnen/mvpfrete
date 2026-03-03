import { useState, useEffect } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { supabase, callEdgeFunction } from '../lib/supabase'
import { useAuth } from '../contexts/AuthContext'
import type { Shipment, ShipmentEvent, Dispute } from '../types/database'
import { formatDateTime, formatCurrency, statusLabel, statusBadgeClass, eventLabel } from '../lib/utils'
import toast from 'react-hot-toast'

const STATUS_ORDER = ['reserved', 'paid', 'pickup_done', 'in_transit', 'delivered', 'confirmed']

export default function ShipmentDetailPage() {
    const { id } = useParams<{ id: string }>()
    const { user } = useAuth()
    const navigate = useNavigate()
    const [shipment, setShipment] = useState<Shipment | null>(null)
    const [events, setEvents] = useState<ShipmentEvent[]>([])
    const [disputes, setDisputes] = useState<Dispute[]>([])
    const [loading, setLoading] = useState(true)
    const [busy, setBusy] = useState(false)
    const [otp, setOtp] = useState('')
    const [otpInput, setOtpInput] = useState('')
    const [photoUrl, setPhotoUrl] = useState('')
    const [receiverName, setReceiverName] = useState('')
    const [disputeReason, setDisputeReason] = useState('')
    const [showDisputeForm, setShowDisputeForm] = useState(false)
    const [showDeliverForm, setShowDeliverForm] = useState(false)

    useEffect(() => { fetchShipment() }, [id])

    const fetchShipment = async () => {
        if (!id) return
        setLoading(true)
        const { data } = await supabase
            .from('shipments')
            .select('*, shipper:profiles!shipments_shipper_id_fkey(*), carrier:profiles!shipments_carrier_id_fkey(*)')
            .eq('id', id).single()
        setShipment(data)

        const { data: evts } = await supabase
            .from('shipment_events')
            .select('*, actor:profiles(*)')
            .eq('shipment_id', id)
            .order('created_at', { ascending: true })
        setEvents(evts ?? [])

        const { data: dsps } = await supabase
            .from('disputes')
            .select('*')
            .eq('shipment_id', id)
        setDisputes(dsps ?? [])
        setLoading(false)
    }

    if (loading) return <div className="loading-center"><div className="spinner" /></div>
    if (!shipment) return <div className="page-narrow"><div className="empty-state"><h3>Frete não encontrado</h3></div></div>

    const isShipper = user?.id === shipment.shipper_id
    const isCarrier = user?.id === shipment.carrier_id
    const shipper = shipment.shipper as any
    const carrier = shipment.carrier as any
    const status = shipment.status
    const hasOpenDispute = disputes.some(d => ['open', 'under_review'].includes(d.status))

    // Address visibility: only carrier sees full address after paid
    const canSeeAddresses = isShipper || (isCarrier && STATUS_ORDER.indexOf(status) >= STATUS_ORDER.indexOf('paid'))

    const pay = async () => {
        setBusy(true)
        try {
            await callEdgeFunction('escrow_hold', { shipment_id: shipment.id })
            toast.success('Pagamento em escrow confirmado!')
            fetchShipment()
        } catch (e: any) { toast.error(e.message) } finally { setBusy(false) }
    }

    const generateOtp = async () => {
        setBusy(true)
        try {
            const res = await callEdgeFunction<{ otp: string }>('generate_otp', { shipment_id: shipment.id })
            setOtp(res.otp)
            toast.success('OTP gerado! Compartilhe com o destinatário.')
        } catch (e: any) { toast.error(e.message) } finally { setBusy(false) }
    }

    const confirmDelivery = async () => {
        if (hasOpenDispute) { toast.error('Há uma disputa aberta. Aguarde resolução do admin.'); return }
        setBusy(true)
        try {
            const res = await callEdgeFunction<{ released_amount: number; fee_amount: number }>('confirm_delivery_and_release', { shipment_id: shipment.id })
            toast.success(`Entrega confirmada! Transportador receberá ${formatCurrency(res.released_amount)}`)
            fetchShipment()
        } catch (e: any) { toast.error(e.message) } finally { setBusy(false) }
    }

    const updateStatus = async (newStatus: string, note?: string) => {
        setBusy(true)
        const { error } = await supabase.from('shipments').update({ status: newStatus }).eq('id', shipment.id)
        if (error) { toast.error('Erro ao atualizar status'); setBusy(false); return }
        await supabase.from('shipment_events').insert({
            shipment_id: shipment.id,
            actor_id: user!.id,
            type: newStatus,
            note: note ?? statusLabel(newStatus as any),
        })
        toast.success(`Status atualizado: ${statusLabel(newStatus as any)}`)
        fetchShipment()
        setBusy(false)
    }

    const submitDelivery = async (e: React.FormEvent) => {
        e.preventDefault()
        if (!otpInput || !photoUrl || !receiverName) { toast.error('Preencha todos os campos'); return }
        setBusy(true)
        try {
            await callEdgeFunction('deliver_with_pod', {
                shipment_id: shipment.id,
                receiver_name: receiverName,
                delivered_photo_url: photoUrl,
                otp_code: otpInput,
            })
            toast.success('Entrega registrada com sucesso!')
            setShowDeliverForm(false)
            fetchShipment()
        } catch (e: any) { toast.error(e.message) } finally { setBusy(false) }
    }

    const submitDispute = async (e: React.FormEvent) => {
        e.preventDefault()
        if (!disputeReason) return
        setBusy(true)
        const { error } = await supabase.from('disputes').insert({
            shipment_id: shipment.id, opened_by: user!.id, reason: disputeReason, status: 'open',
        })
        await supabase.from('shipments').update({ status: 'disputed' }).eq('id', shipment.id)
        await supabase.from('shipment_events').insert({
            shipment_id: shipment.id, actor_id: user!.id, type: 'disputed', note: `Disputa: ${disputeReason}`,
        })
        if (error) toast.error('Erro ao abrir disputa')
        else { toast.success('Disputa aberta'); setShowDisputeForm(false); fetchShipment() }
        setBusy(false)
    }

    return (
        <div className="page-wide">
            <button className="btn btn-ghost btn-sm mb-3" onClick={() => navigate(-1)}>← Voltar</button>

            <div className="grid-2" style={{ gap: '1.5rem', alignItems: 'start' }}>
                {/* Left: shipment info + actions */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>

                    {/* Header card */}
                    <div className="card">
                        <div className="flex-between mb-2">
                            <h1 style={{ fontSize: '1.25rem', fontWeight: 800 }}>Frete #{shipment.id.slice(0, 8)}</h1>
                            <span className={statusBadgeClass(status)}>{statusLabel(status)}</span>
                        </div>
                        <p className="text-secondary text-sm mb-3">{shipment.cargo_title ?? 'Carga'}</p>

                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem', marginBottom: '1rem' }}>
                            {shipment.weight_kg && <InfoRow icon="⚖️" label="Peso" value={`${shipment.weight_kg}kg`} />}
                            {shipment.dimensions_cm && <InfoRow icon="📐" label="Dimensões" value={shipment.dimensions_cm} />}
                            {shipment.declared_value_brl && <InfoRow icon="💰" label="Valor declarado" value={formatCurrency(shipment.declared_value_brl)} />}
                        </div>

                        {/* Address — hidden from carrier until paid */}
                        {canSeeAddresses ? (
                            <>
                                <div className="alert alert-success" style={{ marginBottom: '0.5rem' }}>
                                    📍 <strong>Coleta:</strong> {shipment.pickup_address}
                                </div>
                                <div className="alert alert-info">
                                    📍 <strong>Entrega:</strong> {shipment.dropoff_address}
                                </div>
                            </>
                        ) : (
                            <div className="alert alert-warning">
                                🔒 Endereços disponíveis após confirmar pagamento
                            </div>
                        )}
                    </div>

                    {/* Parties */}
                    <div className="card">
                        <h2 className="section-title">Partes</h2>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                            <PartyRow label="Embarcador" user={shipper} showPhone={STATUS_ORDER.indexOf(status) >= STATUS_ORDER.indexOf('paid')} />
                            <PartyRow label="Transportador" user={carrier} showPhone={STATUS_ORDER.indexOf(status) >= STATUS_ORDER.indexOf('paid')} />
                        </div>
                    </div>

                    {/* Disputes */}
                    {disputes.length > 0 && (
                        <div className="card">
                            <h2 className="section-title">Disputas</h2>
                            {disputes.map(d => (
                                <div key={d.id} className="alert alert-danger" style={{ marginBottom: '0.5rem' }}>
                                    <strong>Status:</strong> {statusLabel(d.status as any)}<br />
                                    <span className="text-sm">{d.reason}</span>
                                    {d.resolution_note && <p className="text-sm mt-1"><strong>Resolução:</strong> {d.resolution_note}</p>}
                                </div>
                            ))}
                        </div>
                    )}

                    {/* Actions */}
                    <div className="card">
                        <h2 className="section-title">Ações</h2>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>

                            {/* Shipper actions */}
                            {isShipper && status === 'reserved' && (
                                <button className="btn btn-primary" onClick={pay} disabled={busy}>
                                    {busy ? <span className="spinner spinner-sm" /> : '💳 Confirmar pagamento (escrow)'}
                                </button>
                            )}

                            {isShipper && STATUS_ORDER.indexOf(status) >= STATUS_ORDER.indexOf('paid') && !otp && (
                                <div>
                                    <button className="btn btn-secondary" onClick={generateOtp} disabled={busy}>
                                        {busy ? <span className="spinner spinner-sm" /> : '🔑 Gerar código OTP de entrega'}
                                    </button>
                                    <p className="form-help mt-1">Gere o código e compartilhe com o destinatário</p>
                                </div>
                            )}

                            {isShipper && otp && (
                                <div className="otp-box">
                                    <p className="text-sm text-muted mb-1">Código OTP de entrega (compartilhe com destinatário)</p>
                                    <div className="otp-code">{otp}</div>
                                    <button className="btn btn-secondary btn-sm mt-2" onClick={() => { navigator.clipboard.writeText(otp); toast.success('Código copiado!') }}>
                                        📋 Copiar
                                    </button>
                                </div>
                            )}

                            {isShipper && status === 'delivered' && (
                                <button className="btn btn-success" onClick={confirmDelivery} disabled={busy || hasOpenDispute}>
                                    {busy ? <span className="spinner spinner-sm" /> : '✅ Confirmar entrega e liberar pagamento'}
                                </button>
                            )}

                            {/* Carrier actions */}
                            {isCarrier && status === 'paid' && (
                                <button className="btn btn-warning" onClick={() => updateStatus('pickup_done', 'Carga coletada pelo transportador')} disabled={busy}>
                                    {busy ? <span className="spinner spinner-sm" /> : '📦 Marcar como coletado'}
                                </button>
                            )}

                            {isCarrier && status === 'pickup_done' && (
                                <button className="btn btn-warning" onClick={() => updateStatus('in_transit', 'Carga em trânsito')} disabled={busy}>
                                    {busy ? <span className="spinner spinner-sm" /> : '🚚 Marcar em trânsito'}
                                </button>
                            )}

                            {isCarrier && (status === 'in_transit' || status === 'pickup_done') && (
                                <button className="btn btn-success" onClick={() => setShowDeliverForm(true)}>
                                    📸 Registrar entrega (foto + OTP)
                                </button>
                            )}

                            {/* Dispute */}
                            {(isShipper || isCarrier) && ['paid', 'pickup_done', 'in_transit', 'delivered'].includes(status) && !hasOpenDispute && (
                                <button className="btn btn-danger btn-sm" onClick={() => setShowDisputeForm(true)}>
                                    ⚠️ Abrir disputa
                                </button>
                            )}

                            {status === 'confirmed' && (
                                <div className="alert alert-success">
                                    🎉 Frete concluído com sucesso! Pagamento liberado ao transportador.
                                </div>
                            )}
                        </div>
                    </div>
                </div>

                {/* Right: Timeline */}
                <div className="card">
                    <h2 className="section-title mb-3">Histórico</h2>
                    {events.length === 0 && <p className="text-muted text-sm">Nenhum evento registrado.</p>}
                    <div className="timeline">
                        {events.map((event, i) => {
                            const dotClass = {
                                reserved: 'timeline-dot-default',
                                paid: 'timeline-dot-active',
                                pickup_done: 'timeline-dot-warning',
                                in_transit: 'timeline-dot-warning',
                                delivered: 'timeline-dot-success',
                                confirmed: 'timeline-dot-success',
                                cancelled: 'timeline-dot-danger',
                                disputed: 'timeline-dot-danger',
                            }[event.type] ?? 'timeline-dot-default'

                            return (
                                <div key={event.id} className="timeline-item">
                                    <div className={`timeline-dot ${dotClass}`} />
                                    <div className="timeline-content">
                                        <h4>{eventLabel(event.type)}</h4>
                                        {event.note && <p>{event.note}</p>}
                                        {event.photo_url && (
                                            <img src={event.photo_url} alt="foto do evento" style={{ width: 80, height: 60, objectFit: 'cover', borderRadius: 6, marginTop: 4 }} />
                                        )}
                                        <small>{formatDateTime(event.created_at)}</small>
                                    </div>
                                </div>
                            )
                        })}
                    </div>
                </div>
            </div>

            {/* Deliver Modal */}
            {showDeliverForm && (
                <div className="modal-overlay" onClick={e => { if (e.target === e.currentTarget) setShowDeliverForm(false) }}>
                    <div className="modal-box">
                        <div className="modal-header">
                            <h2 className="modal-title">Registrar entrega</h2>
                            <button className="modal-close" onClick={() => setShowDeliverForm(false)}>✕</button>
                        </div>
                        <form onSubmit={submitDelivery} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                            <div className="form-group">
                                <label className="form-label">Nome do recebedor *</label>
                                <input className="form-input" placeholder="Nome completo" required value={receiverName} onChange={e => setReceiverName(e.target.value)} />
                            </div>
                            <div className="form-group">
                                <label className="form-label">URL da foto de entrega *</label>
                                <input className="form-input" placeholder="https://... (faça upload no Supabase Storage)" required value={photoUrl} onChange={e => setPhotoUrl(e.target.value)} />
                                <p className="form-help">Upload via Supabase Storage bucket: pod_photos/{shipment.id}/</p>
                            </div>
                            <div className="form-group">
                                <label className="form-label">Código OTP (fornecido pelo embarcador) *</label>
                                <input className="form-input" placeholder="123456" required maxLength={6} pattern="[0-9]{6}"
                                    value={otpInput} onChange={e => setOtpInput(e.target.value)} style={{ fontSize: '1.5rem', letterSpacing: '0.3em', textAlign: 'center' }} />
                            </div>
                            <div style={{ display: 'flex', gap: '0.75rem' }}>
                                <button type="button" className="btn btn-secondary flex-1" onClick={() => setShowDeliverForm(false)}>Cancelar</button>
                                <button type="submit" className="btn btn-success flex-1" disabled={busy}>
                                    {busy ? <span className="spinner spinner-sm" /> : 'Confirmar entrega'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Dispute Modal */}
            {showDisputeForm && (
                <div className="modal-overlay" onClick={e => { if (e.target === e.currentTarget) setShowDisputeForm(false) }}>
                    <div className="modal-box">
                        <div className="modal-header">
                            <h2 className="modal-title">Abrir disputa</h2>
                            <button className="modal-close" onClick={() => setShowDisputeForm(false)}>✕</button>
                        </div>
                        <div className="alert alert-warning mb-3">
                            ⚠️ Ao abrir uma disputa, o pagamento ficará bloqueado até resolução pelo admin.
                        </div>
                        <form onSubmit={submitDispute} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                            <div className="form-group">
                                <label className="form-label">Motivo da disputa *</label>
                                <textarea className="form-textarea" placeholder="Descreva o problema em detalhes..." required
                                    value={disputeReason} onChange={e => setDisputeReason(e.target.value)} />
                            </div>
                            <div style={{ display: 'flex', gap: '0.75rem' }}>
                                <button type="button" className="btn btn-secondary flex-1" onClick={() => setShowDisputeForm(false)}>Cancelar</button>
                                <button type="submit" className="btn btn-danger flex-1" disabled={busy}>
                                    {busy ? <span className="spinner spinner-sm" /> : 'Abrir disputa'}
                                </button>
                            </div>
                        </form>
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

function PartyRow({ label, user, showPhone }: { label: string; user: any; showPhone: boolean }) {
    const initials = user?.full_name ? user.full_name.split(' ').map((n: string) => n[0]).join('').slice(0, 2) : '?'
    return (
        <div className="flex-center gap-2">
            <div className="avatar">{initials}</div>
            <div>
                <p className="text-xs text-muted">{label}</p>
                <p className="text-sm font-semibold">{user?.full_name ?? 'Usuário'}</p>
                {showPhone && user?.phone && (
                    <p className="text-xs text-secondary">📱 {user.phone}</p>
                )}
                {!showPhone && <p className="text-xs text-muted">📱 Telefone disponível após pagamento</p>}
            </div>
        </div>
    )
}
