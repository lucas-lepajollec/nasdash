import type { ReactNode } from 'react';
import { Eye, Hand, MessageCircle, Zap } from 'lucide-react';
import type { McpProfile } from '@/lib/mcp/areas';

/** The choices for an assistant, from the least to the most. */
export const PROFILE_ICONS: Record<McpProfile, ReactNode> = { talk: <MessageCircle />, look: <Eye />, ask: <Hand />, act: <Zap /> };
