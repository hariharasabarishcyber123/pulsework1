import { useCallback, useEffect, useState } from 'react';
import { Briefcase, Building2, FolderKanban, Mail, Pencil, Plus, Search, ShieldCheck, Trash2, Upload, UserCheck, X } from 'lucide-react';
import PageHeader from '@/components/PageHeader';
import Avatar from '@/components/Avatar';
import { Loading, ErrorState, EmptyState } from '@/components/States';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { teamService } from '@/services/teamService';
import { projectService } from '@/services/projectService';
import { fileService } from '@/services/fileService';
import { getErrorMessage } from '@/services/api';
import { useAuth } from '@/context/AuthContext';
import { useNotifications } from '@/context/NotificationsContext';

const canManageTeam = (team, user) => {
  const userId = String(user?.id || user?._id || '');
  const managerId = String(team.manager?.id || team.manager?._id || team.manager || '');
  return user?.role === 'admin' || (user?.role === 'manager' && managerId === userId);
};

const fetchJoinRequests = async (teams) => {
  const results = await Promise.allSettled(
    teams.filter((team) => team.id).map(async (team) => [
      team.id,
      await teamService.joinRequests(team.id),
    ])
  );
  return {
    requests: Object.fromEntries(results.filter((result) => result.status === 'fulfilled').map((result) => result.value)),
    errors: results.filter((result) => result.status === 'rejected').map((result) => result.reason),
  };
};

function ProjectSection({ team, user, onChanged }) {
  const [form, setForm] = useState(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [fileMessage, setFileMessage] = useState('');
  const userId = String(user?.id || user?._id || '');
  const isMember = user?.role === 'admin' || team.membershipStatus === 'member' ||
    String(team.manager?.id || team.manager?._id || '') === userId ||
    (team.members || []).some((member) => String(member.userId || member.id) === userId);
  const projects = team.projects || [];

  const beginCreate = () => {
    setError('');
    setForm({ id: null, name: '', description: '', startDate: '', endDate: '', status: 'Planning' });
  };
  const beginEdit = (project) => {
    setError('');
    setForm({
      id: project.id || project._id,
      name: project.name,
      description: project.description || '',
      startDate: project.startDate?.slice(0, 10) || '',
      endDate: project.endDate?.slice(0, 10) || '',
      status: project.status || 'Planning',
    });
  };
  const save = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      const payload = { ...form, teamId: team.id };
      if (form.id) await projectService.update(form.id, payload);
      else await projectService.create(payload);
      setForm(null);
      await onChanged();
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setSaving(false);
    }
  };
  const remove = async (project) => {
    if (!window.confirm(`Delete project "${project.name}"?`)) return;
    setError('');
    try {
      await projectService.remove(project.id || project._id);
      await onChanged();
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    }
  };
  const canDelete = (project) => user?.role === 'admin' ||
    String(project.createdBy?.id || project.createdBy?._id || project.createdBy) === userId ||
    String(project.manager?.id || project.manager?._id || project.manager) === userId ||
    String(team.manager?.id || team.manager?._id || '') === userId;
  const uploadFile = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setError('');
    setFileMessage('');
    try {
      await fileService.uploadToTeam(team.id, file);
      setFileMessage('File uploaded and team members notified.');
      event.target.value = '';
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setUploading(false);
    }
  };

  if (!team.id || (!isMember && projects.length === 0)) return null;

  return (
    <section className="space-y-3 border-t pt-4" aria-label="Team projects">
      <div className="flex items-center justify-between gap-3">
        <h3 className="flex items-center gap-2 font-semibold"><FolderKanban className="h-4 w-4" />Projects</h3>
        {isMember && !form && <div className="flex gap-2">
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-sm font-medium hover:bg-accent">
            <Upload className="h-4 w-4" />{uploading ? 'Uploading…' : 'Upload file'}
            <input className="sr-only" type="file" accept=".pdf,.png,.jpg,.jpeg,.webp,application/pdf,image/png,image/jpeg,image/webp" disabled={uploading} onChange={uploadFile} />
          </label>
          <Button type="button" size="sm" variant="outline" onClick={beginCreate}><Plus className="h-4 w-4" />New project</Button>
        </div>}
      </div>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {fileMessage && <p role="status" className="text-sm text-emerald-700">{fileMessage}</p>}
      {form && (
        <form onSubmit={save} className="grid gap-3 rounded-lg border p-4 sm:grid-cols-2">
          <Input required minLength={3} maxLength={120} placeholder="Project name" value={form.name} onChange={(event) => setForm((value) => ({ ...value, name: event.target.value }))} />
          <Select value={form.status} onChange={(event) => setForm((value) => ({ ...value, status: event.target.value }))}>
            {['Planning', 'Active', 'On Hold', 'Completed'].map((status) => <option key={status}>{status}</option>)}
          </Select>
          <textarea required minLength={5} maxLength={1000} className="min-h-20 rounded-md border bg-background px-3 py-2 text-sm sm:col-span-2" placeholder="Project description" value={form.description} onChange={(event) => setForm((value) => ({ ...value, description: event.target.value }))} />
          <label className="space-y-1 text-sm"><span>Start date</span><Input type="date" required value={form.startDate} onChange={(event) => setForm((value) => ({ ...value, startDate: event.target.value }))} /></label>
          <label className="space-y-1 text-sm"><span>Deadline</span><Input type="date" required value={form.endDate} onChange={(event) => setForm((value) => ({ ...value, endDate: event.target.value }))} /></label>
          <div className="flex justify-end gap-2 sm:col-span-2">
            <Button type="button" variant="outline" onClick={() => setForm(null)}>Cancel</Button>
            <Button type="submit" disabled={saving}>{saving ? 'Saving…' : form.id ? 'Save project' : 'Create project'}</Button>
          </div>
        </form>
      )}
      {projects.length === 0 ? (
        <p className="text-sm text-muted-foreground">No projects yet.</p>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {projects.map((project) => (
            <li key={project.id || project._id} className="rounded-lg border p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-medium">{project.name}</p>
                  <p className="mt-1 whitespace-pre-wrap text-sm text-muted-foreground">{project.description}</p>
                  <p className="mt-2 text-xs text-muted-foreground">{project.status} · Due {project.endDate ? new Date(project.endDate).toLocaleDateString() : '—'}</p>
                </div>
                {isMember && <div className="flex shrink-0 gap-1">
                  <Button type="button" size="icon" variant="ghost" title="Edit project" onClick={() => beginEdit(project)}><Pencil className="h-4 w-4" /></Button>
                  {canDelete(project) && <Button type="button" size="icon" variant="ghost" title="Delete project" onClick={() => remove(project)}><Trash2 className="h-4 w-4" /></Button>}
                </div>}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function TeamCard({ team, canManageTeam: canManageThisTeam, user, onChanged, joinRequests = [], onReview, onRemoveMember, onAddMember, onUpdateTeam, onRequestToJoin, joining }) {
  const [memberQuery, setMemberQuery] = useState('');
  const [memberEmail, setMemberEmail] = useState('');
  const [memberError, setMemberError] = useState('');
  const [addingMember, setAddingMember] = useState(false);
  const [teamDraft, setTeamDraft] = useState(null);
  const [teamError, setTeamError] = useState('');
  const [savingTeam, setSavingTeam] = useState(false);
  const userId = String(user?.id || user?._id || '');
  const isMember = user?.role === 'admin' ||
    team.membershipStatus === 'member' ||
    String(team.manager?.id || team.manager?._id || team.manager || '') === userId ||
    (team.members || []).some((member) => String(member.userId || member.id || member._id) === userId);
  const filteredMembers = (team.members || []).filter((member) =>
    `${member.name} ${member.email} ${member.department} ${member.designation}`
      .toLowerCase()
      .includes(memberQuery.trim().toLowerCase())
  );
  const addMember = async (event) => {
    event.preventDefault();
    setMemberError('');
    setAddingMember(true);
    try {
      await onAddMember(team.id, memberEmail.trim());
      setMemberEmail('');
    } catch (requestError) {
      setMemberError(getErrorMessage(requestError));
    } finally {
      setAddingMember(false);
    }
  };
  const updateTeam = async (event) => {
    event.preventDefault();
    setTeamError('');
    setSavingTeam(true);
    try {
      await onUpdateTeam(team.id, teamDraft);
      setTeamDraft(null);
    } catch (requestError) {
      setTeamError(getErrorMessage(requestError));
    } finally {
      setSavingTeam(false);
    }
  };

  return (
    <Card className="overflow-hidden">
      <CardHeader className="border-b bg-muted/30">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <CardTitle className="text-xl">{team.name}</CardTitle>
              {canManageThisTeam && !teamDraft && (
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  title="Edit team details"
                  onClick={() => {
                    setTeamError('');
                    setTeamDraft({ name: team.name, description: team.description || '' });
                  }}
                >
                  <Pencil className="h-4 w-4" />
                </Button>
              )}
            </div>
            <p className="mt-1 text-sm text-muted-foreground">
              {team.members.length} registered {team.members.length === 1 ? 'employee' : 'employees'}
            </p>
          </div>
          <div className="flex items-center gap-3 rounded-lg border bg-background px-3 py-2">
            <Avatar user={team.admin} className="h-10 w-10" />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <p className="truncate text-sm font-semibold">{team.admin.fullName}</p>
                <Badge variant="secondary" className="gap-1">
                  <ShieldCheck className="h-3 w-3" />Admin
                </Badge>
              </div>
              <p className="truncate text-xs text-muted-foreground">{team.admin.email}</p>
            </div>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4 p-5">
        {teamDraft && (
          <form onSubmit={updateTeam} className="grid gap-3 rounded-lg border p-4 sm:grid-cols-2">
            <Input required minLength={2} maxLength={120} aria-label="Team name" value={teamDraft.name} onChange={(event) => setTeamDraft((value) => ({ ...value, name: event.target.value }))} />
            <textarea maxLength={1000} aria-label="Team description" className="min-h-10 rounded-md border bg-background px-3 py-2 text-sm sm:col-span-2" value={teamDraft.description} onChange={(event) => setTeamDraft((value) => ({ ...value, description: event.target.value }))} />
            {teamError && <p role="alert" className="text-sm text-destructive sm:col-span-2">{teamError}</p>}
            <div className="flex justify-end gap-2 sm:col-span-2">
              <Button type="button" size="sm" variant="outline" onClick={() => setTeamDraft(null)}>Cancel</Button>
              <Button type="submit" size="sm" disabled={savingTeam}>{savingTeam ? 'Saving…' : 'Save team'}</Button>
            </div>
          </form>
        )}
        {canManageThisTeam && (
          <form onSubmit={addMember} className="flex flex-col gap-2 border-b pb-4 sm:flex-row">
            <Input
              type="email"
              required
              maxLength={254}
              aria-label="Registered member email"
              placeholder="Add registered member by email"
              value={memberEmail}
              onChange={(event) => setMemberEmail(event.target.value)}
            />
            <Button type="submit" size="sm" disabled={addingMember}>{addingMember ? 'Adding…' : 'Add member'}</Button>
            {memberError && <p role="alert" className="text-sm text-destructive sm:basis-full">{memberError}</p>}
          </form>
        )}
        {team.members.length > 0 && (
          <div className="relative max-w-sm">
            <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
            <Input
              className="pl-9"
              placeholder="Filter registered employees..."
              value={memberQuery}
              onChange={(e) => setMemberQuery(e.target.value)}
            />
          </div>
        )}
        {filteredMembers.length === 0 ? (
          <EmptyState
            text={
              team.members.length === 0
                ? 'No registered employees are assigned to this team yet.'
                : 'No registered employees match your filter.'
            }
          />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filteredMembers.map((member) => (
              <Card key={member.id} className="transition-shadow hover:shadow-md">
                <CardContent className="space-y-2.5 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-3">
                      <Avatar user={{ fullName: member.name, profileImage: member.profileImage }} className="h-10 w-10 shrink-0" />
                      <div className="min-w-0">
                        <p className="truncate font-semibold leading-tight">{member.name}</p>
                        <p className="truncate text-xs text-muted-foreground">{member.designation}</p>
                      </div>
                    </div>
                    <Badge variant="outline" className="shrink-0 gap-1 text-emerald-700">
                      <UserCheck className="h-3 w-3" />Registered
                    </Badge>
                  </div>
                  <p className="flex items-center gap-2 truncate text-sm text-muted-foreground">
                    <Mail className="h-4 w-4 shrink-0" />{member.email}
                  </p>
                  <p className="flex items-center gap-2 text-sm text-muted-foreground">
                    <Building2 className="h-4 w-4 shrink-0" />{member.department}
                  </p>
                  <p className="flex items-center gap-2 text-xs capitalize text-muted-foreground">
                    <Briefcase className="h-3.5 w-3.5 shrink-0" />{member.status} · {member.role}
                  </p>
                  {canManageThisTeam && !member.isLeader && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => onRemoveMember(team.id, member)}
                    >
                      <X className="h-4 w-4" />Remove member
                    </Button>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>
        )}
        {!isMember && (
          <div className="border-t pt-4">
            {team.membershipStatus === 'pending' ? (
              <p role="status" className="text-sm text-muted-foreground">Your request to join this team is awaiting admin approval.</p>
            ) : (
              <Button type="button" disabled={joining} onClick={() => onRequestToJoin(team)}>
                {joining ? 'Sending request…' : 'Request to join team'}
              </Button>
            )}
          </div>
        )}
        {canManageThisTeam && (
          <div className="border-t pt-4">
            <h3 className="mb-3 font-semibold">Pending membership requests ({joinRequests.length})</h3>
            {joinRequests.length === 0 ? (
              <p className="text-sm text-muted-foreground">No pending requests.</p>
            ) : (
              <ul className="space-y-3">
                {joinRequests.map((request) => (
                  <li key={request.id} className="flex flex-wrap items-center justify-between gap-3 rounded-md border p-3">
                    <div>
                      <p className="font-medium">{request.user.fullName}</p>
                      <p className="text-sm text-muted-foreground">{request.user.email}</p>
                    </div>
                    <div className="flex gap-2">
                      <Button type="button" size="sm" onClick={() => onReview(team.id, request.user.id, 'approved')}>Approve</Button>
                      <Button type="button" variant="outline" size="sm" onClick={() => onReview(team.id, request.user.id, 'rejected')}>Decline</Button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
        <ProjectSection team={team} user={user} onChanged={onChanged} />
      </CardContent>
    </Card>
  );
}

export default function Team() {
  const { user } = useAuth();
  const { socket } = useNotifications();
  const isAdmin = user?.role === 'admin';
  const [adminEmail, setAdminEmail] = useState('');
  const [searchedEmail, setSearchedEmail] = useState('');
  const [teams, setTeams] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [joinRequests, setJoinRequests] = useState({});
  const [joinRequestsError, setJoinRequestsError] = useState('');
  const [joinRequestsLoading, setJoinRequestsLoading] = useState(false);
  const [joiningTeamId, setJoiningTeamId] = useState('');
  const [message, setMessage] = useState('');
  const [createTeamOpen, setCreateTeamOpen] = useState(false);
  const [createTeamDraft, setCreateTeamDraft] = useState({ name: '', description: '' });
  const [createTeamError, setCreateTeamError] = useState('');
  const [creatingTeam, setCreatingTeam] = useState(false);

  const loadMyTeams = useCallback(async () => {
    setLoading(true);
    setError('');
    setJoinRequestsError('');
    setSearchedEmail('');
    try {
      const teamSummaries = await teamService.mine();
      const currentTeams = await Promise.all(teamSummaries.map((team) =>
        team.id ? teamService.get(team.id) : team
      ));
      setTeams(currentTeams);
      const manageableTeams = currentTeams.filter((team) => canManageTeam(team, user));
      setJoinRequestsLoading(manageableTeams.length > 0);
      if (manageableTeams.length > 0) {
        const result = await fetchJoinRequests(manageableTeams);
        setJoinRequests(result.requests);
        if (result.errors.length > 0) {
          setJoinRequestsError(`Team information loaded, but membership requests could not be loaded: ${getErrorMessage(result.errors[0])}`);
        }
      } else {
        setJoinRequests({});
      }
    } catch (err) {
      setTeams([]);
      setJoinRequests({});
      setError(getErrorMessage(err));
    } finally {
      setJoinRequestsLoading(false);
      setLoading(false);
    }
  }, [isAdmin, user?.id, user?._id, user?.role]);

  useEffect(() => {
    loadMyTeams();
  }, [loadMyTeams]);

  useEffect(() => {
    if (!socket) return undefined;
    const handleActivity = (activity) => {
      if (isAdmin && activity.type === 'team:join_requested') {
        loadMyTeams();
        return;
      }
      if (activity.type?.startsWith('team:') || activity.type?.startsWith('project:')) {
        loadMyTeams();
        return;
      }
      const targetUserId = activity.targetUser?.id || activity.targetUser?._id || activity.targetUser;
      if (!isAdmin && ['team:member_added', 'team:member_removed'].includes(activity.type) &&
          String(targetUserId) === String(user?.id || user?._id)) {
        loadMyTeams();
      }
    };
    socket.on('activity:new', handleActivity);
    return () => socket.off('activity:new', handleActivity);
  }, [isAdmin, loadMyTeams, socket, user?.id, user?._id]);

  const requestToJoin = async (team) => {
    setJoiningTeamId(team.id);
    setMessage('');
    setError('');
    try {
      await teamService.requestToJoin(team.id);
      setTeams((current) => current.map((item) =>
        item.id === team.id ? { ...item, membershipStatus: 'pending' } : item
      ));
      setMessage('Membership request sent to the administrators.');
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setJoiningTeamId('');
    }
  };

  const reviewRequest = async (teamId, userId, status) => {
    setJoinRequestsError('');
    try {
      await teamService.reviewJoinRequest(teamId, userId, status);
      await loadMyTeams();
    } catch (err) {
      setJoinRequestsError(getErrorMessage(err));
    }
  };

  const retryJoinRequests = async () => {
    const manageableTeams = teams.filter((team) => canManageTeam(team, user));
    setJoinRequestsLoading(true);
    setJoinRequestsError('');
    try {
      const result = await fetchJoinRequests(manageableTeams);
      setJoinRequests(result.requests);
      if (result.errors.length > 0) setJoinRequestsError(getErrorMessage(result.errors[0]));
    } finally {
      setJoinRequestsLoading(false);
    }
  };

  const removeMember = async (teamId, member) => {
    if (!window.confirm(`Remove ${member.fullName || member.name} from this team?`)) return;
    setError('');
    try {
      await teamService.removeMember(teamId, member.userId || member.id);
      await loadMyTeams();
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  const addMember = async (teamId, email) => {
    await teamService.addMember(teamId, { email });
    await loadMyTeams();
  };

  const updateTeam = async (teamId, payload) => {
    await teamService.update(teamId, payload);
    await loadMyTeams();
  };

  const createTeam = async (event) => {
    event.preventDefault();
    setCreatingTeam(true);
    setCreateTeamError('');
    try {
      await teamService.create(createTeamDraft);
      setCreateTeamDraft({ name: '', description: '' });
      setCreateTeamOpen(false);
      await loadMyTeams();
    } catch (requestError) {
      setCreateTeamError(getErrorMessage(requestError));
    } finally {
      setCreatingTeam(false);
    }
  };

  const onSearch = async (e) => {
    e.preventDefault();
    const trimmed = adminEmail.trim().toLowerCase();
    if (!trimmed) {
      loadMyTeams();
      return;
    }
    setLoading(true);
    setError('');
    setSearchedEmail(trimmed);
    try {
      const team = await teamService.searchByAdminEmail(trimmed);
      setTeams([
        team.id && team.membershipStatus === 'member'
          ? await teamService.get(team.id)
          : team,
      ]);
    } catch (err) {
      setTeams([]);
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const onClear = () => {
    setAdminEmail('');
    loadMyTeams();
  };

  return (
    <>
      <PageHeader
        title="Team Directory"
        description={isAdmin
          ? 'Review membership requests and manage your teams.'
          : user?.role === 'manager'
            ? 'View your teams and manage requests for teams you lead.'
            : 'Search for a team and request to join.'}
      />

      {isAdmin && (
        <div className="mb-5">
          {!createTeamOpen ? (
            <Button type="button" onClick={() => { setCreateTeamError(''); setCreateTeamOpen(true); }}>
              <Plus className="h-4 w-4" />Create team
            </Button>
          ) : (
            <form onSubmit={createTeam} className="mb-5 grid gap-3 rounded-lg border bg-card p-4 sm:grid-cols-2">
              <Input required minLength={2} maxLength={120} aria-label="New team name" placeholder="Team name" value={createTeamDraft.name} onChange={(event) => setCreateTeamDraft((value) => ({ ...value, name: event.target.value }))} />
              <textarea maxLength={1000} aria-label="New team description" className="min-h-10 rounded-md border bg-background px-3 py-2 text-sm sm:col-span-2" placeholder="Description (optional)" value={createTeamDraft.description} onChange={(event) => setCreateTeamDraft((value) => ({ ...value, description: event.target.value }))} />
              {createTeamError && <p role="alert" className="text-sm text-destructive sm:col-span-2">{createTeamError}</p>}
              <div className="flex justify-end gap-2 sm:col-span-2">
                <Button type="button" variant="outline" onClick={() => setCreateTeamOpen(false)}>Cancel</Button>
                <Button type="submit" disabled={creatingTeam}>{creatingTeam ? 'Creating…' : 'Create team'}</Button>
              </div>
            </form>
          )}
        </div>
      )}

      {!isAdmin && <form onSubmit={onSearch} className="mb-6 flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
          <Input
            type="email"
            className="pl-9"
            placeholder="Enter admin email ID (e.g. admin@pulseworks.ai)"
            value={adminEmail}
            onChange={(e) => setAdminEmail(e.target.value)}
          />
        </div>
        <div className="flex gap-2">
          <Button type="submit" disabled={loading}>Search Team</Button>
          {searchedEmail && (
            <Button type="button" variant="outline" onClick={onClear} disabled={loading}>
              <X className="h-4 w-4" />Reset
            </Button>
          )}
        </div>
      </form>}
      {message && <p role="status" className="mb-4 rounded-md bg-green-50 p-3 text-sm text-green-700">{message}</p>}
      {joinRequestsError && (
        <div role="alert" className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-md bg-amber-50 p-3 text-sm text-amber-900">
          <p>{joinRequestsError}</p>
          <Button type="button" variant="outline" size="sm" disabled={joinRequestsLoading} onClick={retryJoinRequests}>
            {joinRequestsLoading ? 'Retrying…' : 'Retry membership requests'}
          </Button>
        </div>
      )}

      {loading ? (
        <Loading text={searchedEmail ? `Searching team for ${searchedEmail}...` : 'Loading team...'} />
      ) : error ? (
        <ErrorState
          message={error}
          onRetry={searchedEmail ? () => onSearch({ preventDefault: () => {} }) : loadMyTeams}
        />
      ) : teams.length === 0 ? (
        <EmptyState text={isAdmin ? 'No teams found yet. Create a team to get started.' : 'You are not in a team yet. Enter an admin email ID above to search a team.'} />
      ) : (
        <div className="space-y-6">
          {teams.map((team) => (
            <TeamCard
              key={team.id || team.admin?.id}
              team={team}
              canManageTeam={canManageTeam(team, user)}
              user={user}
              onChanged={loadMyTeams}
              joinRequests={joinRequests[team.id] || []}
              joining={joiningTeamId === team.id}
              onRequestToJoin={requestToJoin}
              onReview={reviewRequest}
              onRemoveMember={removeMember}
              onAddMember={addMember}
              onUpdateTeam={updateTeam}
            />
          ))}
        </div>
      )}
    </>
  );
}
