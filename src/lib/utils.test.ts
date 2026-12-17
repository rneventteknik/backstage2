import currency from 'currency.js';
import { describe, expect, it } from 'vitest';
import { Equipment } from '../models/interfaces';
import { EquipmentList } from '../models/interfaces/EquipmentList';
import { getMaximumNumberOfUnitUsed } from './utils';

const equipment = { id: 1, name: 'Speaker', inventoryCount: 11 } as Equipment;

const makeList = (id: number, out: string, back: string, numberOfUnits: number): EquipmentList =>
    ({
        id,
        name: `List ${id}`,
        sortIndex: 0,
        discountPercentage: 0,
        equipmentOutDatetime: new Date(out),
        equipmentInDatetime: new Date(back),
        listHeadings: [],
        listEntries: [
            {
                id,
                name: 'Speaker',
                description: '',
                sortIndex: 0,
                equipment,
                equipmentId: equipment.id,
                numberOfUnits,
                numberOfHours: 0,
                pricePerUnit: currency(0),
                pricePerHour: currency(0),
            },
        ],
    }) as unknown as EquipmentList;

describe('getMaximumNumberOfUnitUsed', () => {
    // Booking A hands its equipment straight from one list to the next at 12:00.
    const handedBack = makeList(1, '2026-01-01T08:00', '2026-01-01T12:00', 5);
    const handedOut = makeList(2, '2026-01-01T12:00', '2026-01-01T16:00', 5);

    it('counts back-to-back lists on the same booking once', () => {
        expect(getMaximumNumberOfUnitUsed([[handedBack, handedOut]], equipment)).toBe(5);
    });

    // A list on another booking handed out at 12:00 overlaps both lists of booking A, but never both at the same time.
    it('counts back-to-back lists on the same booking once when another booking starts at the handoff', () => {
        const otherBooking = makeList(3, '2026-01-01T12:00', '2026-01-01T14:00', 1);

        expect(getMaximumNumberOfUnitUsed([[handedBack, handedOut], [otherBooking]], equipment)).toBe(6);
    });
});
