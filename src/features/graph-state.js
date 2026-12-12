import { today, addMonths, monthEnd, normalizeDate } from '../domain/dates.js';

export const PERIODS = [{ value: 'ytd', label: '今年' }, { value: '1', label: '1年' }, { value: '3', label: '3年' }, { value: '5', label: '5年' }, { value: '10', label: '10年' }, { value: 'all', label: '全期間' }];

/** @typedef {{kind:'relative'|'year'|'range', years:string, year:number, start:string, end:string}} Period */
/** @typedef {{period:Period, granularity:'monthly'|'daily', month:string, mode:'total'|'stacked'|'difference', maDays:number, extraction:string, compareYear:boolean, grid:boolean, advanced:boolean, summary:boolean, summaryMode:'monthly'|'yearly'}} GraphState */

/** @returns {GraphState} */
export function createGraphState(now = new Date()) {
    const end = today(now);
    return {
        period: { kind: 'relative', years: '10', year: now.getFullYear(), start: addMonths(end, -12), end },
        granularity: 'monthly', month: end.slice(0, 7), mode: 'total', maDays: 0,
        extraction: String(now.getDate()), compareYear: false, grid: false, advanced: false, summary: false, summaryMode: 'monthly'
    };
}

export function resolveRange(state, now = new Date()) {
    const current = today(now);
    let start, end;
    if (state.granularity === 'daily') { start = `${state.month}-01`; end = monthEnd(state.month); }
    else if (state.period.kind === 'year') { start = `${state.period.year}-01-01`; end = `${state.period.year}-12-31`; }
    else if (state.period.kind === 'range') { ({ start, end } = state.period); }
    else if (state.period.years === 'ytd') { start = `${current.slice(0, 4)}-01-01`; end = current; }
    else {
        // Preserve the existing "all" limit of 20 years.
        start = addMonths(current, -(state.period.years === 'all' ? 20 : Number(state.period.years)) * 12);
        end = current;
    }
    if (!normalizeDate(start) || !normalizeDate(end) || start > end || start > current) throw new RangeError('開始日・終了日を確認してください');
    return { start, end: end > current ? current : end };
}

export function canCompareYear({ mode, granularity, period }) {
    return mode === 'total' && (granularity === 'daily' || period.kind === 'year'
        || (period.kind === 'relative' && period.years === '1'));
}

export function reduceGraphState(state, action) {
    const next = updateGraphState(state, action);
    return next.compareYear && !canCompareYear(next) ? { ...next, compareYear: false } : next;
}

function updateGraphState(state, action) {
    switch (action.type) {
        case 'period': return { ...state, granularity: 'monthly', period: { ...state.period, kind: 'relative', years: action.value } };
        case 'periodKind': return { ...state, period: { ...state.period, kind: action.value } };
        case 'year': return { ...state, period: { ...state.period, year: Number(action.value) } };
        case 'start': case 'end': return { ...state, period: { ...state.period, [action.type]: action.value } };
        case 'granularity': return { ...state, granularity: action.value };
        case 'month': return { ...state, month: action.value, granularity: 'daily' };
        case 'mode': return { ...state, mode: action.value, maDays: action.value === 'difference' ? 0 : state.maDays };
        case 'ma': return { ...state, maDays: Number(action.value), mode: Number(action.value) && state.mode === 'difference' ? 'total' : state.mode };
        case 'extraction': return { ...state, extraction: action.value };
        case 'compareYear': return { ...state, compareYear: action.value };
        case 'grid': return { ...state, grid: action.value };
        case 'advanced': return { ...state, advanced: !state.advanced };
        case 'summary': return { ...state, summary: !state.summary };
        case 'summaryMode': return { ...state, summaryMode: action.value };
        default: return state;
    }
}
