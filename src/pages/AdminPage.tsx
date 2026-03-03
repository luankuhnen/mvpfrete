import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../contexts/AuthContext'
import type { CarrierProfile, Dispute } from '../types/database'
import { formatDateTime, statusLabel, statusBadgeClass } from '../lib/utils'
import toast from 'react-hot-toast'

interface CarrierWithProfile {
    user_id: string
    full_name: string | null
    verification_status: string
    vehicle_type: string | null
    vehicle_plate: string | null
    rntrc: string | null
    notes: string | null
}

export default function AdminPage() {
    const { profile } = useAuth()
    const navigate = useNavigate()
    const [tab, setTab] = useState<'carriers' | 'disputes'>('carriers')
    const [carriers, setCarriers] = useState<CarrierWithProfile[]>([])
    const [disputes, setDisputes] = useState<any[]>([])
    const [loading, setLoading] = useState(true)
    const [busy, setBusy] = useState<string | null>(null)
    const [resolutionNote, setResolutionNote] = useState<Record<string, string>>({})

    useEffect(() => {
        if (profile?.role !== 'admin') { navigate('/'); return }
        fetchData()
    }, [tab])

    const fetchData = async () => {
        setLoading(true)
        if (tab === 'carriers') {
            const { data } = await supabase
                .from('carrier_profiles')
                .select('*, profiles(full_name)')
                .order('created_at', { ascending: false })
            setCarriers((data ?? []).map((cp: any) => ({
                ...cp, full_name: cp.profiles?.full_name,
            })))
        } else {
            const { data } = await supabase
                .from('disputes')
                .select('*, shipments(cargo_title, shipper_id, carrier_id), opener:profiles!disputes_opened_by_fkey(full_name)')
                .in('status', ['open', 'under_review'])
                .order('created_at', { ascending: false })
            setDisputes(data ?? [])
        }
        setLoading(false)
    }

    const updateCarrierStatus = async (userId: string, newStatus: string, notes?: string) => {
        setBusy(userId)
        const { error } = await supabase.from('carrier_profiles').update({
            verification_status: newStatus,
            notes: notes || null,
            verified_at: newStatus === 'verified' ? new Date().toISOString() : null,
        }).eq('user_id', userId)
        if (error) toast.error('Erro ao atualizar status')
        else {
            toast.success(`Transportador ${statusLabel(newStatus as any)}!`)
            fetchData()
        }
        setBusy(null)
    }

    const resolveDispute = async (disputeId: string, newStatus: string, shipmentId: string) => {
        setBusy(disputeId)
        const note = resolutionNote[disputeId] ?? ''
        const { error } = await supabase.from('disputes').update({
            status: newStatus, resolution_note: note, updated_at: new Date().toISOString(),
        }).eq('id', disputeId)

        if (!error) {
            // Resolve shipment status based on dispute resolution
            const newShipmentStatus = newStatus === 'resolved_release' ? 'delivered' : 'cancelled'
            await supabase.from('shipments').update({ status: newShipmentStatus }).eq('id', shipmentId)
            toast.success('Disputa resolvida!')
            fetchData()
        } else { toast.error('Erro ao resolver disputa') }
        setBusy(null)
    }

    return (
        <div className="page-wide">
            <div className="page-header">
                <h1>🛡️ Painel Admin</h1>
                <p className="text-secondary">Verificação de transportadores e gestão de disputas</p>
            </div>

            <div className="tabs">
                <button className={`tab-btn ${tab === 'carriers' ? 'active' : ''}`} onClick={() => setTab('carriers')}>
                    🚚 Transportadores
                </button>
                <button className={`tab-btn ${tab === 'disputes' ? 'active' : ''}`} onClick={() => setTab('disputes')}>
                    ⚠️ Disputas abertas
                </button>
            </div>

            {loading && <div className="loading-center"><div className="spinner" /></div>}

            {/* Carriers tab */}
            {!loading && tab === 'carriers' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                    {carriers.length === 0 && (
                        <div className="empty-state"><h3>Nenhum transportador cadastrado</h3></div>
                    )}
                    {carriers.map(c => (
                        <div key={c.user_id} className="card">
                            <div className="flex-between mb-2">
                                <div className="flex-center gap-2">
                                    <div className="avatar">{c.full_name?.[0] ?? '?'}</div>
                                    <div>
                                        <p className="font-semibold">{c.full_name ?? 'Transportador'}</p>
                                        <p className="text-xs text-muted">{c.vehicle_type ?? '—'} · {c.vehicle_plate ?? '—'}</p>
                                        {c.rntrc && <p className="text-xs text-muted">RNTRC: {c.rntrc}</p>}
                                    </div>
                                </div>
                                <span className={`badge badge-${c.verification_status}`}>{statusLabel(c.verification_status as any)}</span>
                            </div>

                            {c.notes && (
                                <p className="text-sm text-secondary mb-2">📝 {c.notes}</p>
                            )}

                            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                                {c.verification_status !== 'verified' && (
                                    <button
                                        className="btn btn-success btn-sm"
                                        disabled={busy === c.user_id}
                                        onClick={() => updateCarrierStatus(c.user_id, 'verified')}
                                    >
                                        ✓ Aprovar
                                    </button>
                                )}
                                {c.verification_status !== 'rejected' && (
                                    <button
                                        className="btn btn-danger btn-sm"
                                        disabled={busy === c.user_id}
                                        onClick={() => {
                                            const reason = prompt('Motivo da rejeição:')
                                            if (reason !== null) updateCarrierStatus(c.user_id, 'rejected', reason)
                                        }}
                                    >
                                        ✗ Rejeitar
                                    </button>
                                )}
                                {c.verification_status !== 'pending' && (
                                    <button
                                        className="btn btn-secondary btn-sm"
                                        disabled={busy === c.user_id}
                                        onClick={() => updateCarrierStatus(c.user_id, 'pending')}
                                    >
                                        Resetar para pendente
                                    </button>
                                )}
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {/* Disputes tab */}
            {!loading && tab === 'disputes' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                    {disputes.length === 0 && (
                        <div className="empty-state"><h3>Nenhuma disputa aberta 🎉</h3></div>
                    )}
                    {disputes.map(d => (
                        <div key={d.id} className="card">
                            <div className="flex-between mb-2">
                                <div>
                                    <p className="font-semibold">{d.shipments?.cargo_title ?? 'Frete #' + d.shipment_id?.slice(0, 8)}</p>
                                    <p className="text-xs text-muted">Aberta por: {d.opener?.full_name ?? '—'} · {formatDateTime(d.created_at)}</p>
                                </div>
                                <span className={statusBadgeClass(d.status)}>{statusLabel(d.status)}</span>
                            </div>

                            <div className="alert alert-danger" style={{ marginBottom: '1rem' }}>
                                <strong>Motivo:</strong> {d.reason}
                            </div>

                            <div className="form-group mb-2">
                                <label className="form-label">Nota de resolução</label>
                                <textarea className="form-textarea" placeholder="Descreva a decisão..." style={{ minHeight: '60px' }}
                                    value={resolutionNote[d.id] ?? ''}
                                    onChange={e => setResolutionNote(r => ({ ...r, [d.id]: e.target.value }))} />
                            </div>

                            <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
                                <button
                                    className="btn btn-success btn-sm"
                                    disabled={busy === d.id}
                                    onClick={() => resolveDispute(d.id, 'resolved_release', d.shipment_id)}
                                >
                                    ✅ Liberar pagamento ao carrier
                                </button>
                                <button
                                    className="btn btn-danger btn-sm"
                                    disabled={busy === d.id}
                                    onClick={() => resolveDispute(d.id, 'resolved_refund', d.shipment_id)}
                                >
                                    ↩️ Reembolsar embarcador
                                </button>
                                <button
                                    className="btn btn-secondary btn-sm"
                                    disabled={busy === d.id}
                                    onClick={() => resolveDispute(d.id, 'rejected', d.shipment_id)}
                                >
                                    Rejeitar disputa
                                </button>
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </div>
    )
}
