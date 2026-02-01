import { RRule, Weekday } from 'rrule';
import { format, getDate, getDay } from 'date-fns';
import { es } from 'date-fns/locale';

// Map JS day numbers (0=Sun) to RRule weekday constants
const WEEKDAY_MAP: Record<number, Weekday> = {
  0: RRule.SU,
  1: RRule.MO,
  2: RRule.TU,
  3: RRule.WE,
  4: RRule.TH,
  5: RRule.FR,
  6: RRule.SA,
};

// Day names in Spanish
const DAY_NAMES_ES: Record<number, string> = {
  0: 'domingo',
  1: 'lunes',
  2: 'martes',
  3: 'miércoles',
  4: 'jueves',
  5: 'viernes',
  6: 'sábado',
};

export type RecurrencePreset =
  | 'none'
  | 'daily'
  | 'weekdays'
  | 'weekly'
  | 'monthly'
  | 'yearly'
  | 'custom';

export interface RecurrenceConfig {
  preset: RecurrencePreset;
  rrule: string | null;
  displayText: string;
}

/**
 * Get the ordinal suffix for a number (1st, 2nd, 3rd, etc.)
 */
function getOrdinal(n: number): string {
  if (n === 1) return 'primer';
  if (n === 2) return 'segundo';
  if (n === 3) return 'tercer';
  if (n === 4) return 'cuarto';
  if (n === 5) return 'quinto';
  return `${n}º`;
}

/**
 * Get the week number of the month (1st, 2nd, 3rd, 4th, or last)
 */
function getWeekOfMonth(date: Date): number {
  const dayOfMonth = getDate(date);
  return Math.ceil(dayOfMonth / 7);
}

/**
 * Generate recurrence presets based on a given date
 */
export function getRecurrencePresets(date: Date): Array<{
  value: RecurrencePreset;
  label: string;
  rrule: string | null;
}> {
  const dayOfWeek = getDay(date);
  const dayName = DAY_NAMES_ES[dayOfWeek];
  const dayOfMonth = getDate(date);
  const weekOfMonth = getWeekOfMonth(date);
  const weekday = WEEKDAY_MAP[dayOfWeek];

  return [
    {
      value: 'none',
      label: 'No se repite',
      rrule: null,
    },
    {
      value: 'daily',
      label: 'Diariamente',
      rrule: 'FREQ=DAILY',
    },
    {
      value: 'weekdays',
      label: 'Días laborables (lun-vie)',
      rrule: 'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR',
    },
    {
      value: 'weekly',
      label: `Semanalmente el ${dayName}`,
      rrule: `FREQ=WEEKLY;BYDAY=${weekday.toString()}`,
    },
    {
      value: 'monthly',
      label: `Mensualmente el ${getOrdinal(weekOfMonth)} ${dayName}`,
      rrule: `FREQ=MONTHLY;BYDAY=${weekOfMonth}${weekday.toString()}`,
    },
    {
      value: 'yearly',
      label: `Anualmente el ${format(date, 'd \'de\' MMMM', { locale: es })}`,
      rrule: `FREQ=YEARLY;BYMONTH=${date.getMonth() + 1};BYMONTHDAY=${dayOfMonth}`,
    },
  ];
}

/**
 * Get display text for an RRULE string
 */
export function getRRuleDisplayText(rruleString: string | null): string {
  if (!rruleString) return 'No se repite';

  try {
    const rule = RRule.fromString(`RRULE:${rruleString}`);
    return rule.toText((id) => {
      // Spanish translations for RRule.toText()
      const translations: Record<string, string> = {
        'every': 'cada',
        'day': 'día',
        'days': 'días',
        'week': 'semana',
        'weeks': 'semanas',
        'month': 'mes',
        'months': 'meses',
        'year': 'año',
        'years': 'años',
        'on': 'el',
        'in': 'en',
        'the': 'el',
        'Monday': 'lunes',
        'Tuesday': 'martes',
        'Wednesday': 'miércoles',
        'Thursday': 'jueves',
        'Friday': 'viernes',
        'Saturday': 'sábado',
        'Sunday': 'domingo',
        'January': 'enero',
        'February': 'febrero',
        'March': 'marzo',
        'April': 'abril',
        'May': 'mayo',
        'June': 'junio',
        'July': 'julio',
        'August': 'agosto',
        'September': 'septiembre',
        'October': 'octubre',
        'November': 'noviembre',
        'December': 'diciembre',
        '1st': 'primer',
        '2nd': 'segundo',
        '3rd': 'tercer',
        '4th': 'cuarto',
        '5th': 'quinto',
        'last': 'último',
        'and': 'y',
        'until': 'hasta',
        'for': 'por',
        'times': 'veces',
        'time': 'vez',
      };
      const key = String(id);
      return translations[key] || key;
    });
  } catch {
    return rruleString;
  }
}

/**
 * Generate occurrences for a recurring task within a date range
 */
export function generateOccurrences(
  rruleString: string,
  dtstart: Date,
  rangeStart: Date,
  rangeEnd: Date
): Date[] {
  try {
    const rule = RRule.fromString(`DTSTART:${format(dtstart, "yyyyMMdd'T'HHmmss")}\nRRULE:${rruleString}`);
    return rule.between(rangeStart, rangeEnd, true);
  } catch {
    return [];
  }
}

/**
 * Parse an RRULE string and return the RRule object
 */
export function parseRRule(rruleString: string, dtstart?: Date): RRule | null {
  try {
    if (dtstart) {
      return RRule.fromString(`DTSTART:${format(dtstart, "yyyyMMdd'T'HHmmss")}\nRRULE:${rruleString}`);
    }
    return RRule.fromString(`RRULE:${rruleString}`);
  } catch {
    return null;
  }
}

/**
 * Build a custom RRULE string
 */
export interface CustomRRuleOptions {
  freq: 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'YEARLY';
  interval?: number;
  byDay?: number[]; // 0=SU, 1=MO, etc.
  byMonthDay?: number;
  bySetPos?: number; // 1=1st, 2=2nd, -1=last
  count?: number;
  until?: Date;
}

export function buildRRule(options: CustomRRuleOptions): string {
  const parts: string[] = [`FREQ=${options.freq}`];

  if (options.interval && options.interval > 1) {
    parts.push(`INTERVAL=${options.interval}`);
  }

  if (options.byDay && options.byDay.length > 0) {
    const days = options.byDay.map((d) => WEEKDAY_MAP[d].toString()).join(',');
    if (options.bySetPos !== undefined) {
      // For "nth weekday of month" patterns
      parts.push(`BYDAY=${options.bySetPos}${days}`);
    } else {
      parts.push(`BYDAY=${days}`);
    }
  }

  if (options.byMonthDay !== undefined) {
    parts.push(`BYMONTHDAY=${options.byMonthDay}`);
  }

  if (options.count !== undefined) {
    parts.push(`COUNT=${options.count}`);
  } else if (options.until) {
    parts.push(`UNTIL=${format(options.until, "yyyyMMdd'T'235959'Z'")}`);
  }

  return parts.join(';');
}
