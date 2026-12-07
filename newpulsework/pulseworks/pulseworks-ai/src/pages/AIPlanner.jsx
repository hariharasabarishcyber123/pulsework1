import { useEffect, useState } from 'react';
import PageHeader from '@/components/PageHeader';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select } from '@/components/ui/select';
import { aiService } from '@/services/aiService';
import { employeeService } from '@/services/adminService';
import { taskService } from '@/services/taskService';
import { getErrorMessage } from '@/services/api';
import { useAuth } from '@/context/AuthContext';

export default function AIPlanner() {
  const { user } = useAuth();
  const [projectTitle, setProjectTitle] = useState('');
  const [description, setDescription] = useState('');
  const [targetDate, setTargetDate] = useState('');
  const [pdf, setPdf] = useState(null);
  const [draft, setDraft] = useState(null);
  const [selected, setSelected] = useState({});
  const [assignments, setAssignments] = useState({});
  const [employees, setEmployees] = useState([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (user?.role === 'admin') employeeService.list({ assignable: 'true', status: 'active' }).then(setEmployees).catch(() => setEmployees([]));
  }, [user?.role]);

  const generate = async (e) => {
    e.preventDefault(); setLoading(true); setError(''); setMessage('');
    try {
      if (pdf && (
        pdf.size > 5 * 1024 * 1024 ||
        !['application/pdf', 'image/png', 'image/jpeg', 'image/webp'].includes(pdf.type)
      )) throw new Error('Choose a PDF, PNG, JPG or WEBP file up to 5 MB.');
      const form = new FormData();
      form.append('projectTitle', projectTitle);
      form.append('description', description);
      if (targetDate) form.append('targetDate', targetDate);
      if (pdf) form.append('pdf', pdf);
      const result = await aiService.projectPlan(form);
      setDraft(result);
      setSelected(Object.fromEntries(result.tasks.map((_, i) => [i, true])));
    } catch (e) { setError(getErrorMessage(e)); } finally { setLoading(false); }
  };

  const save = async () => {
    if (!draft) return;
    setSaving(true); setError(''); setMessage('');
    let saved = 0;
    const failures = [];
    for (const [index, checked] of Object.entries(selected)) {
      if (!checked) continue;
      const task = draft.tasks[Number(index)];
      try {
        await taskService.create({
          title: task.title,
          description: task.description,
          priority: task.priority,
          dueDate: task.dueDate,
          status: 'Pending',
          ...(user?.role === 'admin' && assignments[index] ? { assignedTo: assignments[index] } : {}),
        });
        saved++;
      } catch (e) { failures.push(task.title); }
    }
    setSaving(false);
    setMessage(`${saved} task${saved === 1 ? '' : 's'} successfully saved.${failures.length ? ` Failed: ${failures.join(', ')}` : ''}`);
  };

  return <>
    <PageHeader title="AI Project Planner" description="Draft a plan, review it, and approve only the tasks you want to save." />
    <Card><CardContent className="p-5">
      <form onSubmit={generate} className="grid gap-3">
        <Input required value={projectTitle} onChange={(e) => setProjectTitle(e.target.value)} placeholder="Project title" />
        <Textarea value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Project description (optional)" />
        <div className="grid gap-3 sm:grid-cols-2"><Input type="date" min={new Date().toISOString().slice(0, 10)} value={targetDate} onChange={(e) => setTargetDate(e.target.value)} /><Input type="file" accept=".pdf,.png,.jpg,.jpeg,.webp,application/pdf,image/png,image/jpeg,image/webp" onChange={(e) => setPdf(e.target.files?.[0] || null)} /></div>
        <p className="text-xs text-muted-foreground">Optional syllabus/project brief: text-based PDF, PNG, JPG or WEBP, up to 5 MB. Nothing is saved until you approve tasks below.</p>
        <Button type="submit" disabled={loading}>{loading ? 'Generating draft...' : 'Generate draft plan'}</Button>
      </form>
    </CardContent></Card>
    {error && <p role="alert" className="mt-4 rounded-md bg-red-50 p-3 text-sm text-destructive">{error}</p>}
    {draft && <div className="mt-6 space-y-3"><h2 className="text-lg font-semibold">{draft.projectTitle}</h2>{draft.tasks.map((task, index) => <Card key={index}><CardContent className="p-4"><label className="flex items-start gap-3"><input type="checkbox" checked={!!selected[index]} onChange={(e) => setSelected({ ...selected, [index]: e.target.checked })} /><div className="flex-1"><p className="font-medium">{task.title}</p><p className="mt-1 text-sm text-muted-foreground">{task.description}</p><p className="mt-2 text-xs">{task.priority} · Due {task.dueDate}</p>{task.subtasks?.length > 0 && <ul className="mt-2 list-disc pl-5 text-sm">{task.subtasks.map((subtask, i) => <li key={i}>{subtask}</li>)}</ul>}</div></label>{user?.role === 'admin' && <Select className="mt-3" value={assignments[index] || ''} onChange={(e) => setAssignments({ ...assignments, [index]: e.target.value })}><option value="">Unassigned</option>{employees.map((employee) => <option key={employee.id || employee._id} value={employee.id || employee._id}>{employee.name}</option>)}</Select>}</CardContent></Card>) }<Button type="button" onClick={save} disabled={saving || !Object.values(selected).some(Boolean)}>{saving ? 'Saving approved tasks...' : 'Approve and save selected tasks'}</Button></div>}
    {message && <p role="status" className="mt-4 rounded-md bg-emerald-50 p-3 text-sm">{message}</p>}
  </>;
}
