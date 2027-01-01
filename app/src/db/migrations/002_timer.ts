/** Le chrono en cours : docs/architecture.md, section 4.9. Une ligne au plus, aucune s'il ne tourne pas. */
export default `
CREATE TABLE timer (
  id INTEGER PRIMARY KEY CHECK (id IN (1)),
  task_id TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  started_at TEXT NOT NULL
);
`;
