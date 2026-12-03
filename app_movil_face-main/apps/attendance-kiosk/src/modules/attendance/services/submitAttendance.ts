import type { AttendanceMethod } from '@face/offline-sync';
import type { AttendanceOutcome } from './attendanceUsecase';
import { resultMessage, successMessage } from './resultMessages';

export type SubmitResult =
  | { kind: 'success'; text: string }
  | { kind: 'error'; text: string }
  | null;

export interface SubmitAttendanceDeps {
  isSubmitting: () => boolean;
  setSubmitting: (submitting: boolean) => void;
  setResult: (result: SubmitResult) => void;
  clearCode: () => void;
  record: (code: string, metodo: AttendanceMethod) => Promise<AttendanceOutcome>;
}

const ENQUEUE_FALLBACK = 'No se pudo guardar — intente de nuevo';

export async function submitAttendance(
  deps: SubmitAttendanceDeps,
  code: string,
  metodo: AttendanceMethod,
): Promise<void> {
  if (deps.isSubmitting() || !code.trim()) return;
  deps.setSubmitting(true);
  try {
    const outcome = await deps.record(code, metodo);
    if (outcome.ok) {
      deps.setResult({ kind: 'success', text: successMessage(outcome.eventType) });
      deps.clearCode();
    } else {
      deps.setResult({ kind: 'error', text: resultMessage(outcome.code) });
    }
  } catch {
    deps.setResult({ kind: 'error', text: ENQUEUE_FALLBACK });
  } finally {
    deps.setSubmitting(false);
  }
}
