/**
 * Fills a template body's {{1}}, {{2}}, … placeholders with the values
 * actually sent, so a stored/shown message always has the real text —
 * not just the template name. Shared between the inbox's own compose
 * preview (message-thread.tsx) and the server-side persisted copy
 * (send-message.ts), so both agree on what a template "says".
 */
export function renderTemplateBody(body: string, params: string[]): string {
  return body.replace(/\{\{(\d+)\}\}/g, (_, raw) => {
    const idx = Number(raw) - 1;
    return params[idx] ?? `{{${raw}}}`;
  });
}
