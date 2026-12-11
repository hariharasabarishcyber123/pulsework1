import { useEffect, useState } from 'react';
import { FileText, Send, Trash2, Upload } from 'lucide-react';
import PageHeader from '@/components/PageHeader';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Loading, ErrorState, EmptyState } from '@/components/States';
import { fileService } from '@/services/fileService';
import { getErrorMessage } from '@/services/api';

export default function DocumentQA() {
  const [files, setFiles] = useState([]);
  const [selectedId, setSelectedId] = useState('');
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState('');
  const [sources, setSources] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const load = async () => {
    setLoading(true);
    setError('');
    try { setFiles(await fileService.list()); }
    catch (err) { setError(getErrorMessage(err)); }
    finally { setLoading(false); }
  };

  useEffect(() => { load(); }, []);

  const upload = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setBusy(true);
    setError('');
    try {
      const uploaded = await fileService.uploadDocument(file);
      setFiles((current) => [uploaded, ...current]);
      setSelectedId(uploaded._id || uploaded.id);
    } catch (err) { setError(getErrorMessage(err)); }
    finally { setBusy(false); event.target.value = ''; }
  };

  const ask = async (event) => {
    event.preventDefault();
    if (!question.trim()) return;
    setBusy(true);
    setError('');
    setAnswer('');
    try {
      const result = await fileService.ask(question.trim(), selectedId || undefined);
      setAnswer(result.answer);
      setSources(result.sources || []);
    } catch (err) { setError(getErrorMessage(err)); }
    finally { setBusy(false); }
  };

  const remove = async (id) => {
    if (!window.confirm('Delete this document and its indexed vectors?')) return;
    setBusy(true);
    setError('');
    try {
      await fileService.removeDocument(id);
      setFiles((current) => current.filter((file) => (file._id || file.id) !== id));
      if (selectedId === id) setSelectedId('');
    } catch (err) { setError(getErrorMessage(err)); }
    finally { setBusy(false); }
  };

  return (
    <div>
      <PageHeader title="Document Q&A" description="Upload PDFs and ask grounded questions about them." />
      {error && <ErrorState message={error} onRetry={load} />}
      <div className="grid gap-6 lg:grid-cols-[300px_minmax(0,1fr)]">
        <Card className="h-fit p-4">
          <label className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed px-4 py-6 text-sm font-medium hover:bg-accent">
            <Upload className="h-5 w-5" />{busy ? 'Processing...' : 'Upload PDF'}
            <input type="file" accept="application/pdf,.pdf" className="hidden" onChange={upload} disabled={busy} />
          </label>
          <div className="mt-4 space-y-2">
            {loading ? <Loading text="Loading documents..." /> : files.length === 0 ? <EmptyState text="No documents uploaded." /> :
              files.map((file) => {
                const id = file._id || file.id;
                return (
                  <div key={id} className={`flex items-center gap-2 rounded-lg border p-2 ${selectedId === id ? 'border-primary bg-accent' : ''}`}>
                    <button type="button" className="flex min-w-0 flex-1 items-center gap-2 text-left" onClick={() => setSelectedId(id)}>
                      <FileText className="h-4 w-4 shrink-0" />
                      <span className="truncate text-sm">{file.originalName}</span>
                    </button>
                    <Button type="button" variant="ghost" size="sm" onClick={() => remove(id)} aria-label="Delete document"><Trash2 className="h-4 w-4" /></Button>
                  </div>
                );
              })}
          </div>
        </Card>
        <Card className="p-5">
          <form onSubmit={ask} className="flex gap-2">
            <Input value={question} onChange={(event) => setQuestion(event.target.value)} placeholder="Ask a question about your documents..." disabled={busy} />
            <Button type="submit" disabled={busy || !question.trim()}><Send className="h-4 w-4" />Ask</Button>
          </form>
          {busy && <Loading text="Working..." />}
          {answer && (
            <div className="mt-6">
              <h2 className="font-semibold">Answer</h2>
              <p className="mt-2 whitespace-pre-wrap leading-7 text-muted-foreground">{answer}</p>
              {sources.length > 0 && <p className="mt-4 text-xs text-muted-foreground">Sources: {sources.map((source) => source.filename).join(', ')}</p>}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
