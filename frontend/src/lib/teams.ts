import { apiDelete, apiGet, apiPatch, apiPost, ApiError } from "@/lib/api";

// Mirrors backend/routers/teams.py. Keep both in sync.
export interface TeamSummary { id: string; name: string; role: "owner" | "member"; member_count: number; created_at: string }
export interface TeamMember { user_id: string; name: string; role: "owner" | "member"; joined_at: string }
export interface TeamDetail extends TeamSummary { owner_id: string; members: TeamMember[]; me: string }
export interface InviteCode { code: string; expires_at: string }

export const listTeams = () => apiGet<TeamSummary[]>("/teams");
export const createTeam = (name: string) => apiPost<TeamSummary>("/teams", { name });
export const joinTeam = (code: string) => apiPost<TeamSummary>("/teams/join", { code });
export const getTeam = (id: string) => apiGet<TeamDetail>(`/teams/${id}`);
export const renameTeam = (id: string, name: string) => apiPatch<{ ok: boolean }>(`/teams/${id}`, { name });
export const createInvite = (id: string) => apiPost<InviteCode>(`/teams/${id}/invites`);
export const removeMember = (teamId: string, userId: string) => apiDelete<{ ok: boolean }>(`/teams/${teamId}/members/${userId}`);
export const transferOwnership = (teamId: string, userId: string) => apiPost<{ ok: boolean }>(`/teams/${teamId}/transfer`, { user_id: userId });
export const deleteTeam = (id: string) => apiDelete<{ ok: boolean }>(`/teams/${id}`);

// Turn any failure into a sentence a person can read.
export function errorMessage(error: unknown, fallback = "Something went wrong. Please try again."): string {
  if (error instanceof ApiError) {
    const body = error.body as { detail?: unknown } | null;
    if (typeof body?.detail === "string") return body.detail;
    if (Array.isArray(body?.detail)) {
      const first = body.detail[0] as { loc?: unknown[]; msg?: string } | undefined;
      const field = String(first?.loc?.[first.loc.length - 1] ?? "");
      if (field === "email") return "Please enter a valid email address.";
      if (field === "password" || field === "new_password") return "Password must be at least 8 characters.";
      if (field === "name") return "Please enter a name (up to 60 characters).";
      return "Please check what you entered.";
    }
    return fallback;
  }
  if (error instanceof TypeError) return "You appear to be offline. Check your connection and try again.";
  return fallback;
}
