import type { ModelName } from '../schema';
import { CORE, type ModelDef } from './builders';
import { LIBRARY } from './library';

/** Every name in the schema must have a builder, and the other way round: the compiler checks it. */
export const BUILDERS: Record<string, (symbol?: string) => ModelDef> = { ...CORE, ...LIBRARY } satisfies Record<ModelName, (symbol?: string) => ModelDef>;
