/** Place a project before an anchor, or append it. Moving a project never duplicates it.
 * @param {string[]} names @param {string} name @param {string|null} [before] @param {number} [limit]
 */
export function placeProject(names, name, before = null, limit = 6) {
  if (before === name) return names;
  if (!names.includes(name) && names.length >= limit) return names;
  const next = names.filter(n => n !== name);
  const index = before === null ? next.length : next.indexOf(before);
  next.splice(index < 0 ? next.length : index, 0, name);
  return next;
}
