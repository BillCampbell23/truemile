import { describe, expect, test } from 'vitest';
import {
  economicsRowToTruckEconomics,
  loadRowToLoadInput,
  rowsToReserveInputs,
  type MaintenanceRow,
  type ReserveLoadRow,
  type TruckEconomicsRow,
} from './mappers';
import type { LoadRow } from './mappers';

describe('economicsRowToTruckEconomics', () => {
  const happyRow: TruckEconomicsRow = {
    fixed_monthly_costs: { truckNote: 2000, insurance: 1500, permits: 150, subscriptions: 150 },
    avg_mpg: 6.5,
    fuel_price: 3.9,
    reserve_rate_cpm: 0.15,
    est_monthly_miles: 10000,
  };

  test('happy path maps snake_case row to TruckEconomics', () => {
    const econ = economicsRowToTruckEconomics(happyRow);
    expect(econ).toEqual({
      fixedMonthlyCosts: { truckNote: 2000, insurance: 1500, permits: 150, subscriptions: 150 },
      avgMpg: 6.5,
      fuelPrice: 3.9,
      reserveRateCpm: 0.15,
      estMonthlyMiles: 10000,
    });
  });

  test('coerces string numerics (PostgREST numeric columns come back as strings)', () => {
    const row: TruckEconomicsRow = {
      fixed_monthly_costs: { truckNote: '2000', insurance: '1500', permits: '150', subscriptions: '150' },
      avg_mpg: '6.5',
      fuel_price: '3.9',
      reserve_rate_cpm: '0.15',
      est_monthly_miles: '10000',
    };
    const econ = economicsRowToTruckEconomics(row);
    expect(econ.avgMpg).toBe(6.5);
    expect(econ.fuelPrice).toBe(3.9);
    expect(econ.reserveRateCpm).toBe(0.15);
    expect(econ.estMonthlyMiles).toBe(10000);
    expect(econ.fixedMonthlyCosts).toEqual({
      truckNote: 2000,
      insurance: 1500,
      permits: 150,
      subscriptions: 150,
    });
  });

  test('preserves optional "other" key when present', () => {
    const row: TruckEconomicsRow = {
      ...happyRow,
      fixed_monthly_costs: { ...(happyRow.fixed_monthly_costs as object), other: '50' },
    };
    const econ = economicsRowToTruckEconomics(row);
    expect(econ.fixedMonthlyCosts.other).toBe(50);
  });

  test('missing required jsonb key throws a descriptive error', () => {
    const row: TruckEconomicsRow = {
      ...happyRow,
      fixed_monthly_costs: { truckNote: 2000, insurance: 1500, permits: 150 }, // subscriptions missing
    };
    expect(() => economicsRowToTruckEconomics(row)).toThrow(/subscriptions/i);
  });

  test('non-numeric jsonb value throws a descriptive error', () => {
    const row: TruckEconomicsRow = {
      ...happyRow,
      fixed_monthly_costs: { truckNote: 'not-a-number', insurance: 1500, permits: 150, subscriptions: 150 },
    };
    expect(() => economicsRowToTruckEconomics(row)).toThrow(/truckNote/i);
  });

  test('null fixed_monthly_costs throws a descriptive error', () => {
    const row = { ...happyRow, fixed_monthly_costs: null } as unknown as TruckEconomicsRow;
    expect(() => economicsRowToTruckEconomics(row)).toThrow(/fixed_monthly_costs/i);
  });

  test('NaN-producing numeric column throws a descriptive error', () => {
    const row: TruckEconomicsRow = { ...happyRow, avg_mpg: 'garbage' };
    expect(() => economicsRowToTruckEconomics(row)).toThrow(/avg_mpg/i);
  });
});

describe('loadRowToLoadInput', () => {
  test('happy path maps snake_case row to LoadInput', () => {
    const row: LoadRow = { rate: 1400, loaded_miles: 500, deadhead_miles: 80, tolls: 42.5 };
    expect(loadRowToLoadInput(row)).toEqual({
      rate: 1400,
      loadedMiles: 500,
      deadheadMiles: 80,
      tolls: 42.5,
    });
  });

  test('coerces string numerics', () => {
    const row: LoadRow = { rate: '1400', loaded_miles: '500', deadhead_miles: '80', tolls: '42.5' };
    expect(loadRowToLoadInput(row)).toEqual({
      rate: 1400,
      loadedMiles: 500,
      deadheadMiles: 80,
      tolls: 42.5,
    });
  });

  test('tolls defaults to 0 when null/undefined', () => {
    const row: LoadRow = { rate: 1400, loaded_miles: 500, deadhead_miles: 80, tolls: null };
    expect(loadRowToLoadInput(row).tolls).toBe(0);

    const rowNoTolls: LoadRow = { rate: 1400, loaded_miles: 500, deadhead_miles: 80 };
    expect(loadRowToLoadInput(rowNoTolls).tolls).toBe(0);
  });

  test('NaN-producing rate throws a descriptive error', () => {
    const row: LoadRow = { rate: 'garbage', loaded_miles: 500, deadhead_miles: 80 };
    expect(() => loadRowToLoadInput(row)).toThrow(/rate/i);
  });
});

describe('rowsToReserveInputs', () => {
  test('happy path maps load rows and maintenance rows', () => {
    const loadRows: ReserveLoadRow[] = [
      { status: 'completed', loaded_miles: 500, deadhead_miles: 80 },
      { status: 'quoted', loaded_miles: 300, deadhead_miles: 0 },
    ];
    const maintenanceRows: MaintenanceRow[] = [
      { cost: 100, paid_from_reserve: true },
      { cost: 999, paid_from_reserve: false },
    ];

    const { loads, repairs } = rowsToReserveInputs(loadRows, maintenanceRows);
    expect(loads).toEqual([
      { status: 'completed', loadedMiles: 500, deadheadMiles: 80 },
      { status: 'quoted', loadedMiles: 300, deadheadMiles: 0 },
    ]);
    expect(repairs).toEqual([
      { cost: 100, paidFromReserve: true },
      { cost: 999, paidFromReserve: false },
    ]);
  });

  test('coerces string numerics in both loads and repairs', () => {
    const loadRows: ReserveLoadRow[] = [
      { status: 'completed', loaded_miles: '500', deadhead_miles: '80' },
    ];
    const maintenanceRows: MaintenanceRow[] = [{ cost: '100', paid_from_reserve: true }];

    const { loads, repairs } = rowsToReserveInputs(loadRows, maintenanceRows);
    expect(loads[0]).toEqual({ status: 'completed', loadedMiles: 500, deadheadMiles: 80 });
    expect(repairs[0]).toEqual({ cost: 100, paidFromReserve: true });
  });

  test('empty rows yield empty arrays', () => {
    expect(rowsToReserveInputs([], [])).toEqual({ loads: [], repairs: [] });
  });

  test('NaN-producing load miles throws a descriptive error', () => {
    const loadRows: ReserveLoadRow[] = [
      { status: 'completed', loaded_miles: 'garbage', deadhead_miles: 80 },
    ];
    expect(() => rowsToReserveInputs(loadRows, [])).toThrow(/loaded_miles/i);
  });

  test('NaN-producing maintenance cost throws a descriptive error', () => {
    const maintenanceRows: MaintenanceRow[] = [{ cost: 'garbage', paid_from_reserve: true }];
    expect(() => rowsToReserveInputs([], maintenanceRows)).toThrow(/cost/i);
  });

  test('invalid status value throws a descriptive error (Task 5 carry-over: unchecked cast)', () => {
    const loadRows: ReserveLoadRow[] = [{ status: 'bogus', loaded_miles: 100, deadhead_miles: 0 }];
    expect(() => rowsToReserveInputs(loadRows, [])).toThrow(/status/i);
  });

  test('every valid LoadStatus passes through unchanged', () => {
    const loadRows: ReserveLoadRow[] = (['quoted', 'accepted', 'completed', 'passed'] as const).map((status) => ({
      status,
      loaded_miles: 100,
      deadhead_miles: 0,
    }));
    const { loads } = rowsToReserveInputs(loadRows, []);
    expect(loads.map((l) => l.status)).toEqual(['quoted', 'accepted', 'completed', 'passed']);
  });
});
