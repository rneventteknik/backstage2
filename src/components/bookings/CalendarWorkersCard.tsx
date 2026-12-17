import React, { useState } from 'react';
import {
    Alert,
    Button,
    Card,
    Dropdown,
    DropdownButton,
    DropdownDivider,
    Form,
    ListGroup,
    Modal,
} from 'react-bootstrap';
import useSwr from 'swr';
import { getMemberStatusName, getResponseContentOrError } from '../../lib/utils';
import {
    faAngleDown,
    faAngleUp,
    faCalendar,
    faExclamationCircle,
    faExternalLinkAlt,
    faHashtag,
    faMessage,
    faQuestion,
    faUser,
    faTrash,
} from '@fortawesome/free-solid-svg-icons';
import { faUser as faUserRegular } from '@fortawesome/free-regular-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import TableStyleLink from '../utils/TableStyleLink';
import Skeleton from 'react-loading-skeleton';
import { CalendarResult } from '../../models/misc/CalendarResult';
import { MemberStatus } from '../../models/enums/MemberStatus';
import { useNotifications } from '../../lib/useNotifications';
import { getEventNameWithoutNameTags } from '../../lib/calendarEventNameUtils';
import { getFormattedInterval } from '../../lib/datetimeUtils';

type Props = {
    bookingId: number;
    calendarEventIds: string[];
    onSubmit: (calendarEventIds: string[]) => void;
    readonly?: boolean;
};

const CalendarWorkersCard: React.FC<Props> = ({ bookingId, calendarEventIds, onSubmit, readonly = false }: Props) => {
    const [showContent, setShowContent] = useState(true);
    const [showSelectCalendarEventModal, setShowSelectCalendarEventModal] = useState(false);
    const [listPreviousCalendarEvents, setListPreviousCalendarEvents] = useState<boolean>(false);

    const { showGeneralSuccessMessage, showGeneralDangerMessage } = useNotifications();

    // Send message to booking workers
    //
    const sendMessageToCalendarWorkers = (startSlackChannel: boolean) => {
        const request = {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                bookingId: bookingId,
                startSlackChannel: startSlackChannel,
            }),
        };

        fetch('/api/sendMessage/toBookingWorkers', request)
            .then(getResponseContentOrError)
            .then(() => showGeneralSuccessMessage('Meddelandet skickades'))
            .catch((error) => {
                console.error(error);
                showGeneralDangerMessage('Fel!', 'Meddelandet kunde inte skickas');
            });
    };

    return (
        <>
            <Card className="mb-3">
                <Card.Header className="d-flex">
                    <span className="flex-grow-1 mr-2">Uppskrivna i kalendern</span>
                    <Button className="me-2" variant="" size="sm" onClick={() => setShowContent((x) => !x)}>
                        <FontAwesomeIcon icon={showContent ? faAngleUp : faAngleDown} />
                    </Button>
                    {!readonly ? (
                        <>
                            <DropdownButton
                                id="dropdown-calendar-workers-header"
                                variant="secondary"
                                title="Mer"
                                size="sm"
                            >
                                <Dropdown.Item onClick={() => setShowSelectCalendarEventModal(true)}>
                                    <FontAwesomeIcon icon={faCalendar} className="me-1 fa-fw" /> Koppla fler
                                    kalenderevent
                                </Dropdown.Item>
                                <DropdownDivider />
                                <Dropdown.Item onClick={() => sendMessageToCalendarWorkers(false)}>
                                    <FontAwesomeIcon icon={faMessage} className="me-1 fa-fw" /> Skicka direktmeddelande
                                    till de som jobbar
                                </Dropdown.Item>
                                <Dropdown.Item onClick={() => sendMessageToCalendarWorkers(true)}>
                                    <FontAwesomeIcon icon={faHashtag} className="me-1 fa-fw" /> Skapa slackkanal med de
                                    som jobbar
                                </Dropdown.Item>
                            </DropdownButton>
                        </>
                    ) : null}
                </Card.Header>
                {showContent ? (
                    <ListGroup variant="flush">
                        {calendarEventIds.length <= 0 ? (
                            <ListGroup.Item className="text-center font-italic text-muted">
                                Koppla bokningen till kalenderevent för att se uppskrivna arbetare.
                            </ListGroup.Item>
                        ) : (
                            calendarEventIds.map((calendarEventId) => (
                                <CalendarSublist
                                    key={calendarEventId}
                                    bookingId={bookingId}
                                    calendarEventId={calendarEventId}
                                    onRemove={() => onSubmit(calendarEventIds.filter((id) => id != calendarEventId))}
                                    readonly={readonly}
                                />
                            ))
                        )}
                    </ListGroup>
                ) : null}
            </Card>
            {showSelectCalendarEventModal ? (
                <SelectCalendarEventModal
                    show={showSelectCalendarEventModal}
                    calendarEventIds={calendarEventIds}
                    hide={() => setShowSelectCalendarEventModal(false)}
                    onSubmit={(calendarEventId) => onSubmit([...calendarEventIds, calendarEventId])}
                    listPreviousEvents={listPreviousCalendarEvents}
                    onChangeListPreviousEvents={setListPreviousCalendarEvents}
                />
            ) : null}
        </>
    );
};

type CalendarSublistProps = {
    bookingId: number;
    calendarEventId: string;
    onRemove: () => void;
    readonly: boolean;
};

const CalendarSublist: React.FC<CalendarSublistProps> = ({ calendarEventId, onRemove }: CalendarSublistProps) => {
    const { data, error } = useSwr(`/api/calendar/${calendarEventId}`, (url) =>
        fetch(url).then((response) => getResponseContentOrError<CalendarResult>(response)),
    );

    // Error handling
    //
    if (error) {
        return (
            <div className="p-3">
                <p className="text-danger">
                    <FontAwesomeIcon icon={faExclamationCircle} /> Det gick inte att ladda kalenderevent.
                </p>
                <p className="text-monospace text-muted mb-0">{error.message}</p>
            </div>
        );
    }

    // Loading skeleton
    //
    if (!data) {
        return <Skeleton height={150} className="mb-3" />;
    }

    const workingUsers = data.workingUsers ?? [];

    // Workers list
    //
    return (
        // TODO: Better error handling for missing calendar name
        <>
            <Card.Header className="d-flex">
                <span className="flex-grow-1">{getEventNameWithoutNameTags(data.name) || 'Kalender event'}</span>
                <DropdownButton id="dropdown-basic-button" variant="secondary" title="Mer" size="sm">
                    <Dropdown.Item href={data?.link} target="_blank">
                        <FontAwesomeIcon icon={faExternalLinkAlt} className="me-1 fa-fw" /> Öppna i Google Calendar
                    </Dropdown.Item>
                    <Dropdown.Item onClick={onRemove} className="text-danger">
                        <FontAwesomeIcon icon={faTrash} className="mr-1 fa-fw" /> Ta bort koppling
                    </Dropdown.Item>
                </DropdownButton>
            </Card.Header>
            <ListGroup variant="flush">
                {workingUsers.map((user) => (
                    <ListGroup.Item key={user.id}>
                        <div className="mb-1">
                            <FontAwesomeIcon icon={getIcon(user.memberStatus)} className="mr-2" />
                            {user.name !== undefined ? (
                                <TableStyleLink href={`/users/${user.id}`}>{user.name}</TableStyleLink>
                            ) : (
                                user.nameTag
                            )}
                        </div>
                        <div className="text-muted">
                            {user.nameTag}{' '}
                            {user.memberStatus !== undefined ? `/ ${getMemberStatusName(user.memberStatus)}` : null}
                        </div>
                    </ListGroup.Item>
                ))}
                {workingUsers.length === 0 ? (
                    <ListGroup.Item className="text-center font-italic text-muted">
                        Tagga användare i kalendern för att visa dem här.
                    </ListGroup.Item>
                ) : null}
            </ListGroup>
        </>
    );
};

const getIcon = (memberStatus: MemberStatus | undefined) => {
    switch (memberStatus) {
        case MemberStatus.ASP:
            return faUserRegular;
        case undefined:
            return faQuestion;
        default:
            return faUser;
    }
};

type CalendarResultWithLabel = CalendarResult & {
    label: string;
};

type SelectCalendarEventModalProps = {
    show: boolean;
    /** For calendar events already added to this booking. */
    calendarEventIds: string[];
    hide: () => void;
    onSubmit: (calendarEventId: string) => void;
    value?: CalendarResultWithLabel;
    /** An option to show calendar events from the past instead of in the future. */
    listPreviousEvents: boolean;
    onChangeListPreviousEvents: (value: boolean) => void;
};

const SelectCalendarEventModal: React.FC<SelectCalendarEventModalProps> = ({
    show,
    calendarEventIds,
    hide,
    onSubmit,
    value,
    listPreviousEvents,
    onChangeListPreviousEvents,
}: SelectCalendarEventModalProps) => {
    const [selectedCalendarEvent, setSelectedCalendarEvent] = useState<CalendarResultWithLabel | undefined>(value);

    const { data: bookingsCalendarList, error: bookingsCalendarListError } = useSwr(
        '/api/calendar?t=' + (listPreviousEvents ? 'past' : 'future'),
        (url) =>
            fetch(url)
                .then((response) => getResponseContentOrError<CalendarResult[]>(response))
                .then((calenderResults): CalendarResultWithLabel[] =>
                    calenderResults.map((calenderResult) => ({
                        ...calenderResult,
                        label: `${calenderResult.name} (${getFormattedInterval(new Date(calenderResult.start ?? ''), new Date(calenderResult.end ?? ''), true)})`,
                    })),
                ),
    );

    // Error handling
    //
    if (bookingsCalendarListError) {
        return (
            <div className="p-3">
                <p className="text-danger">
                    <FontAwesomeIcon icon={faExclamationCircle} /> Det gick inte att ladda kalenderevent.
                </p>
                <p className="text-monospace text-muted mb-0">{bookingsCalendarListError.message}</p>
            </div>
        );
    }

    // Loading skeleton
    //
    if (!bookingsCalendarList) {
        return (
            <Modal show={show} onHide={hide}>
                <Modal.Header closeButton>
                    <Modal.Title>Välj kalenderevent</Modal.Title>
                </Modal.Header>
                <Modal.Body>
                    <Skeleton count={1} height={40} className="mb-2" />
                </Modal.Body>
                <Modal.Footer>
                    <Button variant="secondary" onClick={hide}>
                        Avbryt
                    </Button>
                </Modal.Footer>
            </Modal>
        );
    }

    const previousCalendarEvent = value && bookingsCalendarList.find((x) => x.id == value.id);
    const cannotFindConnectedEvent = value && !previousCalendarEvent;

    return (
        <Modal show={show} onHide={hide}>
            <Modal.Header closeButton>
                <Modal.Title>Välj kalenderevent</Modal.Title>
            </Modal.Header>
            <Modal.Body>
                {cannotFindConnectedEvent ? (
                    <Alert variant="warning" className="mb-3">
                        <FontAwesomeIcon icon={faExclamationCircle} className="me-2" />
                        Denna bokning är kopplad till ett okänt kalenderevent som har passerats eller inte längre finns.
                        <p className="text-monospace mt-2 mb-0">
                            Namn: &ldquo;{value?.label}&rdquo;, Id: {value?.id}
                        </p>
                    </Alert>
                ) : null}

                <Form.Check
                    type="checkbox"
                    label="Visa passerade kalenderevent"
                    checked={listPreviousEvents}
                    onChange={() => onChangeListPreviousEvents(!listPreviousEvents)}
                />

                <Form.Select
                    value={selectedCalendarEvent?.id}
                    onChange={(e) => setSelectedCalendarEvent(bookingsCalendarList.find((x) => x.id == e.target.value))}
                >
                    {cannotFindConnectedEvent ? (
                        <option value={value.id}>{value.label || `Okänt event {value.id}`}</option>
                    ) : null}
                    <option value="">Välj kalenderevent nedan</option>
                    <hr />
                    {bookingsCalendarList.map((x) => (
                        <option key={x.id} value={x.id} disabled={calendarEventIds.includes(x.id)}>
                            {x.label}
                        </option>
                    ))}
                </Form.Select>
                <Form.Text className="text-muted">
                    <a href={selectedCalendarEvent?.link} target="_blank" rel="noreferrer">
                        Visa i Google Calender <FontAwesomeIcon icon={faExternalLinkAlt} />
                    </a>
                </Form.Text>
            </Modal.Body>
            <Modal.Footer>
                <Button variant="secondary" onClick={hide}>
                    Avbryt
                </Button>
                <Button
                    variant="primary"
                    disabled={!selectedCalendarEvent}
                    onClick={() => {
                        hide();
                        onSubmit(selectedCalendarEvent!.id);
                    }}
                >
                    Spara
                </Button>
            </Modal.Footer>
        </Modal>
    );
};

export default CalendarWorkersCard;
