import { faCalendarXmark, faCheck, faExclamationTriangle } from '@fortawesome/free-solid-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import React, { ReactNode, useState } from 'react';
import { Button, Card, Form, OverlayTrigger, Tooltip } from 'react-bootstrap';
import Skeleton from 'react-loading-skeleton';
import useSwr from 'swr';
import { addDays, formatDate, formatWeekDay, getWeekNumber } from '../../lib/datetimeUtils';
import { bookingsFetcher } from '../../lib/fetchers';
import { getMaximumNumberOfUnitUsedByBookings } from '../../lib/equipmentConflicts';
import { getMaximumNumberOfUnitUsedInBooking } from '../../lib/utils';
import { Status } from '../../models/enums/Status';
import { Equipment } from '../../models/interfaces';
import styles from './EquipmentCalendar.module.scss';
import Link from 'next/link';

type Props = {
    equipment: Equipment;
};

const EquipmentCalendar: React.FC<Props> = ({ equipment }: Props) => {
    const thisWeek = new Date();
    thisWeek.setHours(0, 0, 0, 0); // Reset time part
    thisWeek.setDate(thisWeek.getDate() - ((thisWeek.getDay() + 6) % 7)); // Go to last Monday

    // Calculate next week and some more weeks for the dropdown
    const moreWeeks = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((x) => addDays(thisWeek, 7 * x));

    const [startDate, setStartDate] = useState(thisWeek);

    if (!equipment) {
        return <Skeleton height={120}></Skeleton>;
    }

    return (
        <>
            <Card className="mb-3">
                <Card.Header>
                    <div className="d-flex">
                        <div className="flex-grow-1">
                            Tillgänglighet
                            <div className="text-muted">
                                {equipment.inventoryCount === null
                                    ? 'Antal utlämnade'
                                    : 'Minsta tillgängliga antal per dag'}
                            </div>
                        </div>
                        <div>
                            <Form.Select
                                name="paymentStatus"
                                defaultValue={thisWeek.getTime()}
                                onChange={(e) => setStartDate(new Date(parseInt(e.target.value)))}
                                size="sm"
                            >
                                <option value={thisWeek.getTime()}>
                                    Denna vecka ({formatDate(thisWeek)} till {formatDate(addDays(thisWeek, 6))})
                                </option>
                                {moreWeeks.map((week, i) => (
                                    <option value={week.getTime()} key={i}>
                                        Vecka {getWeekNumber(week)} ({formatDate(week)} till{' '}
                                        {formatDate(addDays(week, 6))})
                                    </option>
                                ))}
                            </Form.Select>
                        </div>
                        <div>
                            <Link href={'/equipment/compare-availability/?equipmentId=' + equipment.id} passHref>
                                <Button
                                    href={'/equipment/compare-availability/?equipmentId=' + equipment.id}
                                    size="sm"
                                    variant="secondary"
                                    className="ms-2"
                                >
                                    <FontAwesomeIcon icon={faCalendarXmark} className="me-1 fa-fw" /> Jämför
                                    tillgänglighet
                                </Button>
                            </Link>
                        </div>
                    </div>
                </Card.Header>
                <EquipmentCalendarRow equipment={equipment} startDate={startDate} numberOfDays={7} />
            </Card>
        </>
    );
};

type EquipmentCalendarRowProps = {
    equipment: Equipment;
    startDate: Date;
    numberOfDays: number;
    highlightCriteria?: (date: Date) => boolean;
    children?: ReactNode;
};

export const EquipmentCalendarRow: React.FC<EquipmentCalendarRowProps> = ({
    equipment,
    children,
    startDate,
    numberOfDays,
    highlightCriteria,
}: EquipmentCalendarRowProps) => {
    const dayOffsets = [...Array(numberOfDays).keys()];

    // Based on the selected start date, calculate the dates to show in the view
    const days = dayOffsets.map((x) => ({
        startDatetime: addDays(startDate, x),
        endDatetime: addDays(startDate, x + 1),
        label: formatWeekDay(addDays(startDate, x)),
        secondaryLabel: formatDate(addDays(startDate, x)),
    }));

    if (!equipment) {
        return null;
    }

    return (
        <div className="d-flex">
            {children ? <div className={styles.labelContainer + ' p-2 align-middle'}>{children}</div> : null}
            {days.map((d) => (
                <div className={styles.statusContainer} key={d.startDatetime.getTime() + '-' + equipment.id}>
                    <EquipmentCalendarDay
                        equipment={equipment}
                        label={d.label}
                        secondaryLabel={d.secondaryLabel}
                        startDatetime={d.startDatetime}
                        endDatetime={d.endDatetime}
                        highlightCriteria={highlightCriteria}
                    />
                </div>
            ))}
        </div>
    );
};

type EquipmentCalendarDayProps = {
    equipment: Equipment;
    label: string;
    secondaryLabel: string;
    startDatetime: Date;
    endDatetime: Date;
    highlightCriteria?: (date: Date) => boolean;
};

// A day with many bookings can make the tooltip taller than the space both above and below the day, so it
// is also kept inside the viewport vertically, even if that means covering the day it belongs to.
const bookingsTooltipPopperConfig = {
    modifiers: [{ name: 'preventOverflow', options: { altAxis: true } }],
};

const EquipmentCalendarDay: React.FC<EquipmentCalendarDayProps> = ({
    equipment,
    startDatetime,
    endDatetime,
    label,
    secondaryLabel,
    highlightCriteria,
}: EquipmentCalendarDayProps) => {
    const { data, error, isValidating } = useSwr(
        '/api/conflict-detection/booking-with-equipment?equipmentId=' +
            equipment.id +
            '&startDatetime=' +
            startDatetime.toISOString() +
            '&endDatetime=' +
            endDatetime.toISOString(),
        bookingsFetcher,
    );

    if (isValidating && !data) {
        return (
            <div className="flex-grow-1">
                <Skeleton height={78.4} />
            </div>
        );
    }

    if (error && !data) {
        return (
            <div className="p-2 flex-grow-1 text-danger">
                <div className="text-center mb-2">Fel</div>
                <div className="text-center py-2">
                    <FontAwesomeIcon icon={faExclamationTriangle} size="lg" />
                </div>
            </div>
        );
    }

    // Filter bookings
    const bookings = data?.filter((x) => x.status !== Status.CANCELED) ?? [];

    const maxNumberOfUnitsUsed = getMaximumNumberOfUnitUsedByBookings(bookings, equipment);

    const getClassName = () => {
        if (maxNumberOfUnitsUsed === 0) {
            return styles.allAvailable;
        }

        if (equipment.inventoryCount === null) {
            return styles.someAvailable + ' text-dark';
        }

        if (maxNumberOfUnitsUsed > 0 && maxNumberOfUnitsUsed < equipment.inventoryCount) {
            return styles.someAvailable + ' text-dark';
        }

        if (maxNumberOfUnitsUsed === equipment.inventoryCount) {
            return styles.noneAvailable + ' text-dark';
        }

        if (maxNumberOfUnitsUsed > equipment.inventoryCount) {
            return styles.overbooked;
        }

        return null;
    };

    const getHightlightClassName = () => {
        if (highlightCriteria && highlightCriteria(startDatetime)) {
            return styles.highlighted;
        }

        return '';
    };

    return (
        <div className={'p-2 flex-grow-1 ' + getClassName() + ' ' + getHightlightClassName()}>
            <div
                className={
                    'text-center mb-2' +
                    (Date.now() < endDatetime.getTime() && Date.now() > startDatetime.getTime()
                        ? ' font-weight-bold'
                        : '')
                }
                title={secondaryLabel}
            >
                {label}
            </div>

            <div className="text-center py-2">
                {maxNumberOfUnitsUsed === 0 ? (
                    <OverlayTrigger
                        placement="top"
                        flip
                        overlay={
                            <Tooltip id="1">
                                <strong>
                                    {equipment.inventoryCount != null
                                        ? `Alla ${equipment.inventoryCount} st tillgängliga`
                                        : 'Inga ute'}
                                </strong>
                            </Tooltip>
                        }
                    >
                        <FontAwesomeIcon icon={faCheck} size="lg" />
                    </OverlayTrigger>
                ) : (
                    <OverlayTrigger
                        placement="top"
                        flip
                        popperConfig={bookingsTooltipPopperConfig}
                        overlay={
                            <Tooltip id="1" className={styles.bookingsTooltip}>
                                {bookings.map((booking) => (
                                    <div key={booking.id}>
                                        <div>{booking.name}</div>
                                        <div className="text-small font-italic">
                                            {booking.equipmentLists
                                                ?.map(
                                                    (list) =>
                                                        `${list.name} (${getMaximumNumberOfUnitUsedInBooking(
                                                            [list],
                                                            equipment,
                                                        )} st)`,
                                                )
                                                ?.join(', ')}
                                        </div>
                                    </div>
                                ))}
                            </Tooltip>
                        }
                    >
                        {equipment.inventoryCount != null ? (
                            <span>
                                {equipment.inventoryCount - maxNumberOfUnitsUsed}&nbsp;/&nbsp;{equipment.inventoryCount}
                            </span>
                        ) : (
                            <span>{maxNumberOfUnitsUsed} ute</span>
                        )}
                    </OverlayTrigger>
                )}
            </div>
        </div>
    );
};

export default EquipmentCalendar;
