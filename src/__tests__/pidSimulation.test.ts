import { describe, expect, it } from 'vitest';
import {
  generateInitialPidHistory,
  simulatePidTrajectory,
  type PidStepInput,
} from '../lib/pidSimulation';

const BASE_INPUT: PidStepInput = {
  kp: 2.4,
  ki: 0.35,
  kd: 0.8,
  targetTempC: 45,
  loadWatts: 60,
  manualMode: false,
  manualPwm: 50,
  sensorOk: true,
  warningHighC: 70,
  criticalHighC: 85,
};

describe('PID Thermal Plant & Controller Simulation', () => {
  it('converges toward targetTempC under closed-loop PID with stable load', () => {
    const start = generateInitialPidHistory(58, BASE_INPUT, 0);
    const settled = simulatePidTrajectory(start, BASE_INPUT, 60);

    expect(Math.abs(settled.tempC - BASE_INPUT.targetTempC)).toBeLessThan(2.5);
    expect(settled.thresholdState).toBe('Normal');
    expect(settled.history.length).toBeLessThanOrEqual(60);
  });

  it('shows transient thermal rise and fan PWM ramp-up on +40W load step', () => {
    const steady = generateInitialPidHistory(45, BASE_INPUT, 30);
    const burstInput: PidStepInput = { ...BASE_INPUT, loadWatts: 100 };
    const afterBurst = simulatePidTrajectory(steady, burstInput, 8);
    const settledBurst = simulatePidTrajectory(afterBurst, burstInput, 40);

    expect(afterBurst.tempC).toBeGreaterThan(steady.tempC);
    expect(afterBurst.pwmPercent).toBeGreaterThan(steady.pwmPercent);
    expect(settledBurst.pwmPercent).toBeGreaterThan(65);
    expect(settledBurst.tempC).toBeLessThan(55);
  });

  it('causes sustained thermal climb when manualMode=true with low PWM and high load', () => {
    const start = generateInitialPidHistory(42, BASE_INPUT, 5);
    const manualOverheatInput: PidStepInput = {
      ...BASE_INPUT,
      loadWatts: 100,
      manualMode: true,
      manualPwm: 20,
    };
    const result = simulatePidTrajectory(start, manualOverheatInput, 50);

    expect(result.pwmPercent).toBe(20);
    expect(result.tempC).toBeGreaterThan(70);
    expect(['WarningHigh', 'CriticalHigh']).toContain(result.thresholdState);
  });

  it('forces Failsafe 100% PWM protection when sensorOk is false', () => {
    const start = generateInitialPidHistory(40, BASE_INPUT, 5);
    const faultInput: PidStepInput = {
      ...BASE_INPUT,
      sensorOk: false,
    };
    const result = simulatePidTrajectory(start, faultInput, 3);

    expect(result.pwmPercent).toBe(100);
    expect(result.rpm).toBe(12000);
    expect(result.thresholdState).toBe('Failsafe');
  });
});
