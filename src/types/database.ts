export type UserRole = 'principal' | 'admin' | 'faculty';
export type AttendanceStatus = 'P' | 'A';
export type FeeStatus = 'Pending' | 'Partial' | 'Paid' | 'Overdue';
export type LeadStatus = 'New' | 'Visit Booked' | 'Visited' | 'Enrolled' | 'Lost';
export type CircularStatus = 'draft' | 'approved' | 'sent';

export interface School {
     id: string;
     name: string;
     address: string | null;
     maps_url: string | null;
     brochure_url: string | null;
     logo_url: string | null;
     wa_phone_id: string | null;
     voice_agent_id: string | null;
     principal_sig_url: string | null;
     created_at: string;
}

export interface AppUser {
     id: string;
     school_id: string;
     role: UserRole;
     full_name: string;
     email: string;
     assigned_class: string | null;
     created_at: string;
}

export interface Student {
  id: string;
  school_id: string;
  admission_no?: string | null;
  roll_no: string;
  name: string;
  class_section: string;
  date_of_birth?: string | null;
  gender?: 'Male' | 'Female' | 'Other' | null;
  blood_group?: string | null;
  admission_date?: string | null;
  parent_name: string;
  parent_whatsapp: string;
  address?: string | null;
  uses_bus: boolean;
  created_at?: string;
}


export interface AuthContext {
     user: AppUser;
     school: School;
}
