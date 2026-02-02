/**
 * Derive task state from real fields (single source of truth)
 * 
 * Priority order:
 * 1. isComplete → "completed"
 * 2. failedAt → "failed"
 * 3. inProgress → "in_progress"
 * 4. scheduledDate && agentId → "scheduled"
 * 5. agentId → "assigned"
 * 6. else → "backlog"
 */

export type TaskState = 'backlog' | 'assigned' | 'in_progress' | 'scheduled' | 'completed' | 'failed';

export interface TaskStateFields {
  isComplete?: boolean | null;
  failedAt?: Date | string | null;
  inProgress?: boolean | null;
  scheduledDate?: string | null;
  agentId?: string | null;
}

export function deriveState(task: TaskStateFields): TaskState {
  if (task.isComplete) {
    return 'completed';
  }
  if (task.failedAt) {
    return 'failed';
  }
  if (task.inProgress) {
    return 'in_progress';
  }
  if (task.scheduledDate && task.agentId) {
    return 'scheduled';
  }
  if (task.agentId) {
    return 'assigned';
  }
  return 'backlog';
}

/**
 * Add derived state to a task object
 */
export function withDerivedState<T extends TaskStateFields>(task: T): T & { state: TaskState } {
  return {
    ...task,
    state: deriveState(task),
  };
}

/**
 * Add derived state to an array of tasks
 */
export function withDerivedStates<T extends TaskStateFields>(tasks: T[]): (T & { state: TaskState })[] {
  return tasks.map(withDerivedState);
}
