import type { AiSummary, Session, SessionEntry, Template } from '../types';

import { enqueueSummary } from './summaryQueue';

export interface RequestSummaryArgs {
    session: Session;
    entries: SessionEntry[];
    template: Template;
}

export async function requestSummary(args: RequestSummaryArgs): Promise<AiSummary> {
    return enqueueSummary(args);
}
