import React from 'react';
import useSwr from 'swr';
import { useRouter } from 'next/router';
import { TextLoadingPage } from '../../../../../components/layout/LoadingPageSkeleton';
import { useUserWithDefaultAccessAndWithSettings } from '../../../../../lib/useUser';
import { KeyValue } from '../../../../../models/interfaces/KeyValue';
import { CurrentUserInfo } from '../../../../../models/misc/CurrentUserInfo';
import { ErrorPage } from '../../../../../components/layout/ErrorPage';
import { bookingFetcher, equipmentListFetcher } from '../../../../../lib/fetchers';
import { toBookingViewModel } from '../../../../../lib/datetimeUtils';
import Layout from '../../../../../components/layout/Layout';
import Header from '../../../../../components/layout/Header';
import { TableConfiguration, TableDisplay } from '../../../../../components/TableDisplay';
import { EquipmentList, EquipmentListEntry } from '../../../../../models/interfaces/EquipmentList';
import { Button, Dropdown, DropdownButton, Form, InputGroup } from 'react-bootstrap';
import Link from 'next/link';
import { faListCheck, faMinus, faPlus } from '@fortawesome/free-solid-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { getPackingUpdates, saveListEntryApiCall } from '../../../../../lib/equipmentListUtils';
import { groupBy } from '../../../../../lib/utils';
import { useNotifications } from '../../../../../lib/useNotifications';
import { faCheckSquare } from '@fortawesome/free-regular-svg-icons';
import { Role } from '../../../../../models/enums/Role';
import { Status } from '../../../../../models/enums/Status';

// A row on the packing list: all entries with the same equipment, wherever they are in the list, with their units added
// up.
type PackingListRow = EquipmentListEntry & { entries: EquipmentListEntry[]; isPacked: boolean };

// eslint-disable-next-line react-hooks/rules-of-hooks
export const getServerSideProps = useUserWithDefaultAccessAndWithSettings();
type Props = { user: CurrentUserInfo; globalSettings: KeyValue[] };

const BookingPage: React.FC<Props> = ({ user: currentUser, globalSettings }: Props) => {
    const { showSaveSuccessNotification, showSaveFailedNotification } = useNotifications();

    const router = useRouter();
    const { data: bookingData, error: bookingError } = useSwr('/api/bookings/' + router.query.id, bookingFetcher);
    const {
        data: list,
        error: listError,
        mutate: mutateList,
    } = useSwr('/api/bookings/' + router.query.id + '/equipmentLists/' + router.query.listId, equipmentListFetcher, {
        refreshInterval: 10000,
    });

    if (bookingError || listError) {
        return (
            <ErrorPage
                errorMessage={(bookingError ?? listError).message}
                fixedWidth={true}
                currentUser={currentUser}
                globalSettings={globalSettings}
            />
        );
    }

    if (!bookingData || !list) {
        return (
            <TextLoadingPage
                fixedWidth={true}
                currentUser={currentUser}
                globalSettings={globalSettings}
            ></TextLoadingPage>
        );
    }

    const booking = toBookingViewModel(bookingData);
    const allListEntries = [...list.listEntries, ...list.listHeadings.flatMap((x) => x.listEntries ?? [])];
    const readonly = currentUser.role === Role.READONLY || booking.status === Status.DONE;

    const packingListRows: PackingListRow[] = Object.values(
        groupBy(allListEntries, (x) => (x.equipmentId ? 'equipment-' + x.equipmentId : 'entry-' + x.id)),
    ).map((entries) => {
        const numberOfUnits = entries.reduce((sum, x) => sum + x.numberOfUnits, 0);
        const numberOfUnitsPacked = entries.reduce(
            (sum, x) => sum + Math.min(x.numberOfUnitsPacked, x.numberOfUnits),
            0,
        );
        return {
            ...entries[0],
            numberOfUnits,
            numberOfUnitsPacked,
            isPacked: numberOfUnitsPacked >= numberOfUnits,
            entries,
        };
    });

    // Saves packing changes to entries. The list is updated right away so the controls respond while the changes are
    // saved.
    const savePackingUpdates = (updates: Pick<EquipmentListEntry, 'id' | 'numberOfUnitsPacked'>[]) => {
        if (readonly || updates.length === 0) {
            return;
        }

        const updateEntry = (x: EquipmentListEntry) => {
            const update = updates.find((u) => u.id === x.id);
            return update ? { ...x, ...update } : x;
        };
        const updatedList: EquipmentList = {
            ...list,
            listEntries: list.listEntries.map(updateEntry),
            listHeadings: list.listHeadings.map((heading) => ({
                ...heading,
                listEntries: heading.listEntries?.map(updateEntry),
            })),
        };
        mutateList(updatedList, false);

        Promise.all(updates.map((update) => saveListEntryApiCall(update, booking.id)))
            .then(() => {
                showSaveSuccessNotification('Listan');
                mutateList();
            })
            .catch((error: Error) => {
                console.error(error);
                showSaveFailedNotification('Listan');
                mutateList();
            });
    };

    const markAllAsPacked = () =>
        savePackingUpdates(allListEntries.map((x) => ({ id: x.id, numberOfUnitsPacked: x.numberOfUnits })));

    // The page itself
    //
    const pageTitle = list?.name;
    const breadcrumbs = [
        { link: '/bookings', displayName: 'Bokningar' },
        { link: '/bookings/' + booking.id, displayName: booking.name },
        { link: '/bookings/' + booking.id, displayName: pageTitle },
    ];

    const checkmarkDisplayFn = (row: PackingListRow) => (
        <div className="text-center">
            <input
                type="checkbox"
                checked={row.isPacked}
                ref={(element) => {
                    if (element) {
                        element.indeterminate = !row.isPacked && row.numberOfUnitsPacked > 0;
                    }
                }}
                disabled={readonly}
                // Checking packs every unit, unchecking unpacks every unit.
                onChange={() =>
                    savePackingUpdates(getPackingUpdates(row.entries, row.isPacked ? 0 : row.numberOfUnits))
                }
            />
        </div>
    );

    const EquipmentEntryNameDisplayFn = (row: PackingListRow) => (
        <div onClick={() => savePackingUpdates(getPackingUpdates(row.entries, row.isPacked ? 0 : row.numberOfUnits))}>
            {row.name}
            <div className="text-muted mb-0">{row.description}</div>
        </div>
    );

    const tableSettings: TableConfiguration<PackingListRow> = {
        entityTypeDisplayName: '',
        defaultSortPropertyName: 'location',
        defaultSortAscending: true,
        hideTableFilter: true,
        hideTableCountControls: true,
        columns: [
            {
                key: 'checkmark',
                displayName: '',
                getValue: () => '',
                getContentOverride: checkmarkDisplayFn,
                columnWidth: 60,
                disableSort: true,
            },
            {
                key: 'count',
                displayName: 'Antal',
                getValue: (entry: EquipmentListEntry) => entry.numberOfUnits ?? '-',
                // How many units are packed, e.g. 3 / 5 st. Units of a row are packed one by one or all at once when
                // typed. The input is recreated when the saved count changes, so it always starts from that count.
                getContentOverride: (row: PackingListRow) =>
                    row.numberOfUnits < 1 ? (
                        row.numberOfUnits + ' st'
                    ) : (
                        <InputGroup size="sm" className="flex-nowrap justify-content-center">
                            <Button
                                variant={readonly || row.numberOfUnitsPacked <= 0 ? 'outline-secondary' : 'secondary'}
                                disabled={readonly || row.numberOfUnitsPacked <= 0}
                                onClick={() =>
                                    savePackingUpdates(getPackingUpdates(row.entries, row.numberOfUnitsPacked - 1))
                                }
                                aria-label="En färre packad"
                            >
                                <FontAwesomeIcon icon={faMinus} />
                            </Button>
                            <Form.Control
                                key={row.numberOfUnitsPacked}
                                type="text"
                                inputMode="numeric"
                                className="text-center"
                                style={{ maxWidth: '3.5em' }}
                                defaultValue={row.numberOfUnitsPacked}
                                disabled={readonly}
                                onFocus={(e) => e.target.select()}
                                onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
                                onBlur={(e) => {
                                    const typed = parseInt(e.target.value);
                                    const value = isNaN(typed)
                                        ? row.numberOfUnitsPacked
                                        : Math.max(0, Math.min(row.numberOfUnits, typed));
                                    e.target.value = value.toString();
                                    savePackingUpdates(getPackingUpdates(row.entries, value));
                                }}
                                aria-label="Antal packade"
                            />
                            <InputGroup.Text>/&nbsp;{row.numberOfUnits}&nbsp;st</InputGroup.Text>
                            <Button
                                variant={
                                    readonly || row.numberOfUnitsPacked >= row.numberOfUnits
                                        ? 'outline-secondary'
                                        : 'secondary'
                                }
                                disabled={readonly || row.numberOfUnitsPacked >= row.numberOfUnits}
                                onClick={() =>
                                    savePackingUpdates(getPackingUpdates(row.entries, row.numberOfUnitsPacked + 1))
                                }
                                aria-label="En till packad"
                            >
                                <FontAwesomeIcon icon={faPlus} />
                            </Button>
                        </InputGroup>
                    ),
                getHeadingValue: (entry: EquipmentListEntry) =>
                    entry.numberOfUnits === null ? '-' : entry.numberOfUnits + ' st',
                textAlignment: 'center',
                columnWidth: 180,
                disableSort: true,
            },
            {
                key: 'name',
                displayName: 'Utrustning',
                getValue: (entry: EquipmentListEntry) => entry.name + ' ' + entry.description,
                getHeadingValue: (entry: EquipmentListEntry) => entry.name.charAt(0),
                getContentOverride: EquipmentEntryNameDisplayFn,
                disableSort: true,
            },
            {
                key: 'location',
                displayName: 'Plats',
                getValue: (entry: EquipmentListEntry) => entry.equipment?.equipmentLocation?.name ?? 'Okänd plats',
                getHeadingValue: (entry: EquipmentListEntry) =>
                    entry.equipment?.equipmentLocation?.name ?? 'Okänd plats',
                cellHideSize: 'xl',
                columnWidth: 200,
                disableSort: true,
            },
        ],
    };

    return (
        <Layout title={pageTitle} fixedWidth={true} currentUser={currentUser} globalSettings={globalSettings}>
            <Header title={pageTitle} breadcrumbs={breadcrumbs}>
                <Button variant="secondary" onClick={() => markAllAsPacked()} disabled={readonly}>
                    <FontAwesomeIcon icon={faCheckSquare} className="me-1" /> Markera alla som packade
                </Button>
                <DropdownButton
                    id="other-lists-dropdown-button"
                    variant="secondary"
                    title="Välj lista"
                    className="d-inline-block"
                >
                    {booking.equipmentLists?.map((l) => (
                        <Link href={`/bookings/${booking.id}/equipmentList/${l.id}`} key={l.id} passHref>
                            <Dropdown.Item href={`/bookings/${booking.id}/equipmentList/${l.id}`}>
                                <FontAwesomeIcon icon={faListCheck} className="me-1 fa-fw" /> {l.name}
                            </Dropdown.Item>
                        </Link>
                    ))}
                </DropdownButton>
            </Header>
            <TableDisplay entities={packingListRows} configuration={{ ...tableSettings }} />
        </Layout>
    );
};

export default BookingPage;
