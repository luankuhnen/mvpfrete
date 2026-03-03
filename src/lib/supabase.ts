/// <reference types="vite/client" />
import { createClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string

if (!supabaseUrl || !supabaseAnonKey) {
    throw new Error('Missing Supabase environment variables. Check .env.local')
}

// Use untyped client to avoid 'never' conflicts with minimal Database generic
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const supabase = createClient(supabaseUrl, supabaseAnonKey) as any

export const PLATFORM_USER_ID =
    import.meta.env.VITE_PLATFORM_USER_ID ?? '00000000-0000-4000-8000-000000000001'

// Helper: call an Edge Function
export async function callEdgeFunction<T = unknown>(
    name: string,
    body: Record<string, unknown>
): Promise<T> {
    const { data, error } = await supabase.functions.invoke(name, { body })
    if (error) throw new Error(error.message)
    if (data?.error) throw new Error(data.error)
    return data as T
}

// Helper: upload a file to a storage bucket
export async function uploadFile(
    bucket: string,
    path: string,
    file: File
): Promise<string> {
    const { error } = await supabase.storage.from(bucket).upload(path, file, {
        upsert: true,
        contentType: file.type,
    })
    if (error) throw error
    const { data } = supabase.storage.from(bucket).getPublicUrl(path)
    return data.publicUrl
}

// Helper: get a signed URL for a private file
export async function getSignedUrl(bucket: string, path: string): Promise<string> {
    const { data, error } = await supabase.storage
        .from(bucket)
        .createSignedUrl(path, 3600) // 1 hour
    if (error) throw error
    return data.signedUrl
}
