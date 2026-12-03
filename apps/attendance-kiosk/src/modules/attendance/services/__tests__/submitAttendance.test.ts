import type { AttendanceOutcome } from '../attendanceUsecase';
import { resultMessage, successMessage } from '../resultMessages';
import {
  submitAttendance,
  type SubmitAttendanceDeps,
  type SubmitResult,
} from '../submitAttendance';

function createHarness() {
  const state = { submitting: false, result: null as SubmitResult, cleared: 0 };
  const setSubmitting = jest.fn((v: boolean) => {
    state.submitting = v;
  });
  const setResult = jest.fn((r: SubmitResult) => {
    state.result = r;
  });
  const clearCode = jest.fn(() => {
    state.cleared += 1;
  });
  const record = jest.fn();
  const deps: SubmitAttendanceDeps = {
    isSubmitting: () => state.submitting,
    setSubmitting,
    setResult,
    clearCode,
    record,
  };
  return { state, deps, setSubmitting, setResult, clearCode, record };
}

describe('submitAttendance', () => {
  it('muestra éxito, limpia el código y libera el flag de envío', async () => {
    const { state, deps, setSubmitting, record } = createHarness();
    record.mockResolvedValue({
      ok: true,
      eventId: 'e1',
      eventType: 'ENTRY',
    } satisfies AttendanceOutcome);

    await submitAttendance(deps, 'EMP01', 'qr');

    expect(record).toHaveBeenCalledWith('EMP01', 'qr');
    expect(state.result).toEqual({ kind: 'success', text: successMessage('ENTRY') });
    expect(state.cleared).toBe(1);
    expect(setSubmitting.mock.calls).toEqual([[true], [false]]);
    expect(state.submitting).toBe(false);
  });

  it('muestra error del outcome y conserva el código', async () => {
    const { state, deps, record, clearCode } = createHarness();
    record.mockResolvedValue({
      ok: false,
      code: 'UNKNOWN_EMPLOYEE',
      message: 'Empleado no encontrado',
    } satisfies AttendanceOutcome);

    await submitAttendance(deps, 'EMP99', 'manual');

    expect(record).toHaveBeenCalledWith('EMP99', 'manual');
    expect(state.result).toEqual({
      kind: 'error',
      text: resultMessage('UNKNOWN_EMPLOYEE'),
    });
    expect(clearCode).not.toHaveBeenCalled();
    expect(state.submitting).toBe(false);
  });

  it('muestra fallback cuando record lanza excepción', async () => {
    const { state, deps, record } = createHarness();
    record.mockRejectedValue(new Error('db down'));

    await submitAttendance(deps, 'EMP01', 'qr');

    expect(state.result).toEqual({
      kind: 'error',
      text: 'No se pudo guardar — intente de nuevo',
    });
    expect(state.submitting).toBe(false);
  });

  it('ignora el envío si ya hay uno en curso', async () => {
    const { state, deps, record, setResult } = createHarness();
    state.submitting = true;

    await submitAttendance(deps, 'EMP01', 'qr');

    expect(record).not.toHaveBeenCalled();
    expect(setResult).not.toHaveBeenCalled();
  });

  it('ignora códigos vacíos o en blanco', async () => {
    const { deps, record } = createHarness();

    await submitAttendance(deps, '   ', 'manual');

    expect(record).not.toHaveBeenCalled();
  });
});
