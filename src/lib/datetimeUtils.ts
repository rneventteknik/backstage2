import { Booking, BookingViewModel } from '../models/interfaces';
import { EquipmentList } from '../models/interfaces/EquipmentList';
import { KeyValue } from '../models/interfaces/KeyValue';
import { uppercaseFirstLetter } from './utils';

// Time zone
//
// All dates and times are displayed, entered and calculated in the time zone stored in the
// system.timeZone setting (an IANA name, e.g. Europe/Stockholm). If the setting is missing or
// invalid, the runtime's local time zone is used (the browser's on the client, the server's on
// the server). The value is global for the whole app, so it is kept in module state: the client
// sets it from the global settings in _app, the server whenever the settings are fetched.
//
export const timeZoneSettingKey = 'system.timeZone';

let appTimeZone: string | undefined = undefined;

export const isValidTimeZone = (timeZone: string | null | undefined): timeZone is string => {
    if (!timeZone) {
        return false;
    }

    try {
        new Intl.DateTimeFormat('en-US', { timeZone });
        return true;
    } catch {
        return false;
    }
};

export const setAppTimeZone = (timeZone: string | null | undefined): void => {
    const trimmed = timeZone?.trim();
    appTimeZone = isValidTimeZone(trimmed) ? trimmed : undefined;
};

export const setAppTimeZoneFromSettings = (settings: KeyValue[] | null | undefined): void =>
    setAppTimeZone(settings?.find((x) => x.key === timeZoneSettingKey)?.value);

export const getAppTimeZone = (): string | undefined => appTimeZone;

const withAppTimeZone = (options: Intl.DateTimeFormatOptions): Intl.DateTimeFormatOptions =>
    appTimeZone ? { ...options, timeZone: appTimeZone } : options;

export interface DateParts {
    year: number;
    month: number; // 1-12
    day: number;
    hour: number;
    minute: number;
    second: number;
    millisecond: number;
}

const partsFormatters = new Map<string, Intl.DateTimeFormat>();
const getPartsFormatter = (timeZone: string) => {
    let formatter = partsFormatters.get(timeZone);
    if (!formatter) {
        formatter = new Intl.DateTimeFormat('en-US', {
            timeZone,
            hourCycle: 'h23',
            year: 'numeric',
            month: 'numeric',
            day: 'numeric',
            hour: 'numeric',
            minute: 'numeric',
            second: 'numeric',
        });
        partsFormatters.set(timeZone, formatter);
    }
    return formatter;
};

// Get the wall clock date and time of a date in the app time zone.
export const getDateParts = (date: Date): DateParts => {
    if (!appTimeZone) {
        return {
            year: date.getFullYear(),
            month: date.getMonth() + 1,
            day: date.getDate(),
            hour: date.getHours(),
            minute: date.getMinutes(),
            second: date.getSeconds(),
            millisecond: date.getMilliseconds(),
        };
    }

    const parts = getPartsFormatter(appTimeZone).formatToParts(date);
    const get = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find((x) => x.type === type)?.value ?? 0);

    return {
        year: get('year'),
        month: get('month'),
        day: get('day'),
        hour: get('hour'),
        minute: get('minute'),
        second: get('second'),
        millisecond: date.getMilliseconds(),
    };
};

// Offset (in ms) of the app time zone from UTC at the given instant.
const getTimeZoneOffset = (timestamp: number): number => {
    const wholeSecond = Math.floor(timestamp / 1000) * 1000;
    const p = getDateParts(new Date(wholeSecond));
    return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - wholeSecond;
};

// Create a date from a wall clock date and time in the app time zone. Out of range values roll
// over, like they do for the Date constructor (e.g. day 32 becomes the next month).
export const fromDateParts = (
    year: number,
    month: number,
    day: number,
    hour = 0,
    minute = 0,
    second = 0,
    millisecond = 0,
): Date => {
    if (!appTimeZone) {
        return new Date(year, month - 1, day, hour, minute, second, millisecond);
    }

    const wallClockAsUtc = Date.UTC(year, month - 1, day, hour, minute, second, millisecond);
    const firstGuess = wallClockAsUtc - getTimeZoneOffset(wallClockAsUtc);
    const correctedOffset = getTimeZoneOffset(firstGuess);

    return new Date(wallClockAsUtc - correctedOffset);
};

// Parse a date or datetime string from a form field (e.g. "2024-05-01", "2024-05-01 14:00" or
// "2024-05-01T14:00") as a wall clock time in the app time zone. Strings with an explicit offset
// (or when no app time zone is set) are parsed by the Date constructor, as before. May return an
// invalid date, just like the Date constructor.
export const parseDatetime = (datetimeString: string | null | undefined): Date => {
    if (!appTimeZone || !datetimeString) {
        return new Date(datetimeString ?? '');
    }

    const match = datetimeString
        .trim()
        .match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3})\d*)?)?)?$/);

    if (!match) {
        return new Date(datetimeString);
    }

    const [, year, month, day, hour, minute, second, fraction] = match;
    return fromDateParts(
        Number(year),
        Number(month),
        Number(day),
        Number(hour ?? 0),
        Number(minute ?? 0),
        Number(second ?? 0),
        Number((fraction ?? '0').padEnd(3, '0')),
    );
};

export const parseDatetimeOrUndefined = (datetimeString: string | null | undefined): Date | undefined => {
    if (!datetimeString) {
        return undefined;
    }

    const datetime = parseDatetime(datetimeString);
    return isNaN(datetime.getTime()) ? undefined : datetime;
};

export const startOfDay = (date: Date): Date => {
    const p = getDateParts(date);
    return fromDateParts(p.year, p.month, p.day);
};

// Monday 00:00 of the week the date is in.
export const startOfWeek = (date: Date): Date => {
    const p = getDateParts(date);
    const weekday = new Date(Date.UTC(p.year, p.month - 1, p.day)).getUTCDay();
    return fromDateParts(p.year, p.month, p.day - ((weekday + 6) % 7));
};

// Date/Time formatters
//
const datetimeFormatOptions: Intl.DateTimeFormatOptions = {
    weekday: 'long',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
};

const dateFormatOptions: Intl.DateTimeFormatOptions = {
    weekday: 'long',
    month: 'numeric',
    day: 'numeric',
};

const weekdayFormatOptions: Intl.DateTimeFormatOptions = {
    weekday: 'short',
};

const timeFormatOptions: Intl.DateTimeFormatOptions = {
    hour: 'numeric',
    minute: 'numeric',
};

const datetimeFormFormatOptions: Intl.DateTimeFormatOptions = {
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
};

const dateFormFormatOptions: Intl.DateTimeFormatOptions = {
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
};

const monthYearFormatOptions: Intl.DateTimeFormatOptions = {
    year: 'numeric',
    month: 'long',
};

const datetimeYearFormatOptions: Intl.DateTimeFormatOptions = {
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
};

export const formatDatetime = (
    date: Date | null | undefined,
    defaultValue = '-',
    locale: 'sv-SE' | 'en-SE' = 'sv-SE',
): string => (date ? date.toLocaleString(locale, withAppTimeZone(datetimeFormatOptions)) : defaultValue);

export const formatDate = (
    date: Date | null | undefined,
    defaultValue = '-',
    locale: 'sv-SE' | 'en-SE' = 'sv-SE',
): string => (date ? date.toLocaleString(locale, withAppTimeZone(dateFormatOptions)) : defaultValue);

export const formatWeekDay = (
    date: Date | null | undefined,
    defaultValue = '-',
    locale: 'sv-SE' | 'en-SE' = 'sv-SE',
): string => (date ? date.toLocaleString(locale, withAppTimeZone(weekdayFormatOptions)) : defaultValue);

export const formatTime = (
    date: Date | null | undefined,
    defaultValue = '-',
    locale: 'sv-SE' | 'en-SE' = 'sv-SE',
): string => (date ? date.toLocaleTimeString(locale, withAppTimeZone(timeFormatOptions)) : defaultValue);

export const formatDatetimeForForm = (
    date: Date | null | undefined,
    defaultValue = '-',
    locale: 'sv-SE' | 'en-SE' = 'sv-SE',
): string => (date ? date.toLocaleString(locale, withAppTimeZone(datetimeFormFormatOptions)) : defaultValue);

export const formatDatetimeForAnalyticsExport = (date: Date | null | undefined): string | null =>
    date ? date.toISOString() : null;

export const formatDateForForm = (
    date: Date | null | undefined,
    defaultValue = '-',
    locale: 'sv-SE' | 'en-SE' = 'sv-SE',
): string => (date ? date.toLocaleString(locale, withAppTimeZone(dateFormFormatOptions)) : defaultValue);

export const formatMonthYear = (
    date: Date | null | undefined,
    defaultValue = '-',
    locale: 'sv-SE' | 'en-SE' = 'sv-SE',
): string =>
    date ? uppercaseFirstLetter(date.toLocaleString(locale, withAppTimeZone(monthYearFormatOptions))) : defaultValue;

export const formatDatetimeWithYear = (
    date: Date | null | undefined,
    defaultValue = '-',
    locale: 'sv-SE' | 'en-SE' = 'sv-SE',
): string => (date ? date.toLocaleString(locale, withAppTimeZone(datetimeYearFormatOptions)) : defaultValue);

// Check if value is a valid date
//
export const validDate = (date: Date | undefined | null): date is Date =>
    !!date && date instanceof Date && !isNaN(date.getTime());

// Convert strings to date
//
export const toDatetimeOrUndefined = (datetimeString: string | null | undefined): Date | undefined => {
    if (!datetimeString) {
        return undefined;
    }

    const datetime = new Date(datetimeString);

    if (isNaN(datetime.getTime())) {
        return undefined;
    }

    return datetime;
};

// JS has no build in way to calculate week number. The calculation is done in UTC on the calendar
// date in the app time zone, so it is not affected by DST.
export const getWeekNumber = (date: Date) => {
    const p = getDateParts(date);
    const temp = new Date(Date.UTC(p.year, p.month - 1, p.day));
    // Thursday in current week decides the year.
    temp.setUTCDate(temp.getUTCDate() + 3 - ((temp.getUTCDay() + 6) % 7));
    // January 4 is always in week 1.
    const week1 = new Date(Date.UTC(temp.getUTCFullYear(), 0, 4));
    // Adjust to Thursday in week 1 and count number of weeks from date to week1.
    return 1 + Math.round(((temp.getTime() - week1.getTime()) / 86400000 - 3 + ((week1.getUTCDay() + 6) % 7)) / 7);
};

// Equipment lists
//
export const getNumberOfDays = (equipmentList: EquipmentList): number => {
    if (equipmentList.numberOfDays !== null && equipmentList.numberOfDays !== undefined) {
        return equipmentList.numberOfDays;
    }

    if (!equipmentList.usageStartDatetime || !equipmentList.usageEndDatetime) {
        return 1;
    }

    return Math.ceil(
        (equipmentList.usageEndDatetime.getTime() - equipmentList.usageStartDatetime.getTime()) / (1000 * 3600 * 24),
    );
};

export const getNumberOfEquipmentOutDays = (equipmentList: EquipmentList): number | null => {
    if (equipmentList.numberOfDays !== null && equipmentList.numberOfDays !== undefined) {
        return equipmentList.numberOfDays;
    }

    const equipmentInDatetime = getEquipmentInDatetime(equipmentList);
    const equipmentOutDatetime = getEquipmentOutDatetime(equipmentList);

    if (!equipmentOutDatetime || !equipmentInDatetime) {
        return null;
    }

    return Math.ceil((equipmentInDatetime.getTime() - equipmentOutDatetime.getTime()) / (1000 * 3600 * 24));
};

export const getEquipmentOutDatetime = (equipmentList?: HasDatetimes): Date | null | undefined => {
    if (!equipmentList) {
        return undefined;
    }

    if (!equipmentList.equipmentOutDatetime) {
        return equipmentList.usageStartDatetime;
    }

    return equipmentList.equipmentOutDatetime;
};

export const getEquipmentInDatetime = (equipmentList: HasDatetimes): Date | null | undefined => {
    if (!equipmentList) {
        return undefined;
    }

    if (!equipmentList.equipmentInDatetime) {
        return equipmentList.usageEndDatetime;
    }

    return equipmentList.equipmentInDatetime;
};

// Booking functions
//

// Note: This function will ignore numberOfDays on the lists, since there is no way of determining which lists overlap in times.
export const getNumberOfBookingDays = (booking: Booking): number | null => {
    const { usageStartDatetime, usageEndDatetime } = getBookingDates(booking);

    if (!usageStartDatetime || !usageEndDatetime) {
        return null;
    }

    return Math.ceil((usageEndDatetime.getTime() - usageStartDatetime.getTime()) / (1000 * 3600 * 24));
};

export const getNumberOfEventHours = (booking: Booking): number | null => {
    if (booking.timeReports && booking.timeReports.length > 0) {
        return booking.timeReports.map((x) => x.billableWorkingHours).reduce((a, b) => a + b, 0);
    }

    return booking.timeEstimates?.map((x) => x.numberOfHours).reduce((a, b) => a + b, 0) ?? 0;
};

const getBookingDates = (booking: Booking) => {
    const usageDatetimes = booking.equipmentLists
        ?.flatMap((x) => [x.usageStartDatetime, x.usageEndDatetime])
        .filter(validDate);

    const outDatetimes = booking.equipmentLists
        ?.flatMap((x) => [getEquipmentOutDatetime(x), getEquipmentInDatetime(x)])
        .filter(validDate);

    const minDateReduceFn = (a: Date, b: Date) => (a < b ? a : b);
    const maxDateReduceFn = (a: Date, b: Date) => (a > b ? a : b);

    const usageStartDatetime =
        usageDatetimes && usageDatetimes.length > 0 ? usageDatetimes.reduce(minDateReduceFn) : undefined;
    const usageEndDatetime =
        usageDatetimes && usageDatetimes.length > 0 ? usageDatetimes.reduce(maxDateReduceFn) : undefined;
    const equipmentOutDatetime =
        outDatetimes && outDatetimes.length > 0 ? outDatetimes.reduce(minDateReduceFn) : undefined;
    const equipmentInDatetime =
        outDatetimes && outDatetimes.length > 0 ? outDatetimes.reduce(maxDateReduceFn) : undefined;

    return {
        usageStartDatetime,
        usageEndDatetime,
        equipmentOutDatetime,
        equipmentInDatetime,
    };
};

export const bookingUsageStartDatetimeSortFn = (a: Booking, b: Booking) => {
    const aDates = getBookingDates(a);
    const bDates = getBookingDates(b);

    return aDates.usageStartDatetime && bDates.usageStartDatetime
        ? aDates.usageStartDatetime.getTime() - bDates.usageStartDatetime.getTime()
        : 0;
};

// Misc helper functions
//
export const addDays = <T extends Date | undefined>(date: T, days: number) => {
    if (!date) {
        return date;
    }
    const p = getDateParts(date);
    return fromDateParts(p.year, p.month, p.day + days, p.hour, p.minute, p.second, p.millisecond);
};

export const addHours = <T extends Date | undefined>(date: T, hours: number) => {
    if (!date) {
        return date;
    }
    const p = getDateParts(date);
    return fromDateParts(p.year, p.month, p.day, p.hour + hours, p.minute, p.second, p.millisecond);
};

// Display helper functions
//
export const timeIsMidnight = (datetime?: Date | null) => {
    if (!datetime) {
        return datetime;
    }
    const p = getDateParts(datetime);
    return p.hour == 0 && p.minute == 0;
};

export const hasTimeValues = (booking: Booking) =>
    booking.equipmentLists?.some(
        (list) =>
            (!timeIsMidnight(list.usageStartDatetime) && !!list.usageStartDatetime) ||
            (!timeIsMidnight(list.usageEndDatetime) && !!list.usageEndDatetime) ||
            (!timeIsMidnight(list.equipmentOutDatetime) && !!list.equipmentOutDatetime) ||
            (!timeIsMidnight(list.equipmentInDatetime) && !!list.equipmentInDatetime),
    ) ?? false;

// This function converts a datetime to a display string. Since we want the end-time to be inclusive, we need to remove a day when we do not use times.
export const getDisplayEndDatetime = (endDatetime: Date | null | undefined, hasTimeValues: boolean) => {
    if (!endDatetime) {
        return endDatetime;
    }

    if (hasTimeValues) {
        return endDatetime;
    }

    return addDays(endDatetime, -1);
};

export const getFormattedInterval = (
    start: Date | null | undefined,
    end: Date | null | undefined,
    hasTimeValues: boolean,
    locale: 'sv-SE' | 'en-SE' = 'sv-SE',
) => {
    // We want the interval to break in the proper places when it has to span multiple lines, so we change the spaces within dates to nbsp.
    const nonBreakingSpace = '\xa0';

    if (!hasTimeValues) {
        const formattedStartDate = formatDate(start, '-', locale).replaceAll(' ', nonBreakingSpace);
        const formattedEndDate = formatDate(getDisplayEndDatetime(end, hasTimeValues), '-', locale).replaceAll(
            ' ',
            nonBreakingSpace,
        );

        if (formattedStartDate === formattedEndDate) {
            return formattedStartDate;
        }

        return `${formattedStartDate} - ${formattedEndDate}`;
    }

    if (formatDate(start, '-', locale) === formatDate(end, '-', locale)) {
        return `${formatDate(start, '-', locale).replaceAll(' ', nonBreakingSpace)} ${formatTime(
            start,
            '-',
            locale,
        )} - ${formatTime(end, '-', locale)}`;
    }

    return `${formatDatetime(start, '-', locale).replaceAll(' ', nonBreakingSpace)} - ${formatDatetime(
        end,
        '-',
        locale,
    ).replaceAll(' ', nonBreakingSpace)}`;
};

const getDateDisplayValues = (entity: HasDatetimes, hasTimeValues: boolean, locale: 'sv-SE' | 'en-SE' = 'sv-SE') => {
    return {
        displayEquipmentOutString: hasTimeValues
            ? formatDatetime(getEquipmentOutDatetime(entity), '-', locale)
            : formatDate(getEquipmentOutDatetime(entity), '-', locale),
        displayEquipmentInString: formatDate(
            getDisplayEndDatetime(entity.equipmentInDatetime, hasTimeValues),
            '-',
            locale,
        ),
        displayUsageStartString: hasTimeValues
            ? formatDatetime(entity.usageStartDatetime, '-', locale)
            : formatDate(entity.usageStartDatetime, '-', locale),
        displayUsageEndString: formatDate(getDisplayEndDatetime(entity.usageEndDatetime, hasTimeValues), '-', locale),
        displayUsageInterval: getFormattedInterval(
            entity.usageStartDatetime,
            entity.usageEndDatetime,
            hasTimeValues,
            locale,
        ),
        displayEquipmentOutInterval: getFormattedInterval(
            getEquipmentOutDatetime(entity),
            getEquipmentInDatetime(entity),
            hasTimeValues,
            locale,
        ),
        isoFormattedUsageStartString: formatDatetimeForForm(entity.usageStartDatetime),
        isoFormattedUsageEndString: formatDatetimeForForm(entity.usageEndDatetime),
        monthYearUsageStartString: formatMonthYear(entity.usageStartDatetime),
    };
};

export const getBookingDateDisplayValues = (booking: Booking, locale: 'sv-SE' | 'en-SE' = 'sv-SE') =>
    getDateDisplayValues(getBookingDates(booking), hasTimeValues(booking), locale);
export const getEquipmentListDateDisplayValues = (
    equipmentList: EquipmentList,
    booking: Booking,
    locale: 'sv-SE' | 'en-SE' = 'sv-SE',
) => getDateDisplayValues(equipmentList, hasTimeValues(booking), locale);

export const toBookingViewModel = (booking: Booking): BookingViewModel => {
    return {
        ...booking,
        ...getBookingDates(booking),
        ...getBookingDateDisplayValues(booking),
    };
};

export const getBookingDateHeadingValue = (booking: BookingViewModel) =>
    booking.usageStartDatetime ? booking.monthYearUsageStartString : 'Saknar datum';

export interface HasDatetimes {
    equipmentOutDatetime?: Date | null;
    equipmentInDatetime?: Date | null;
    usageStartDatetime?: Date | null;
    usageEndDatetime?: Date | null;
}
