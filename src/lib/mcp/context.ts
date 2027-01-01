import type { User } from '@/lib/auth';
import type { DashboardConfig } from '@/lib/types';
import type { McpAccess } from './areas';

/** Who asks, and what NasDash is at that moment. */
export interface ToolContext { access: McpAccess; user: User; config: DashboardConfig; connected: ReadonlySet<string>; /** NasDash's address as the caller wrote it, for what it is told to run. */ address: string }
export type Property = { type: 'string' | 'integer' | 'boolean' | 'object' | 'array'; description: string; enum?: readonly string[]; /** What a list holds: some applications refuse a list that does not say. */ items?: Record<string, unknown>; /** 300 characters unless it says so. */ maxLength?: number; minimum?: number; maximum?: number };
export interface ToolSchema { type: 'object'; properties: Record<string, Property>; required?: readonly string[]; additionalProperties: false }
export type Arguments = Record<string, unknown>;
