import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../contexts/AuthContext'
import type { Shipment } from '../types/database'
import { formatDate, formatCurrency, statusLabel, statusBadgeClass } from '../lib/utils'

export default function MyShipmentsPage() {
    const { user } = useAuth()
    const [shipments, setShipments] = useState<Shipment[]>([])
    const [loading, setLoading] = useState(true)
    const [tab, setTab] = useState<'active' | 'done'>('active')

    useEffect(() => { fetchShipments() }, [user, tab])

    const fetchShipments = async () => {
        if (!user) return
        setLoading(true)
        let query = supabase
            .from('shipments')
            .select('*, shipper:profiles!shipments_shipper_id_fkey(full_name), carrier:profiles!shipments_carrier_id_fkey(full_name)')
            .or(`shipper_id.eq.${user.id},carrier_id.eq.${user.id}`)
            .order('created_at', { ascending: false })

        if (tab === 'active') {
            query = query.in('status', ['reserved', 'paid', 'pickup_done', 'in_transit', 'delivered', 'disputed'])
        } else {
            query = query.in('status', ['confirmed', 'cancelled'])
        }
        const { data } = await query
        setShipments(data ?? [])
        setLoading(false)
    }

    const STATUS_EMOJI: Record<string, string> = {
        reserved: '🔵', paid: '🟣', pickup_done: '🟡', in_transit: '🟠',
        delivered: '🟢', confirmed: '✅', disputed: '🔴', cancelled: '⬛',
    }

    return (
        <div className="page-wide">
            <div className="page-header">
                <h1>Meus Fretes</h1>
                <p className="text-secondary">Fretes como embarcador e transportador</p>
            </div>

            <div className="tabs">
                <button className={`tab-btn ${tab === 'active' ? 'active' : ''}`} onClick={() => setTab('active')}>Em andamento</button>
                <button className={`tab-btn ${tab === 'done' ? 'active' : ''}`} onClick={() => setTab('done')}>Concluídos</button>
            </div>

            {loading && <div className="loading-center"><div className="spinner" /></div>}

            {!loading && shipments.length === 0 && (
                <div className="empty-state">
                    <div style={{ fontSize: '2.5rem', marginBottom: '0.75rem' }}>📦</div>
                    <h3>Nenhum frete {tab === 'active' ? 'ativo' : 'concluído'}</h3>
                </div>
            )}

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.875rem' }}>
                {shipments.map(s => {
                    const isShipper = user?.id === s.shipper_id
                    const other = isShipper ? (s.carrier as any) : (s.shipper as any)
                    return (
                        <Link key={s.id} to={`/shipments/${s.id}`} style={{ textDecoration: 'none' }}>
                            <div className="card" style={{ cursor: 'pointer' }}>
                                <div className="flex-between mb-1">
                                    <div className="flex-center gap-2">
                                        <span style={{ fontSize: '1.25rem' }}>{STATUS_EMOJI[s.status] ?? '📦'}</span>
                                        <div>
                                            <p className="font-semibold">{s.cargo_title ?? 'Frete #' + s.id.slice(0, 8)}</p>
                                            <p className="text-xs text-muted">
                                                {isShipper ? '📦 Você é embarcador' : '🚚 Você é transportador'} · {other?.full_name}
                                            </p>
                                        </div>
                                    </div>
                                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '0.25rem' }}>
                                        <span className={statusBadgeClass(s.status)}>{statusLabel(s.status)}</span>
                                        {s.declared_value_brl && <span className="text-sm font-semibold">{formatCurrency(s.declared_value_brl)}</span>}
                                    </div>
                                </div>
                                <p className="text-xs text-muted">{formatDate(s.created_at)}</p>
                            </div>
                        </Link>
                    )
                })}
            </div>
        </div>
    )
}
