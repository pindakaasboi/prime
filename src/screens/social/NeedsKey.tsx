export function NeedsKey({ title }: { title: string }) {
  return (
    <section class="section">
      <a href="#/social" class="task-action">
        ← Social
      </a>
      <h1>{title}</h1>
      <p class="muted">
        This needs your Gemini API key. <a href="#/settings">Add it in Settings.</a>
      </p>
    </section>
  );
}
