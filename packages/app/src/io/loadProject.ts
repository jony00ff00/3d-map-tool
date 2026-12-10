import { validateProject } from '@3dmt/core';
import type { Project } from '@3dmt/core';
import swiss from '../../../../examples/sample-project.json';
import fiji from '../../../../examples/fiji-project.json';

const SAMPLES: Record<string, unknown> = { sample: swiss, swiss, fiji };

/** Loads a project from a URL, or a bundled sample by name ("sample"/"swiss", "fiji"). */
export async function loadProject(ref: string): Promise<Project> {
  const bundled = SAMPLES[ref];
  if (bundled) return validateProject(structuredClone(bundled));
  const res = await fetch(ref);
  if (!res.ok) throw new Error(`could not load project ${ref} (${res.status})`);
  return validateProject(await res.json());
}
