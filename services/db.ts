import { Equipment, EquipmentUnit, RentalRequest, RegisteredUser, UnitStatus, Penalty, KycStatus } from '../types';

const JSON_HEADERS = { 'Content-Type': 'application/json' };

async function api<T>(path: string, init?: RequestInit): Promise<T | null> {
  try {
    const res = await fetch(path, init);
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch (e) {
    console.error('API error:', path, e);
    return null;
  }
}

export interface ConflictInfo {
  id: string;
  name: string;
  requestId?: string;
}

export interface ReportData {
  totalRequests: number;
  byStatus: Record<string, number>;
  byType?: Record<string, number>;
  totalStudents: number;
  activeRentals: number;
  pendingCount: number;
  topEquipment: Array<{ id: string; name: string; count: number }>;
  totalPenalty: number;
  damageRate: number;
  lateCount: number;
  monthly: Array<{ month: string; count: number }>;
}

export const db = {
  async getMe(): Promise<RegisteredUser | null> {
    return api<RegisteredUser>('/api/auth/me');
  },

  async logout(): Promise<void> {
    try { await fetch('/api/auth/logout', { method: 'POST' }); } catch {}
  },

  async changePassword(currentPassword: string, newPassword: string): Promise<{ ok: boolean; error?: string }> {
    try {
      const res = await fetch('/api/auth/password', {
        method: 'PUT',
        headers: JSON_HEADERS,
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      if (res.ok) return { ok: true };
      const body = await res.json().catch(() => ({}));
      return { ok: false, error: body.error };
    } catch {
      return { ok: false };
    }
  },

  async getUsers(): Promise<RegisteredUser[]> {
    return (await api<RegisteredUser[]>('/api/users')) || [];
  },

  async findUser(studentId: string, password: string): Promise<RegisteredUser | null> {
    return api<RegisteredUser>('/api/auth/login', {
      method: 'POST',
      headers: JSON_HEADERS,
      body: JSON.stringify({ studentId, password }),
    });
  },

  async addUser(user: RegisteredUser): Promise<boolean> {
    try {
      const res = await fetch('/api/users', {
        method: 'POST',
        headers: JSON_HEADERS,
        body: JSON.stringify({
          fullName: user.fullName,
          studentId: user.studentId,
          password: user.password,
          department: user.department,
          contactNumber: user.contactNumber,
          email: user.email,
        }),
      });
      return res.ok;
    } catch {
      return false;
    }
  },

  async updateUser(username: string, patch: Partial<Pick<RegisteredUser, 'fullName' | 'department' | 'contactNumber' | 'email' | 'active'>> & { role?: string }): Promise<boolean> {
    const res = await fetch(`/api/users/${encodeURIComponent(username)}`, {
      method: 'PUT',
      headers: JSON_HEADERS,
      body: JSON.stringify(patch),
    });
    return res.ok;
  },

  async resetUserPassword(username: string, newPassword: string): Promise<boolean> {
    const res = await fetch(`/api/users/${encodeURIComponent(username)}/password`, {
      method: 'PUT',
      headers: JSON_HEADERS,
      body: JSON.stringify({ newPassword }),
    });
    return res.ok;
  },

  async deleteUser(username: string): Promise<boolean> {
    const res = await fetch(`/api/users/${encodeURIComponent(username)}`, { method: 'DELETE' });
    return res.ok;
  },

  async getEquipment(): Promise<Equipment[]> {
    return (await api<Equipment[]>('/api/equipment')) || [];
  },

  async addEquipment(eq: Equipment): Promise<boolean> {
    const res = await fetch('/api/equipment', {
      method: 'POST',
      headers: JSON_HEADERS,
      body: JSON.stringify(eq),
    });
    return res.ok;
  },

  async updateEquipment(eq: Equipment): Promise<boolean> {
    const res = await fetch(`/api/equipment/${encodeURIComponent(eq.id)}`, {
      method: 'PUT',
      headers: JSON_HEADERS,
      body: JSON.stringify(eq),
    });
    return res.ok;
  },

  async deleteEquipment(id: string): Promise<boolean> {
    const res = await fetch(`/api/equipment/${encodeURIComponent(id)}`, { method: 'DELETE' });
    return res.ok;
  },

  async getUnits(equipmentId: string): Promise<EquipmentUnit[] | null> {
    return api<EquipmentUnit[]>(`/api/equipment/${encodeURIComponent(equipmentId)}/units`);
  },

  async addUnit(equipmentId: string, serialNumber: string, notes: string): Promise<{ ok: boolean; error?: string }> {
    try {
      const res = await fetch(`/api/equipment/${encodeURIComponent(equipmentId)}/units`, {
        method: 'POST',
        headers: JSON_HEADERS,
        body: JSON.stringify({ serialNumber, notes }),
      });
      if (res.ok) return { ok: true };
      const body = await res.json().catch(() => ({}));
      return { ok: false, error: body.error };
    } catch {
      return { ok: false };
    }
  },

  async updateUnit(unitId: string, patch: Partial<Pick<EquipmentUnit, 'serialNumber' | 'notes'>> & { status?: UnitStatus }): Promise<{ ok: boolean; error?: string }> {
    try {
      const res = await fetch(`/api/units/${encodeURIComponent(unitId)}`, {
        method: 'PUT',
        headers: JSON_HEADERS,
        body: JSON.stringify(patch),
      });
      if (res.ok) return { ok: true };
      const body = await res.json().catch(() => ({}));
      return { ok: false, error: body.error };
    } catch {
      return { ok: false };
    }
  },

  async deleteUnit(unitId: string): Promise<boolean> {
    try {
      const res = await fetch(`/api/units/${encodeURIComponent(unitId)}`, { method: 'DELETE' });
      return res.ok;
    } catch {
      return false;
    }
  },

  async setEquipmentStatus(id: string, status: Equipment['status']): Promise<boolean> {
    try {
      const res = await fetch(`/api/equipment/${encodeURIComponent(id)}/status`, {
        method: 'PUT',
        headers: JSON_HEADERS,
        body: JSON.stringify({ status }),
      });
      return res.ok;
    } catch {
      return false;
    }
  },

  async getRequests(): Promise<RentalRequest[]> {
    return (await api<RentalRequest[]>('/api/requests')) || [];
  },

  async getMyRequests(): Promise<RentalRequest[]> {
    return (await api<RentalRequest[]>('/api/requests/mine')) || [];
  },

  async uploadCommitment(requestId: string, file: File): Promise<boolean> {
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await fetch(`/api/requests/${encodeURIComponent(requestId)}/attachment`, {
        method: 'POST',
        body: fd,
      });
      return res.ok;
    } catch {
      return false;
    }
  },

  async uploadRequestDoc(requestId: string, kind: 'supporting-doc' | 'cultural-approval', file: File): Promise<boolean> {
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await fetch(`/api/requests/${encodeURIComponent(requestId)}/${kind}`, {
        method: 'POST',
        body: fd,
      });
      return res.ok;
    } catch {
      return false;
    }
  },

  async addRequest(req: RentalRequest): Promise<{ ok: boolean; conflicts?: ConflictInfo[] }> {
    const { commitmentLetterFile, supportingDocFile, culturalApprovalFile, ...payload } = req;
    void commitmentLetterFile; void supportingDocFile; void culturalApprovalFile;
    try {
      const res = await fetch('/api/requests', {
        method: 'POST',
        headers: JSON_HEADERS,
        body: JSON.stringify(payload),
      });
      if (res.ok) return { ok: true };
      if (res.status === 409) {
        const body = await res.json().catch(() => ({}));
        return { ok: false, conflicts: body.conflicts || [] };
      }
      return { ok: false };
    } catch {
      return { ok: false };
    }
  },

  async updateRequest(req: RentalRequest): Promise<{ ok: boolean; conflicts?: ConflictInfo[] }> {
    const { commitmentLetterFile, supportingDocFile, culturalApprovalFile, ...payload } = req;
    void commitmentLetterFile; void supportingDocFile; void culturalApprovalFile;
    try {
      const res = await fetch(`/api/requests/${encodeURIComponent(req.id)}`, {
        method: 'PUT',
        headers: JSON_HEADERS,
        body: JSON.stringify(payload),
      });
      if (res.ok) return { ok: true };
      if (res.status === 409) {
        const body = await res.json().catch(() => ({}));
        return { ok: false, conflicts: body.conflicts || [] };
      }
      return { ok: false };
    } catch {
      return { ok: false };
    }
  },

  async updatePenalties(requestId: string, penalties: Penalty[]): Promise<boolean> {
    try {
      const res = await fetch(`/api/requests/${encodeURIComponent(requestId)}/penalties`, {
        method: 'PUT',
        headers: JSON_HEADERS,
        body: JSON.stringify({ penalties }),
      });
      return res.ok;
    } catch {
      return false;
    }
  },

  async getReports(): Promise<ReportData | null> {
    return api<ReportData>('/api/reports');
  },

  async deleteRequest(id: string): Promise<boolean> {
    const res = await fetch(`/api/requests/${encodeURIComponent(id)}`, { method: 'DELETE' });
    return res.ok;
  },

  async getKycSentence(): Promise<{ id: number; text: string } | null> {
    return api<{ id: number; text: string }>('/api/kyc/sentence');
  },

  async uploadKyc(studentId: string, files: { studentCard: File; idDoc: File; idDocKind: 'shenasnameh' | 'melli'; video: Blob; sentenceId: number }): Promise<boolean> {
    try {
      const fd = new FormData();
      fd.append('studentCard', files.studentCard);
      fd.append('idDoc', files.idDoc);
      fd.append('video', files.video, 'kyc.webm');
      fd.append('idDocKind', files.idDocKind);
      fd.append('sentenceId', String(files.sentenceId));
      const res = await fetch(`/api/users/${encodeURIComponent(studentId)}/kyc`, { method: 'POST', body: fd });
      return res.ok;
    } catch {
      return false;
    }
  },

  async verifyKyc(studentId: string, status: KycStatus, reason?: string): Promise<boolean> {
    try {
      const res = await fetch(`/api/users/${encodeURIComponent(studentId)}/kyc-status`, {
        method: 'PUT',
        headers: JSON_HEADERS,
        body: JSON.stringify({ status, reason: reason || '' }),
      });
      return res.ok;
    } catch {
      return false;
    }
  },
};
