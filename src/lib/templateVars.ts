/**
 * Variables in a template that is inserted into a page: `{{date}}` (2026-12-30), `{{time}}` (14:05), `{{title}}` (the page's title),
 * `{{date:dddd D MMMM YYYY}}` (your own date format) and `{{time:HH:mm}}`. Anything else in braces is left as it is.
 * The values are plain text; `fill` escapes them for HTML when the template is HTML, so a page title can never add markup.
 */
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const two = (n: number) => String(n).padStart(2, '0');

/** Formats a date with these tokens: YYYY YY MMMM MMM MM M DD D dddd ddd HH H mm ss. Other characters stay. Text in [brackets] is kept as written. */
export function formatDate(d: Date, format: string): string {
  return format.slice(0, 60).replace(/\[([^\]]*)\]|YYYY|YY|MMMM|MMM|MM|M|DD|D|dddd|ddd|HH|H|mm|ss/g, (m, lit: string | undefined) => {
    if (lit !== undefined) return lit;
    switch (m) {
      case 'YYYY': return String(d.getFullYear());
      case 'YY': return String(d.getFullYear()).slice(-2);
      case 'MMMM': return MONTHS[d.getMonth()];
      case 'MMM': return MONTHS[d.getMonth()].slice(0, 3);
      case 'MM': return two(d.getMonth() + 1);
      case 'M': return String(d.getMonth() + 1);
      case 'DD': return two(d.getDate());
      case 'D': return String(d.getDate());
      case 'dddd': return DAYS[d.getDay()];
      case 'ddd': return DAYS[d.getDay()].slice(0, 3);
      case 'HH': return two(d.getHours());
      case 'H': return String(d.getHours());
      case 'mm': return two(d.getMinutes());
      case 'ss': return two(d.getSeconds());
    }
    return m;
  });
}

const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** Replaces the variables. `html` = the template is HTML (values are escaped). */
export function fillVariables(template: string, vars: { title: string; now: Date }, html = false): string {
  const out = (s: string) => (html ? escapeHtml(s) : s);
  return template.replace(/\{\{\s*(date|time|title)(?::([^{}]{1,60}))?\s*\}\}/gi, (_m, name: string, fmt: string | undefined) => {
    switch (name.toLowerCase()) {
      case 'date': return out(formatDate(vars.now, fmt ?? 'YYYY-MM-DD'));
      case 'time': return out(formatDate(vars.now, fmt ?? 'HH:mm'));
      default: return out(vars.title || 'Untitled');
    }
  });
}
