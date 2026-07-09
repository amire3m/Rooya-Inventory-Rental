import { supabase } from '../utils/supabase';
import { Equipment, RentalRequest, RegisteredUser, RequestStatus, EquipmentStatus } from '../types';

// ============================================
// Users
// ============================================

export const db = {
  // Users
  async getUsers(): Promise<RegisteredUser[]> {
    const { data, error } = await supabase.from('users').select('*');
    if (error) { console.error('getUsers error:', error); return []; }
    return (data || []).map(u => ({
      id: u.id,
      fullName: u.full_name,
      studentId: u.username,
      password: u.password,
      department: u.department || '',
      contactNumber: u.contact_number || '',
      email: u.email || '',
      role: u.role === 'admin' ? 'ادمین' as const : 'دانشجو' as const,
    }));
  },

  async findUser(username: string, password: string): Promise<RegisteredUser | null> {
    const { data, error } = await supabase
      .from('users')
      .select('*')
      .eq('username', username)
      .eq('password', password)
      .single();
    if (error || !data) return null;
    return {
      id: data.id,
      fullName: data.full_name,
      studentId: data.username,
      password: data.password,
      department: data.department || '',
      contactNumber: data.contact_number || '',
      email: data.email || '',
      role: data.role === 'admin' ? 'ادمین' as const : 'دانشجو' as const,
    };
  },

  async addUser(user: RegisteredUser): Promise<boolean> {
    const { error } = await supabase.from('users').insert({
      username: user.studentId,
      password: user.password,
      full_name: user.fullName,
      department: user.department,
      contact_number: user.contactNumber,
      email: user.email,
      role: user.role === 'ادمین' ? 'admin' : 'student',
    });
    if (error) { console.error('addUser error:', error); return false; }
    return true;
  },

  // Equipment
  async getEquipment(): Promise<Equipment[]> {
    const { data, error } = await supabase.from('equipment').select('*');
    if (error) { console.error('getEquipment error:', error); return []; }
    return (data || []).map(e => ({
      id: e.id,
      assetNumber: e.asset_number || '',
      name: e.name,
      type: e.type || 'سایر',
      brand: e.brand || '',
      model: e.model || '',
      description: e.description || '',
      imageUrl: e.image_url || '',
      status: (e.status as EquipmentStatus) || EquipmentStatus.Available,
      history: e.history || [],
    }));
  },

  async addEquipment(eq: Equipment): Promise<boolean> {
    const { error } = await supabase.from('equipment').insert({
      id: eq.id,
      asset_number: eq.assetNumber,
      name: eq.name,
      type: eq.type,
      brand: eq.brand,
      model: eq.model,
      description: eq.description,
      image_url: eq.imageUrl,
      status: eq.status,
      history: eq.history || [],
    });
    if (error) { console.error('addEquipment error:', error); return false; }
    return true;
  },

  async updateEquipment(eq: Equipment): Promise<boolean> {
    const { error } = await supabase.from('equipment').update({
      asset_number: eq.assetNumber,
      name: eq.name,
      type: eq.type,
      brand: eq.brand,
      model: eq.model,
      description: eq.description,
      image_url: eq.imageUrl,
      status: eq.status,
      history: eq.history || [],
    }).eq('id', eq.id);
    if (error) { console.error('updateEquipment error:', error); return false; }
    return true;
  },

  async deleteEquipment(id: string): Promise<boolean> {
    const { error } = await supabase.from('equipment').delete().eq('id', id);
    if (error) { console.error('deleteEquipment error:', error); return false; }
    return true;
  },

  // Rental Requests
  async getRequests(): Promise<RentalRequest[]> {
    const { data, error } = await supabase.from('rental_requests').select('*');
    if (error) { console.error('getRequests error:', error); return []; }
    return (data || []).map(r => ({
      id: r.id,
      studentName: r.student_name,
      studentId: r.student_id,
      department: r.department || '',
      contactNumber: r.contact_number || '',
      email: r.email || '',
      projectTitle: r.project_title || '',
      requestedEquipment: r.requested_equipment || [],
      proposedStartDate: r.proposed_start_date,
      proposedEndDate: r.proposed_end_date,
      actualStartDate: r.actual_start_date,
      actualEndDate: r.actual_end_date,
      commitmentLetterSigned: r.commitment_letter_signed || false,
      notesByStudent: r.notes_by_student || '',
      notesByAdmin: r.notes_by_admin || '',
      status: (r.status as RequestStatus) || RequestStatus.Pending,
      requestDate: r.request_date || r.created_at,
      history: r.history || [],
    }));
  },

  async addRequest(req: RentalRequest): Promise<boolean> {
    const { error } = await supabase.from('rental_requests').insert({
      id: req.id,
      student_name: req.studentName,
      student_id: req.studentId,
      department: req.department,
      contact_number: req.contactNumber,
      email: req.email,
      project_title: req.projectTitle || '',
      requested_equipment: req.requestedEquipment || [],
      proposed_start_date: req.proposedStartDate,
      proposed_end_date: req.proposedEndDate,
      actual_start_date: req.actualStartDate,
      actual_end_date: req.actualEndDate,
      commitment_letter_signed: req.commitmentLetterSigned || false,
      notes_by_student: req.notesByStudent || '',
      notes_by_admin: req.notesByAdmin || '',
      status: req.status,
      request_date: req.requestDate,
      history: req.history || [],
    });
    if (error) { console.error('addRequest error:', error); return false; }
    return true;
  },

  async updateRequest(req: RentalRequest): Promise<boolean> {
    const { error } = await supabase.from('rental_requests').update({
      student_name: req.studentName,
      student_id: req.studentId,
      department: req.department,
      contact_number: req.contactNumber,
      email: req.email,
      project_title: req.projectTitle || '',
      requested_equipment: req.requestedEquipment || [],
      proposed_start_date: req.proposedStartDate,
      proposed_end_date: req.proposedEndDate,
      actual_start_date: req.actualStartDate,
      actual_end_date: req.actualEndDate,
      commitment_letter_signed: req.commitmentLetterSigned || false,
      notes_by_student: req.notesByStudent || '',
      notes_by_admin: req.notesByAdmin || '',
      status: req.status,
      request_date: req.requestDate,
      history: req.history || [],
    }).eq('id', req.id);
    if (error) { console.error('updateRequest error:', error); return false; }
    return true;
  },

  async deleteRequest(id: string): Promise<boolean> {
    const { error } = await supabase.from('rental_requests').delete().eq('id', id);
    if (error) { console.error('deleteRequest error:', error); return false; }
    return true;
  },
};
