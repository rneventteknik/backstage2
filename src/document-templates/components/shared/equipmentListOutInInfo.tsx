import { Text, StyleSheet } from '@react-pdf/renderer';
import React from 'react';
import { allListsHaveSameEquipmentOutInDatetimes, commonStyles, getEquipmentOutInDisplayValues } from '../../utils';
import { EquipmentList } from '../../../models/interfaces/EquipmentList';
import { useTextResources } from '../../useTextResources';
import { Booking } from '../../../models/interfaces';

const styles = StyleSheet.create({
    ...commonStyles,
});

type Props = {
    list: EquipmentList;
    booking: Booking;
};
// Shows the list's custom handout and return times. When all lists share them they are shown once in the booking info instead.
export const EquipmentListOutInInfo: React.FC<Props> = ({ list, booking }: Props) => {
    const { t, locale } = useTextResources();

    if (allListsHaveSameEquipmentOutInDatetimes(booking)) {
        return null;
    }

    const { equipmentOut, equipmentIn } = getEquipmentOutInDisplayValues(list, booking, locale);

    if (!equipmentOut && !equipmentIn) {
        return null;
    }

    return (
        <Text style={styles.italic}>
            {equipmentOut ? (
                <>
                    <Text style={styles.bold}>{t('common.booking-info.equipment-out')}:</Text> {equipmentOut}
                </>
            ) : null}
            {equipmentOut && equipmentIn ? '   ' : null}
            {equipmentIn ? (
                <>
                    <Text style={styles.bold}>{t('common.booking-info.equipment-in')}:</Text> {equipmentIn}
                </>
            ) : null}
        </Text>
    );
};
