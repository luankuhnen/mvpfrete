import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../contexts/AuthContext'
import type { LedgerAccount, LedgerTransaction } from '../types/database'
import { formatDateTime, formatCurrency, statusLabel } from '../lib/utils'
import toast from 'react-hot-toast'

export default function ProfilePage() {
    const { user, profile, carrierProfile, refreshProfile } = useAuth()
    const navigate = useNavigate()
    const [saving, setSaving] = useState(false)
    const [role, setRole] = useState(profile?.role ?? 'shipper')
    const [fullName, setFullName] = useState(profile?.full_name ?? '')
    const [phone, setPhone] = useState(profile?.phone ?? '')
    const [docId, setDocId] = useState(profile?.doc_id ?? '')
    // carrier profile
    const [vehicleType, setVehicleType] = useState(carrierProfile?.vehicle_type ?? '')
    const [vehiclePlate, setVehiclePlate] = useState(carrierProfile?.vehicle_plate ?? '')
    const [rntrc, setRntrc] = useState(carrierProfile?.rntrc ?? '')
    // ledger
    const [ledger, setLedger] = useState<LedgerAccount | null>(null)
    const [transactions, setTransactions] = useState<LedgerTransaction[]>([])

    useEffect(() => {
        if (profile) {
            setFullName(profile.full_name ?? '')
            setPhone(profile.phone ?? '')
            setDocId(profile.doc_id ?? '')
            setRole(profile.role)
        }
        if (carrierProfile) {
            setVehicleType(carrierProfile.vehicle_type ?? '')
            setVehiclePlate(carrierProfile.vehicle_plate ?? '')
            setRntrc(carrierProfile.rntrc ?? '')
        }
        fetchLedger()
    }, [profile, carrierProfile])

    const fetchLedger = async () => {
        if (!user) return
        const { data: la } = await supabase.from('ledger_accounts').select('*').eq('user_id', user.id).single()
        setLedger(la)
        const { data: txs } = await supabase.from('ledger_transactions').select('*')
            .or(`from_user_id.eq.${user.id},to_user_id.eq.${user.id}`)
            .order('created_at', { ascending: false }).limit(10)
        setTransactions(txs ?? [])
    }

    const saveProfile = async (e: React.FormEvent) => {
        e.preventDefault()
        if (!user) return
        setSaving(true)
        try {
            const { error } = await supabase.from('profiles').update({ full_name: fullName, phone, doc_id: docId, role }).eq('id', user.id)
            if (error) throw error

            if (role === 'carrier') {
                const { error: cpError } = await supabase.from('carrier_profiles').upsert({
                    user_id: user.id,
                    vehicle_type: vehicleType, vehicle_plate: vehiclePlate, rntrc: rntrc || null,
                }, { onConflict: 'user_id' })
                if (cpError) throw cpError
            }

            await refreshProfile()
            toast.success('Perfil atualizado!')
        } catch (err: any) {
            toast.error(err.message ?? 'Erro ao salvar')
        } finally { setSaving(false) }
    }

    const verificationBadge = carrierProfile?.verification_status
    const verBadgeClass = { pending: 'badge-pending', verified: 'badge-verified', rejected: 'badge-rejected' }[verificationBadge ?? 'pending'] ?? 'badge-pending'

    return (
        <div className="page-wide">
            <div className="page-header">
                <h1>Meu Perfil</h1>
            </div>

            <div className="grid-2" style={{ alignItems: 'start' }}>
                {/* Profile form */}
                <form className="card" onSubmit={saveProfile} style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                    <h2 className="section-title">Dados pessoais</h2>

                    <div className="form-group">
                        <label className="form-label">Nome completo</label>
                        <input className="form-input" value={fullName} onChange={e => setFullName(e.target.value)} placeholder="João Silva" />
                    </div>
                    <div className="form-group">
                        <label className="form-label">E-mail</label>
                        <input className="form-input" value={user?.email ?? ''} disabled style={{ opacity: 0.6 }} />
                    </div>
                    <div className="form-row">
                        <div className="form-group">
                            <label className="form-label">Telefone</label>
                            <input className="form-input" value={phone} onChange={e => setPhone(e.target.value)} placeholder="11999999999" />
                        </div>
                        <div className="form-group">
                            <label className="form-label">CPF / CNPJ</label>
                            <input className="form-input" value={docId} onChange={e => setDocId(e.target.value)} placeholder="000.000.000-00" />
                        </div>
                    </div>

                    <div className="form-group">
                        <label className="form-label">Tipo de conta</label>
                        <div className="toggle-group">
                            <button type="button" className={`toggle-btn ${role === 'shipper' ? 'active' : ''}`} onClick={() => setRole('shipper')}>📦 Embarcador</button>
                            <button type="button" className={`toggle-btn ${role === 'carrier' ? 'active' : ''}`} onClick={() => setRole('carrier')}>🚚 Transportador</button>
                        </div>
                    </div>

                    {/* Carrier section */}
                    {role === 'carrier' && (
                        <>
                            <div className="divider" />
                            <div className="flex-between mb-2">
                                <h2 className="section-title" style={{ margin: 0 }}>Dados do transportador</h2>
                                {verificationBadge && (
                                    <span className={`badge ${verBadgeClass}`}>{statusLabel(verificationBadge)}</span>
                                )}
                            </div>

                            {verificationBadge === 'pending' && (
                                <div className="alert alert-warning">
                                    ⏳ Seu perfil está aguardando verificação pelo admin. Você ainda não pode aceitar fretes.
                                </div>
                            )}
                            {verificationBadge === 'verified' && (
                                <div className="alert alert-success">
                                    ✅ Transportador verificado! Você pode aceitar fretes.
                                </div>
                            )}
                            {verificationBadge === 'rejected' && (
                                <div className="alert alert-danger">
                                    ❌ Verificação rejeitada. Entre em contato com o suporte.
                                </div>
                            )}

                            <div className="form-group">
                                <label className="form-label">Tipo de veículo</label>
                                <select className="form-select" value={vehicleType} onChange={e => setVehicleType(e.target.value)}>
                                    <option value="">Selecione...</option>
                                    <option value="moto">Moto</option>
                                    <option value="carro">Carro</option>
                                    <option value="van">Van</option>
                                    <option value="caminhao_pequeno">Caminhão Pequeno</option>
                                    <option value="caminhao_medio">Caminhão Médio</option>
                                    <option value="bi_trem">Bi-trem</option>
                                </select>
                            </div>
                            <div className="form-row">
                                <div className="form-group">
                                    <label className="form-label">Placa do veículo</label>
                                    <input className="form-input" value={vehiclePlate} onChange={e => setVehiclePlate(e.target.value.toUpperCase())} placeholder="ABC-1234" />
                                </div>
                                <div className="form-group">
                                    <label className="form-label">RNTRC (opcional)</label>
                                    <input className="form-input" value={rntrc} onChange={e => setRntrc(e.target.value)} placeholder="Registro Nacional" />
                                </div>
                            </div>
                        </>
                    )}

                    <button type="submit" className="btn btn-primary" disabled={saving}>
                        {saving ? <span className="spinner spinner-sm" /> : 'Salvar alterações'}
                    </button>
                </form>

                {/* Wallet */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                    <div className="card">
                        <h2 className="section-title">Carteira</h2>
                        <div style={{ textAlign: 'center', padding: '1rem 0' }}>
                            <p className="text-muted text-sm mb-1">Saldo disponível</p>
                            <p style={{ fontSize: '2.5rem', fontWeight: 900, color: 'var(--brand-secondary)' }}>
                                {formatCurrency(ledger?.balance_brl ?? 0)}
                            </p>
                            <p className="text-xs text-muted mt-1">Saldo simulado (MVP — sem saques reais)</p>
                        </div>
                    </div>

                    <div className="card">
                        <h2 className="section-title mb-3">Últimas transações</h2>
                        {transactions.length === 0 && <p className="text-muted text-sm">Nenhuma transação ainda.</p>}
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.625rem' }}>
                            {transactions.map(tx => {
                                const isReceived = tx.to_user_id === user?.id
                                const typeLabels: Record<string, string> = {
                                    escrow_hold: '🔒 Escrow hold', escrow_release: '✅ Liberação',
                                    refund: '↩️ Reembolso', fee: '💰 Taxa plataforma',
                                }
                                return (
                                    <div key={tx.id} className="flex-between" style={{ padding: '0.5rem 0', borderBottom: '1px solid var(--border-color)' }}>
                                        <div>
                                            <p className="text-sm font-semibold">{typeLabels[tx.type] ?? tx.type}</p>
                                            <p className="text-xs text-muted">{formatDateTime(tx.created_at)}</p>
                                        </div>
                                        <span style={{ color: isReceived ? 'var(--brand-secondary)' : 'var(--brand-danger)', fontWeight: 700 }}>
                                            {isReceived ? '+' : '-'}{formatCurrency(tx.amount_brl)}
                                        </span>
                                    </div>
                                )
                            })}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    )
}
