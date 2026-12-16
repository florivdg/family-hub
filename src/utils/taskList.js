// Home prioritizes unfinished tasks with a due date. Within a group keep
// the server's stable order so tasks don't jump while editing.
export function taskLists(tasks, person, today) {
  const open = tasks.filter((task) => !task.done);
  const due = open
    .filter((task) => task.due && task.due <= today)
    .sort((a, b) => a.due.localeCompare(b.due));
  const mine = open.filter((task) => task.person === person || task.person === -1);
  const next = open.filter((task) => !task.due || task.due > today);
  return { all: tasks, open, mine, due, preview: [...due, ...next].slice(0, 4) };
}
