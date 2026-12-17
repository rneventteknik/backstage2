// Replaces isPacked with the number of units packed, so an entry can be partly packed. An entry is fully packed when
// numberOfUnitsPacked reaches numberOfUnits.
export async function up(knex) {
    await knex.schema.alterTable('EquipmentListEntry', (table) => {
        table.integer('numberOfUnitsPacked').notNullable().defaultTo(0);
    });

    await knex('EquipmentListEntry')
        .where('isPacked', true)
        .update({ numberOfUnitsPacked: knex.raw('COALESCE(??, 0)', ['numberOfUnits']) });

    await knex.schema.alterTable('EquipmentListEntry', (table) => {
        table.dropColumn('isPacked');
    });
}

export async function down(knex) {
    await knex.schema.alterTable('EquipmentListEntry', (table) => {
        table.bool('isPacked').notNullable().defaultTo(0);
    });

    // Partly packed entries count as not packed.
    await knex('EquipmentListEntry')
        .where('numberOfUnitsPacked', '=', knex.ref('numberOfUnits'))
        .update({ isPacked: true });

    await knex.schema.alterTable('EquipmentListEntry', (table) => {
        table.dropColumn('numberOfUnitsPacked');
    });
}
