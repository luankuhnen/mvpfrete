import type { ShipmentStatus, PostStatus, OfferStatus, VerificationStatus, PostType, EventType } from '../types/database'

export function formatDate(dateStr: string | null): string {
    if (!dateStr) return '—'
    return new Date(dateStr).toLocaleDateString('pt-BR', {
        day: '2-digit', month: 'short', year: 'numeric'
    })
}

export function formatDateTime(dateStr: string | null): string {
    if (!dateStr) return '—'
    return new Date(dateStr).toLocaleString('pt-BR', {
        day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit'
    })
}

export function formatCurrency(value: number | null): string {
    if (value === null || value === undefined) return '—'
    return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value)
}

export function statusLabel(status: ShipmentStatus | PostStatus | OfferStatus | VerificationStatus): string {
    const labels: Record<string, string> = {
        open: 'Aberto', closed: 'Fechado', expired: 'Expirado',
        reserved: 'Reservado', paid: 'Pago', pickup_done: 'Coletado',
        in_transit: 'Em Trânsito', delivered: 'Entregue', confirmed: 'Confirmado',
        disputed: 'Em Disputa', cancelled: 'Cancelado',
        sent: 'Enviada', accepted: 'Aceita', rejected: 'Recusada',
        pending: 'Pendente', verified: 'Verificado',
    }
    return labels[status] ?? status
}

export function eventLabel(type: EventType): string {
    const labels: Record<string, string> = {
        reserved: 'Reservado', paid: 'Pagamento confirmado',
        pickup_done: 'Carga coletada', in_transit: 'Em trânsito',
        delivered: 'Entregue', confirmed: 'Entrega confirmada',
        cancelled: 'Cancelado', disputed: 'Disputa aberta',
    }
    return labels[type] ?? type
}

export function statusBadgeClass(status: string): string {
    return `badge badge-${status.replace('_', '-')}`
}

export function postTypeLabel(type: PostType): string {
    return type === 'route' ? '🛣️ Rota' : '📦 Carga'
}

export function getInitials(name: string | null, email?: string | null): string {
    if (name) return name.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase()
    if (email) return email[0].toUpperCase()
    return '?'
}

export const MAX_DECLARED_VALUE = 1000
