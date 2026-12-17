import { SettingObjectionModel } from '../../models/objection-models/SettingObjectionModel';
import { ensureDatabaseIsInitialized } from '../database';
import { removeIdAndDates, withCreatedDate, withUpdatedDate } from './utils';
import { setAppTimeZoneFromSettings } from '../datetimeUtils';

// The app time zone is stored in the settings. It is refreshed every time the settings are fetched,
// and ensureAppTimeZoneIsLoaded is called by the API handler wrappers so that it is never too stale.
let appTimeZoneLoadedAt = 0;
const appTimeZoneMaxAgeMs = 60 * 1000;

export const ensureAppTimeZoneIsLoaded = async (): Promise<void> => {
    if (Date.now() - appTimeZoneLoadedAt < appTimeZoneMaxAgeMs) {
        return;
    }

    await fetchSettings();
};

export const fetchGmailTokenSetting = async (): Promise<SettingObjectionModel | undefined> => {
    ensureDatabaseIsInitialized();
    return SettingObjectionModel.query().where('key', 'email.gmailRefreshToken').first();
};

export const fetchSettings = async (): Promise<SettingObjectionModel[]> => {
    ensureDatabaseIsInitialized();
    const settings = await SettingObjectionModel.query().whereNot('key', 'email.gmailRefreshToken');

    setAppTimeZoneFromSettings(settings);
    appTimeZoneLoadedAt = Date.now();

    return settings;
};

export const updateSetting = async (id: number, setting: SettingObjectionModel): Promise<SettingObjectionModel> => {
    ensureDatabaseIsInitialized();
    appTimeZoneLoadedAt = 0; // Reload the time zone on the next request

    return SettingObjectionModel.query().patchAndFetchById(id, withUpdatedDate(removeIdAndDates(setting)));
};

export const insertSetting = async (setting: SettingObjectionModel): Promise<SettingObjectionModel> => {
    ensureDatabaseIsInitialized();
    appTimeZoneLoadedAt = 0; // Reload the time zone on the next request

    return SettingObjectionModel.query().insert(withCreatedDate(removeIdAndDates(setting)));
};

export const upsertSetting = async (key: string, value: string): Promise<SettingObjectionModel> => {
    ensureDatabaseIsInitialized();
    appTimeZoneLoadedAt = 0; // Reload the time zone on the next request

    const existing = await SettingObjectionModel.query().where('key', key).first();

    if (existing) {
        return SettingObjectionModel.query().patchAndFetchById(
            existing.$id() as number,
            withUpdatedDate({ value } as SettingObjectionModel),
        );
    }

    return SettingObjectionModel.query().insert(withCreatedDate({ key, value, note: '' } as SettingObjectionModel));
};

export const deleteSetting = async (id: number): Promise<boolean> => {
    ensureDatabaseIsInitialized();
    appTimeZoneLoadedAt = 0; // Reload the time zone on the next request

    return SettingObjectionModel.query()
        .deleteById(id)
        .then((res) => res > 0);
};

export const validateSettingObjectionModel = (setting: SettingObjectionModel): boolean => {
    if (!setting) return false;
    if (!setting.key) return false;
    if (!setting.value) return false;

    return true;
};
