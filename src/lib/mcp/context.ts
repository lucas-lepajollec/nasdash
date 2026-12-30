import type { User } from '@/lib/auth';
import type { DashboardConfig } from '@/lib/types';
import type { McpAccess } from './areas';

/** Who asks, and what NasDash is at that moment. */
export interface ToolContext { access: McpAccess; user: User; config: DashboardConfig; connected: ReadonlySet<string> }
export type Property = { type: 'string' | 'integer' | 'boolean' | 'object' | 'array'; description: string; enum?: readonly string[]; minimum?: number; maximum?: number };
export interface ToolSchema { type: 'object'; properties: Record<string, Property>; required?: readonly string[]; additionalProperties: false }
export type Arguments = Record<string, unknown>;
