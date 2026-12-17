import { calendar, calendar_v3 } from '@googleapis/calendar';
import { fetchUserByNameTag } from './db-access/user';
import { CalendarResult } from '../models/misc/CalendarResult';
import { fetchFirstBookingIdByCalendarEventId } from './db-access/booking';
import { GaxiosResponseWithHTTP2 } from 'googleapis-common';
import { UserObjectionModel } from '../models/objection-models';
import { getGlobalSetting } from './utils';
import { fetchSettings } from './db-access/setting';
import { getNameTagsFromEventName } from './calendarEventNameUtils';

const getUserByTag = async (tag: string): Promise<Partial<UserObjectionModel>> => {
    const user = await fetchUserByNameTag(tag);

    if (!user) {
        return { nameTag: tag };
    }

    return user;
};

const getUsersFromEventName = async (
    name: string,
    nameTagBlackList: string[],
): Promise<Partial<UserObjectionModel>[]> => {
    const nameTags = getNameTagsFromEventName(name ?? '');
    const users = await Promise.all(nameTags.map(getUserByTag));

    return users.filter((x) => !nameTagBlackList.includes(x.nameTag ?? ''));
};

const mapCalendarEvent = async (
    event: calendar_v3.Schema$Event,
    nameTagBlackList: string[],
): Promise<CalendarResult> => {
    return {
        id: event.id as string,
        name: event.summary ?? undefined,
        description: event.description ?? undefined,
        link: event.htmlLink ?? undefined,
        location: event.location ?? undefined,
        creator: event.creator?.displayName ?? event.creator?.email ?? undefined,
        start: event.start?.dateTime ?? event.start?.date ?? undefined,
        end: event.end?.dateTime ?? event.start?.date ?? undefined,
        existingBookingId: await fetchFirstBookingIdByCalendarEventId(event.id as string),
        workingUsers: await getUsersFromEventName(event.summary ?? '', nameTagBlackList),
    };
};

const mapCalendarResponse = (
    res: GaxiosResponseWithHTTP2<calendar_v3.Schema$Events>,
    nameTagBlackList: string[],
): Promise<CalendarResult[] | null> => {
    if (!res.data.items) {
        return Promise.resolve(null);
    }

    return Promise.all(res.data.items.filter((x) => x.id).map((x) => mapCalendarEvent(x, nameTagBlackList)));
};

const getNameTagBlacklist = async () => {
    const globalSettings = await fetchSettings();
    const nameTagBlackList: string[] = JSON.parse(
        getGlobalSetting('googleCalendar.nameTagBlackList', globalSettings, '[]'),
    );
    return nameTagBlackList;
};

const calendarClient = calendar({
    version: 'v3',
    auth: process.env.CALENDAR_API_KEY,
});

export const getCalendarEvent = async (calendarEventId: string) => {
    const nameTagBlackList: string[] = await getNameTagBlacklist();

    return calendarClient.events
        .get({
            calendarId: process.env.CALENDAR_ID,
            eventId: calendarEventId,
        })
        .then((result) => mapCalendarEvent(result.data, nameTagBlackList));
};

export const getCalendarEvents = async () => {
    const nameTagBlackList: string[] = await getNameTagBlacklist();

    return calendarClient.events
        .list({
            calendarId: process.env.CALENDAR_ID,
            timeMin: new Date().toISOString(),
            maxResults: 135,
            singleEvents: true,
            orderBy: 'startTime',
        })
        .then((x) => mapCalendarResponse(x, nameTagBlackList));
};

export const getCalendarEventsPast = async () => {
    const nameTagBlackList: string[] = await getNameTagBlacklist();

    const timeMin = new Date(new Date().getTime() - 1000 * 60 * 60 * 24 * 30); // 30 days

    const items: calendar_v3.Schema$Event[] = [];
    let pageToken: string | undefined;
    let lastRes;

    do {
        lastRes = await calendarClient.events.list({
            calendarId: process.env.CALENDAR_ID,
            timeMin: timeMin.toISOString(),
            timeMax: new Date().toISOString(),
            maxResults: 2500, // API max per page
            singleEvents: true,
            orderBy: 'startTime',
            pageToken,
        });
        items.push(...(lastRes.data.items ?? []));
        pageToken = lastRes.data.nextPageToken ?? undefined;
    } while (pageToken);

    const latestFirst = items.slice(-135).reverse();

    return mapCalendarResponse({ ...lastRes, data: { ...lastRes.data, items: latestFirst } }, nameTagBlackList);
};
