import { createContext, useContext } from 'react'
export type Role = 'owner' | 'operator' | 'driver'
export interface Profile { id: string; company_id: string; full_name: string; email: string | null; role: Role; active: boolean }
export const ProfileContext = createContext<Profile | null>(null)
export const useProfile = () => useContext(ProfileContext)!
export const isOwner = (p: Profile | null) => p?.role === 'owner'
