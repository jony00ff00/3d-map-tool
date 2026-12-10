import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { validateProject, ProjectValidationError } from './validate';

const sample = () => JSON.parse(readFileSync(new URL('../../../examples/sample-project.json', import.meta.url), 'utf8'));

describe('validateProject', () => {
  it('accepts the sample project', () => {
    expect(validateProject(sample()).vehicles).toHaveLength(2);
  });

  it('lists every problem at once', () => {
    const p = sample();
    p.vehicles[0].waypoints[1].t = p.vehicles[0].waypoints[0].t;
    p.vehicles[0].waypoints[2].lat = 123;
    p.annotations[1].points = p.annotations[1].points.slice(0, 1);
    p.annotations[3].anchor.vehicleId = 'nope';
    try {
      validateProject(p);
      expect.unreachable();
    } catch (e) {
      expect(e).toBeInstanceOf(ProjectValidationError);
      const problems = (e as ProjectValidationError).problems.join('\n');
      expect(problems).toMatch(/waypoint 2: time must be after/);
      expect(problems).toMatch(/waypoint 3: lat must be/);
      expect(problems).toMatch(/line needs at least 2/);
      expect(problems).toMatch(/unknown vehicle "nope"/);
    }
  });

  it('accepts the Fiji sample', () => {
    const fiji = JSON.parse(readFileSync(new URL('../../../examples/fiji-project.json', import.meta.url), 'utf8'));
    expect(validateProject(fiji).vehicles).toHaveLength(2);
  });

  it('rejects more than 3 vehicles', () => {
    const p = sample();
    p.vehicles = [...p.vehicles, ...p.vehicles];
    expect(() => validateProject(p)).toThrow(/at most 3 vehicles/);
  });
});
