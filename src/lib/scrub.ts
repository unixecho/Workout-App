/**
 * Makes an error message safe to keep: what broke stays, who it happened to
 * goes. Names of our own tables and rules stay; every other quoted value,
 * address, id, key and long number is replaced.
 */
export function scrub(message: string): string {
  return message
    .replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, "<email>")
    .replace(/\b(?:eyJ[\w-]+(?:\.[\w-]+)*|sb_[a-z]+_[\w-]+|Bearer\s+\S+)/gi, "<key>")
    .replace(/\b[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}\b/gi, "<id>")
    .replace(/\b[a-z][\w+.-]*:\/\/[^\s"')]+/gi, "<url>")
    .replace(/=\([^)]*\)/g, "=(<value>)")
    .replace(/(\b(?:constraint|relation|column|table|function|policy|schema|role)\s+)?(["'`])((?:(?!\2).)*)\2/g, (all, known) => (known ? all : "<value>"))
    .replace(/\b(?:\d{1,3}\.){3}\d{1,3}\b/g, "<ip>")
    .replace(/\+?\d[\d\s().-]{5,}\d/g, "<number>")
    .replace(/[^\x20-\x7e]+/g, "…") // names and notes in Hebrew
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 300);
}
