import { useState } from 'react';
import { ApiError } from '../lib/api';
import { fromLocalInputValue, toLocalInputValue } from '../lib/format';
import { useCreateDuty, useCreateUnit, useUnits } from '../queries/hooks';

interface Props {
  routeId: string;
}

const inTwoHours = () => {
  const date = new Date();
  date.setMinutes(0, 0, 0);
  const end = new Date(date.getTime() + 2 * 60 * 60 * 1000);
  return [toLocalInputValue(date), toLocalInputValue(end)] as const;
};

export function DutyForm({ routeId }: Props) {
  const units = useUnits();
  const createUnit = useCreateUnit();
  const createDuty = useCreateDuty();
  const [defaultWindow] = useState(inTwoHours);
  const [unitId, setUnitId] = useState('');
  const [startAt, setStartAt] = useState(defaultWindow[0]);
  const [endAt, setEndAt] = useState(defaultWindow[1]);
  const [newCode, setNewCode] = useState('');

  const unitList = units.data ?? [];
  const selectedUnit = unitList.find((u) => u.id === unitId);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!selectedUnit) return;
    try {
      await createDuty.mutateAsync({
        routeId,
        unitId: selectedUnit.id,
        startAt: fromLocalInputValue(startAt),
        endAt: fromLocalInputValue(endAt),
      });
    } catch {
      // error surfaces through the mutation below
    }
  };

  const addUnit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!newCode.trim()) return;
    try {
      const created = await createUnit.mutateAsync({ code: newCode.trim() });
      setNewCode('');
      if (created?.id) setUnitId(created.id);
    } catch {
      // duplicate code etc. — surfaced by the mutation
    }
  };

  const dutyError = createDuty.error instanceof ApiError ? createDuty.error.message : null;

  return (
    <form className="duty-form" onSubmit={submit}>
      <h3>Assign duty</h3>

      <label className="field">
        <span>Unit</span>
        <select value={unitId} onChange={(e) => setUnitId(e.target.value)} required>
          <option value="" disabled>
            Select a unit…
          </option>
          {(units.data ?? []).map((unit) => (
            <option key={unit.id} value={unit.id}>
              {unit.code}
              {unit.label ? ` — ${unit.label}` : ''}
            </option>
          ))}
        </select>
      </label>

      <div className="time-grid">
        <label className="field">
          <span>Start</span>
          <input
            type="datetime-local"
            required
            value={startAt}
            onChange={(e) => setStartAt(e.target.value)}
          />
        </label>
        <label className="field">
          <span>End</span>
          <input
            type="datetime-local"
            required
            value={endAt}
            onChange={(e) => setEndAt(e.target.value)}
          />
        </label>
      </div>

      {dutyError && (
        <p
          className={`error-banner ${createDuty.error instanceof ApiError && createDuty.error.status === 409 ? 'warn' : ''}`}
        >
          {dutyError}
        </p>
      )}

      <button type="submit" disabled={!selectedUnit || createDuty.isPending}>
        {createDuty.isPending ? 'Assigning…' : 'Assign duty'}
      </button>

      <div className="unit-creator">
        <input
          placeholder="New unit code (e.g. UN-104)"
          value={newCode}
          maxLength={40}
          onChange={(e) => setNewCode(e.target.value)}
          aria-label="New unit code"
        />
        <button
          type="button"
          className="ghost"
          onClick={addUnit}
          disabled={!newCode.trim() || createUnit.isPending}
        >
          {createUnit.isPending ? 'Creating…' : '+ Create unit'}
        </button>
        {createUnit.error && (
          <p className="error-inline">
            {createUnit.error instanceof ApiError
              ? createUnit.error.message
              : 'Could not create the unit'}
          </p>
        )}
      </div>
    </form>
  );
}
