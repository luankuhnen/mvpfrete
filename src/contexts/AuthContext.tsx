import React, { createContext, useContext, useEffect, useState } from 'react'
import { User, Session } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'
import type { Profile, CarrierProfile } from '../types/database'

interface AuthState {
    user: User | null
    session: Session | null
    profile: Profile | null
    carrierProfile: CarrierProfile | null
    loading: boolean
    signIn: (email: string, password: string) => Promise<void>
    signUp: (email: string, password: string, fullName: string, role?: string) => Promise<{ needsEmailConfirmation: boolean }>
    signOut: () => Promise<void>
    refreshProfile: () => Promise<void>
}

const AuthContext = createContext<AuthState | null>(null)

export function AuthProvider({ children }: { children: React.ReactNode }) {
    const [user, setUser] = useState<User | null>(null)
    const [session, setSession] = useState<Session | null>(null)
    const [profile, setProfile] = useState<Profile | null>(null)
    const [carrierProfile, setCarrierProfile] = useState<CarrierProfile | null>(null)
    const [loading, setLoading] = useState(true)

    const fetchProfile = async (userId: string) => {
        // Retry up to 3x with 500ms delay to allow the DB trigger to create the profile row
        for (let attempt = 0; attempt < 3; attempt++) {
            const { data: prof } = await supabase
                .from('profiles')
                .select('*')
                .eq('id', userId)
                .single()

            if (prof) {
                setProfile(prof)
                if (prof.role === 'carrier') {
                    const { data: cp } = await supabase
                        .from('carrier_profiles')
                        .select('*')
                        .eq('user_id', userId)
                        .single()
                    setCarrierProfile(cp ?? null)
                }
                return
            }

            // Profile not found yet — trigger may not have run; wait and retry
            if (attempt < 2) await sleep(600)
        }
    }

    useEffect(() => {
        supabase.auth.getSession().then(({ data: { session } }: { data: { session: Session | null } }) => {
            setSession(session)
            setUser(session?.user ?? null)
            if (session?.user) {
                fetchProfile(session.user.id).finally(() => setLoading(false))
            } else {
                setLoading(false)
            }
        })

        const { data: { subscription } } = supabase.auth.onAuthStateChange((_event: string, session: Session | null) => {
            setSession(session)
            setUser(session?.user ?? null)
            if (session?.user) {
                fetchProfile(session.user.id)
            } else {
                setProfile(null)
                setCarrierProfile(null)
            }
        })

        return () => subscription.unsubscribe()
    }, [])

    const signIn = async (email: string, password: string) => {
        const { error } = await supabase.auth.signInWithPassword({ email, password })
        if (error) {
            // Traduzir mensagens de erro comuns do Supabase para português
            if (error.message.includes('Email not confirmed')) {
                throw new Error('Email não confirmado. Verifique sua caixa de entrada e clique no link de confirmação.')
            }
            if (error.message.includes('Invalid login credentials')) {
                throw new Error('Email ou senha incorretos.')
            }
            throw error
        }
    }

    const signUp = async (email: string, password: string, fullName: string, role = 'shipper') => {
        const { data, error } = await supabase.auth.signUp({
            email,
            password,
            options: {
                data: { full_name: fullName, role },
            },
        })
        if (error) {
            if (error.message.includes('already registered')) {
                throw new Error('Este email já está cadastrado. Tente fazer login.')
            }
            throw error
        }

        // Check if email confirmation is required
        // Supabase returns `session: null` + `user.identities` with empty array || user is not null but not confirmed
        const needsEmailConfirmation =
            !data.session && !!data.user && !data.user.confirmed_at

        // If the user is immediately signed in (email confirmation disabled), update role in profile
        // If not, the DB trigger handle_new_user will create the profile with default role 'shipper'.
        // In that case, the user will need to manually update their role in Profile settings.
        if (data.session && data.user) {
            // Wait a tick for the DB trigger to insert the profile row
            await sleep(800)
            await supabase
                .from('profiles')
                .update({ role, full_name: fullName })
                .eq('id', data.user.id)
        }

        return { needsEmailConfirmation }
    }

    const signOut = async () => {
        await supabase.auth.signOut()
    }

    const refreshProfile = async () => {
        if (user) await fetchProfile(user.id)
    }

    return (
        <AuthContext.Provider
            value={{ user, session, profile, carrierProfile, loading, signIn, signUp, signOut, refreshProfile }}
        >
            {children}
        </AuthContext.Provider>
    )
}

export function useAuth() {
    const ctx = useContext(AuthContext)
    if (!ctx) throw new Error('useAuth must be used within AuthProvider')
    return ctx
}

function sleep(ms: number) {
    return new Promise(resolve => setTimeout(resolve, ms))
}
