import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../contexts/AuthContext'
import { MAX_DECLARED_VALUE } from '../lib/utils'
import toast from 'react-hot-toast'

export default function CreatePostPage() {
    const { user } = useAuth()
    const navigate = useNavigate()
    const [type, setType] = useState<'route' | 'cargo'>('route')
    const [loading, setLoading] = useState(false)
    const [form, setForm] = useState({
        origin_city: '', destination_city: '',
        departure_date: '', departure_time: '',
        // route
        capacity_kg: '', capacity_desc: '',
        // cargo
        cargo_title: '', cargo_desc: '',
        weight_kg: '', dimensions_cm: '', declared_value_brl: '',
    })

    const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
        setForm(f => ({ ...f, [k]: e.target.value }))

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault()
        if (!user) return

        const declaredVal = parseFloat(form.declared_value_brl)
        if (form.declared_value_brl && declaredVal > MAX_DECLARED_VALUE) {
            toast.error(`Valor declarado máximo é R$ ${MAX_DECLARED_VALUE.toLocaleString('pt-BR')}. Para cargas de alto valor, use seguro dedicado.`)
            return
        }

        setLoading(true)
        try {
            const payload: Record<string, unknown> = {
                author_id: user.id,
                type,
                origin_city: form.origin_city.trim(),
                destination_city: form.destination_city.trim(),
                departure_date: form.departure_date,
                departure_time: form.departure_time || null,
                status: 'open',
            }

            if (type === 'route') {
                payload.capacity_kg = form.capacity_kg ? parseFloat(form.capacity_kg) : null
                payload.capacity_desc = form.capacity_desc || null
            } else {
                payload.cargo_title = form.cargo_title || null
                payload.cargo_desc = form.cargo_desc || null
                payload.weight_kg = form.weight_kg ? parseFloat(form.weight_kg) : null
                payload.dimensions_cm = form.dimensions_cm || null
                payload.declared_value_brl = form.declared_value_brl ? declaredVal : null
            }

            const { data, error } = await supabase.from('posts').insert(payload).select().single()
            if (error) throw error
            toast.success('Publicação criada com sucesso!')
            navigate(`/posts/${data.id}`)
        } catch (err: any) {
            toast.error(err.message ?? 'Erro ao criar publicação')
        } finally { setLoading(false) }
    }

    return (
        <div className="page-narrow">
            <div className="page-header">
                <h1>Nova publicação</h1>
                <p className="text-secondary">Publique uma rota disponível ou uma carga que precisa de frete</p>
            </div>

            {/* Type toggle */}
            <div className="card mb-3">
                <label className="form-label mb-2">Tipo de publicação</label>
                <div className="toggle-group">
                    <button type="button" className={`toggle-btn ${type === 'route' ? 'active' : ''}`} onClick={() => setType('route')}>
                        🛣️ Rota (transportador)
                    </button>
                    <button type="button" className={`toggle-btn ${type === 'cargo' ? 'active' : ''}`} onClick={() => setType('cargo')}>
                        📦 Carga (embarcador)
                    </button>
                </div>
                <p className="form-help mt-1">
                    {type === 'route'
                        ? 'Você tem espaço no veículo e quer carregar frete'
                        : 'Você tem uma carga e precisa de transporte'}
                </p>
            </div>

            <form className="card" onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                {/* Origin / Destination */}
                <div className="form-row">
                    <div className="form-group">
                        <label className="form-label">Origem *</label>
                        <input className="form-input" placeholder="Cidade de origem" required value={form.origin_city} onChange={set('origin_city')} />
                    </div>
                    <div className="form-group">
                        <label className="form-label">Destino *</label>
                        <input className="form-input" placeholder="Cidade de destino" required value={form.destination_city} onChange={set('destination_city')} />
                    </div>
                </div>

                <div className="form-row">
                    <div className="form-group">
                        <label className="form-label">Data de partida *</label>
                        <input type="date" className="form-input" required value={form.departure_date}
                            min={new Date().toISOString().split('T')[0]}
                            onChange={set('departure_date')} />
                    </div>
                    <div className="form-group">
                        <label className="form-label">Horário (opcional)</label>
                        <input type="time" className="form-input" value={form.departure_time} onChange={set('departure_time')} />
                    </div>
                </div>

                {/* Route specific */}
                {type === 'route' && (
                    <>
                        <div className="form-row">
                            <div className="form-group">
                                <label className="form-label">Capacidade (kg)</label>
                                <input type="number" className="form-input" placeholder="ex: 500" min="0" step="0.1"
                                    value={form.capacity_kg} onChange={set('capacity_kg')} />
                            </div>
                            <div className="form-group">
                                <label className="form-label">Descrição da capacidade</label>
                                <input className="form-input" placeholder="ex: 2 caixas médias, palete" value={form.capacity_desc} onChange={set('capacity_desc')} />
                            </div>
                        </div>
                    </>
                )}

                {/* Cargo specific */}
                {type === 'cargo' && (
                    <>
                        <div className="form-group">
                            <label className="form-label">Título da carga *</label>
                            <input className="form-input" placeholder="ex: Caixas de eletrônicos" required value={form.cargo_title} onChange={set('cargo_title')} />
                        </div>
                        <div className="form-group">
                            <label className="form-label">Descrição da carga</label>
                            <textarea className="form-textarea" placeholder="Descreva o conteúdo, embalagem, cuidados..." value={form.cargo_desc} onChange={set('cargo_desc')} />
                        </div>
                        <div className="form-row">
                            <div className="form-group">
                                <label className="form-label">Peso (kg)</label>
                                <input type="number" className="form-input" placeholder="ex: 15" min="0" step="0.1" value={form.weight_kg} onChange={set('weight_kg')} />
                            </div>
                            <div className="form-group">
                                <label className="form-label">Dimensões (cm)</label>
                                <input className="form-input" placeholder="ex: 40x30x25" value={form.dimensions_cm} onChange={set('dimensions_cm')} />
                            </div>
                        </div>
                        <div className="form-group">
                            <label className="form-label">Valor declarado (R$)</label>
                            <input type="number" className="form-input" placeholder="ex: 500" min="0" step="0.01"
                                max={MAX_DECLARED_VALUE} value={form.declared_value_brl} onChange={set('declared_value_brl')} />
                            {form.declared_value_brl && parseFloat(form.declared_value_brl) > MAX_DECLARED_VALUE && (
                                <p className="form-error">⚠️ Valor máximo é R$ {MAX_DECLARED_VALUE.toLocaleString('pt-BR')}. Cargas de alto valor não são permitidas no MVP.</p>
                            )}
                            <p className="form-help">Máximo R$ {MAX_DECLARED_VALUE.toLocaleString('pt-BR')} por envio nesta plataforma</p>
                        </div>

                        <div className="alert alert-info">
                            💡 <strong>Nota Fiscal:</strong> O transportador poderá solicitar NF ou declaração de conteúdo após aceite da proposta.
                        </div>
                    </>
                )}

                <div style={{ display: 'flex', gap: '1rem', justifyContent: 'flex-end' }}>
                    <button type="button" className="btn btn-secondary" onClick={() => navigate(-1)}>Cancelar</button>
                    <button type="submit" className="btn btn-primary" disabled={loading}>
                        {loading ? <span className="spinner spinner-sm" /> : 'Publicar'}
                    </button>
                </div>
            </form>
        </div>
    )
}
