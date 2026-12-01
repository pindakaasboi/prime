import { useEffect, useRef, useState } from 'preact/hooks';
import { useStored } from '../lib/storage';
import { addTask, createNote, deleteNote, noteTitle, readNotes, saveNote, type Note } from '../lib/data';
import { askJSON, errorMessage, hasKey } from '../lib/gemini';

function when(at: number) {
  const d = new Date(at);
  const today = new Date();
  if (d.toDateString() === today.toDateString())
    return d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

function preview(n: Note) {
  const rest = n.body
    .trim()
    .split('\n')
    .slice(1)
    .map((l) => l.trim())
    .filter(Boolean)
    .join(' · ');
  return rest.slice(0, 90);
}

export function Notes({ id }: { id: string | null }) {
  return id ? <Editor id={id} /> : <NoteList />;
}

function NoteList() {
  const [notes] = useStored<Note[]>('notes', []);
  const sorted = [...notes].sort((a, b) => b.updatedAt - a.updatedAt);

  return (
    <>
      <section class="section row-item notes-head">
        <h1>Notes</h1>
        <button
          type="button"
          class="btn small-btn"
          onClick={() => {
            location.hash = `#/notes/${createNote().id}`;
          }}
        >
          New note
        </button>
      </section>
      {sorted.length === 0 ? (
        <section class="section">
          <p class="muted">No notes yet. Write down what is in your head, so it is out of your head.</p>
        </section>
      ) : (
        <ul class="list notes">
          {sorted.map((n) => (
            <li key={n.id}>
              <a href={`#/notes/${n.id}`}>
                <span class="note-title">{noteTitle(n)}</span>
                <span class="note-meta">{when(n.updatedAt)}</span>
                {preview(n) && <span class="note-preview muted small">{preview(n)}</span>}
              </a>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function Editor({ id }: { id: string }) {
  const [note] = useState(() => readNotes().find((n) => n.id === id));
  const [body, setBody] = useState(note?.body ?? '');
  const [ai, setAi] = useState<{ busy: boolean; text: string; error?: boolean }>({ busy: false, text: '' });
  const bodyRef = useRef(body);
  const timer = useRef<number | undefined>(undefined);
  const area = useRef<HTMLTextAreaElement>(null);

  // Save while typing, and once more when leaving. Empty notes are thrown away.
  useEffect(() => {
    if (note && !note.body) area.current?.focus();
    return () => {
      clearTimeout(timer.current);
      if (!bodyRef.current.trim()) deleteNote(id);
      else saveNote(id, bodyRef.current);
    };
  }, [id]);

  if (!note) {
    return (
      <section class="section">
        <p class="muted">This note does not exist anymore.</p>
        <a href="#/notes">Back to Notes</a>
      </section>
    );
  }

  function onInput(value: string) {
    setBody(value);
    bodyRef.current = value;
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => saveNote(id, value), 400);
  }

  async function toTasks() {
    setAi({ busy: true, text: '' });
    try {
      const res = await askJSON<{ tasks: string[] }>(
        `Here is a note. Pull out the concrete things the writer needs to do, as short tasks (max 8 words each, start with a verb). Skip anything that is not an action. Max 6 tasks. If there are none, return an empty list.\n\nNOTE:\n${body}`,
        { type: 'object', properties: { tasks: { type: 'array', items: { type: 'string' } } }, required: ['tasks'] },
        { temperature: 0.3 },
      );
      res.tasks.slice(0, 6).forEach((t) => addTask(t));
      setAi({
        busy: false,
        text: res.tasks.length ? `Added ${res.tasks.length} task${res.tasks.length > 1 ? 's' : ''} to Today.` : 'No tasks found in this note.',
      });
    } catch (err) {
      setAi({ busy: false, text: errorMessage(err), error: true });
    }
  }

  return (
    <div class="editor">
      <div class="editor-bar">
        <a href="#/notes" class="task-action">
          ← Notes
        </a>
        <button
          type="button"
          class="link"
          onClick={() => {
            bodyRef.current = '';
            location.hash = '#/notes';
          }}
        >
          Delete
        </button>
      </div>
      <textarea
        ref={area}
        value={body}
        placeholder="Start typing. The first line is the title."
        onInput={(e) => onInput((e.target as HTMLTextAreaElement).value)}
      />
      {hasKey() && body.trim().length > 0 && (
        <div class="editor-ai">
          <button type="button" class="btn ghost" disabled={ai.busy} onClick={toTasks}>
            {ai.busy ? 'Reading your note…' : 'Turn into tasks'}
          </button>
          {ai.text && <p class={ai.error ? 'error small' : 'muted small'}>{ai.text}</p>}
        </div>
      )}
    </div>
  );
}
