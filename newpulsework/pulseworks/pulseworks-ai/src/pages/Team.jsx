import { useState } from 'react';
import { Building2, Globe, Mail, Phone, Search } from 'lucide-react';
import PageHeader from '@/components/PageHeader';
import { Loading, ErrorState, EmptyState } from '@/components/States';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import useFetch from '@/hooks/useFetch';
import { teamService } from '@/services/teamService';

// Task 6 - data from an external Mock REST API (JSONPlaceholder) using Axios
export default function Team() {
  const { data, loading, error, refetch } = useFetch(() => teamService.list());
  const [q, setQ] = useState('');
  const list = (data || []).filter((u) => `${u.name} ${u.email} ${u.company?.name}`.toLowerCase().includes(q.toLowerCase()));

  return (
    <>
      <PageHeader title="Team Directory" description="Live data fetched with Axios from the JSONPlaceholder mock API." />
      <div className="relative mb-5 max-w-md"><Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" /><Input className="pl-9" placeholder="Search team..." value={q} onChange={(e) => setQ(e.target.value)} /></div>
      {loading ? <Loading text="Fetching team from API..." /> : error ? <ErrorState message={error} onRetry={refetch} />
        : list.length === 0 ? <EmptyState text="No members found." />
        : <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {list.map((u) => (
              <Card key={u.id} className="transition-shadow hover:shadow-md"><CardContent className="space-y-2 p-5">
                <div className="flex items-center gap-3">
                  <div className="flex h-11 w-11 items-center justify-center rounded-full bg-gradient-to-br from-indigo-500 to-violet-600 font-bold text-white">{u.name.split(' ').map((n) => n[0]).slice(0, 2).join('')}</div>
                  <div><p className="font-semibold leading-tight">{u.name}</p><p className="text-xs text-muted-foreground">@{u.username}</p></div>
                </div>
                <p className="flex items-center gap-2 text-sm text-muted-foreground"><Mail className="h-4 w-4" />{u.email}</p>
                <p className="flex items-center gap-2 text-sm text-muted-foreground"><Phone className="h-4 w-4" />{u.phone}</p>
                <p className="flex items-center gap-2 text-sm text-muted-foreground"><Building2 className="h-4 w-4" />{u.company?.name}</p>
                <p className="flex items-center gap-2 text-sm text-muted-foreground"><Globe className="h-4 w-4" />{u.website}</p>
              </CardContent></Card>
            ))}
          </div>}
    </>
  );
}
