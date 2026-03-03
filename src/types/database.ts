// TypeScript types for all Supabase database entities
// Auto-generated equivalent for our schema

export type UserRole = 'shipper' | 'carrier' | 'admin'
export type VerificationStatus = 'pending' | 'verified' | 'rejected'
export type PostType = 'route' | 'cargo'
export type PostStatus = 'open' | 'closed' | 'expired'
export type OfferStatus = 'sent' | 'accepted' | 'rejected' | 'cancelled'
export type ShipmentStatus =
    | 'reserved'
    | 'paid'
    | 'pickup_done'
    | 'in_transit'
    | 'delivered'
    | 'confirmed'
    | 'disputed'
    | 'cancelled'
export type EventType =
    | 'reserved'
    | 'paid'
    | 'pickup_done'
    | 'in_transit'
    | 'delivered'
    | 'confirmed'
    | 'cancelled'
    | 'disputed'
export type LedgerType = 'escrow_hold' | 'escrow_release' | 'refund' | 'fee'
export type DisputeStatus =
    | 'open'
    | 'under_review'
    | 'resolved_refund'
    | 'resolved_release'
    | 'rejected'

export interface Profile {
    id: string
    role: UserRole
    full_name: string | null
    phone: string | null
    doc_id: string | null
    avatar_url: string | null
    created_at: string
    updated_at: string
}

export interface CarrierProfile {
    user_id: string
    verification_status: VerificationStatus
    vehicle_type: string | null
    vehicle_plate: string | null
    rntrc: string | null
    verified_at: string | null
    notes: string | null
    created_at: string
    updated_at: string
}

export interface Post {
    id: string
    author_id: string
    type: PostType
    origin_city: string
    destination_city: string
    departure_date: string
    departure_time: string | null
    capacity_kg: number | null
    capacity_desc: string | null
    cargo_title: string | null
    cargo_desc: string | null
    weight_kg: number | null
    dimensions_cm: string | null
    declared_value_brl: number | null
    allowed_categories: string[]
    status: PostStatus
    created_at: string
    updated_at: string
    // joined fields
    author?: Profile
}

export interface Offer {
    id: string
    post_id: string
    from_user_id: string
    to_user_id: string
    price_brl: number
    message: string | null
    status: OfferStatus
    created_at: string
    updated_at: string
    // joined fields
    post?: Post
    from_user?: Profile
    to_user?: Profile
}

export interface Shipment {
    id: string
    post_id: string | null
    offer_id: string | null
    shipper_id: string
    carrier_id: string
    cargo_title: string | null
    cargo_desc: string | null
    weight_kg: number | null
    dimensions_cm: string | null
    declared_value_brl: number | null
    requires_invoice: boolean
    invoice_url: string | null
    pickup_address: string
    dropoff_address: string
    status: ShipmentStatus
    created_at: string
    updated_at: string
    // joined fields
    shipper?: Profile
    carrier?: Profile
    carrier_profile?: CarrierProfile
    events?: ShipmentEvent[]
}

export interface ShipmentEvent {
    id: string
    shipment_id: string
    actor_id: string
    type: EventType
    note: string | null
    photo_url: string | null
    created_at: string
    actor?: Profile
}

export interface Pod {
    shipment_id: string
    delivered_photo_url: string
    receiver_name: string
    receiver_doc: string | null
    otp_hash: string
    delivered_at: string
}

export interface Dispute {
    id: string
    shipment_id: string
    opened_by: string
    reason: string
    status: DisputeStatus
    resolution_note: string | null
    created_at: string
    updated_at: string
    opener?: Profile
}

export interface Review {
    id: string
    shipment_id: string
    from_user_id: string
    to_user_id: string
    rating: number
    comment: string | null
    created_at: string
    from_user?: Profile
    to_user?: Profile
}

export interface LedgerAccount {
    user_id: string
    balance_brl: number
    updated_at: string
}

export interface LedgerTransaction {
    id: string
    shipment_id: string | null
    from_user_id: string | null
    to_user_id: string | null
    amount_brl: number
    type: LedgerType
    note: string | null
    created_at: string
}

export interface ReviewStats {
    to_user_id: string
    total_reviews: number
    avg_rating: number
    five_star: number
    one_star: number
}

// Minimal DB type for createClient<Database>
export interface Database {
    public: {
        Tables: {
            profiles: { Row: Profile; Insert: Partial<Profile>; Update: Partial<Profile> }
            carrier_profiles: { Row: CarrierProfile; Insert: Partial<CarrierProfile>; Update: Partial<CarrierProfile> }
            posts: { Row: Post; Insert: Partial<Post>; Update: Partial<Post> }
            offers: { Row: Offer; Insert: Partial<Offer>; Update: Partial<Offer> }
            shipments: { Row: Shipment; Insert: Partial<Shipment>; Update: Partial<Shipment> }
            shipment_events: { Row: ShipmentEvent; Insert: Partial<ShipmentEvent>; Update: Partial<ShipmentEvent> }
            pod: { Row: Pod; Insert: Partial<Pod>; Update: Partial<Pod> }
            disputes: { Row: Dispute; Insert: Partial<Dispute>; Update: Partial<Dispute> }
            reviews: { Row: Review; Insert: Partial<Review>; Update: Partial<Review> }
            ledger_accounts: { Row: LedgerAccount; Insert: Partial<LedgerAccount>; Update: Partial<LedgerAccount> }
            ledger_transactions: { Row: LedgerTransaction; Insert: Partial<LedgerTransaction>; Update: Partial<LedgerTransaction> }
        }
        Views: {
            carrier_public_info: { Row: { user_id: string; verification_status: VerificationStatus; vehicle_type: string | null; verified_at: string | null; full_name: string | null; avatar_url: string | null } }
            review_stats: { Row: ReviewStats }
        }
        Functions: Record<string, never>
        Enums: Record<string, never>
    }
}
