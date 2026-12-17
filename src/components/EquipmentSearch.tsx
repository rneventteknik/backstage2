import React, { useEffect, useState } from 'react';
import * as Typeahead from 'react-bootstrap-typeahead';
import type { RenderMenuProps, TypeaheadComponentProps } from 'react-bootstrap-typeahead';
import styles from './EquipmentSearch.module.scss';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faClock, faCubes, faTag } from '@fortawesome/free-solid-svg-icons';
import { toEquipmentPackage } from '../lib/mappers/equipmentPackage';
import { EquipmentSearchResult } from '../models/misc/SearchResult';
import { getResponseContentOrError } from '../lib/utils';
import { useNotifications } from '../lib/useNotifications';
import { toEquipment, toEquipmentTag } from '../lib/mappers/equipment';
import { BaseEntityWithName } from '../models/interfaces/BaseEntity';
import { IEquipmentObjectionModel, IEquipmentPackageObjectionModel } from '../models/objection-models';
import { Language } from '../models/enums/Language';
import Image from 'next/image';
import { SplitHighlighter } from './utils/Highlight';
import EquipmentTagDisplay from './utils/EquipmentTagDisplay';

type Option = TypeaheadComponentProps['options'][number];
type RenderMenuState = Parameters<NonNullable<TypeaheadComponentProps['renderMenu']>>[2];

export enum ResultType {
    EQUIPMENT,
    EQUIPMENTPACKAGE,
    EQUIPMENTTAG,
}
export interface SearchResultViewModel extends BaseEntityWithName {
    type: ResultType;
    url: string;
    aiSuggestion: boolean;
}
interface HasIndex {
    index: number;
}

type Props = {
    id: string;
    placeholder?: string;
    includePackages?: boolean;
    includeTags?: boolean;
    language?: Language;
    onSelect?: (selected: SearchResultViewModel) => unknown;
    onFocus?: () => unknown;
    onBlur?: () => unknown;
    defaultResults: SearchResultViewModel[];
};

const EquipmentSearch: React.FC<Props> = ({
    id,
    placeholder = '',
    includePackages = true,
    includeTags = false,
    language = Language.SV,
    defaultResults,
    onSelect,
    onFocus,
    onBlur,
}: Props) => {
    const { showErrorMessage } = useNotifications();

    const [searchResult, setSearchResult] = useState<SearchResultViewModel[]>(defaultResults);
    const [isLoading, setIsLoading] = useState(false);

    useEffect(() => {
        setSearchResult(defaultResults);
    }, [defaultResults]);

    const fetchSearchResults = async (searchString: string) => {
        if (searchString === '') {
            // Sleeps to make sure all search result fetches are complete before setting default search results
            await new Promise((resolve) => setTimeout(resolve, 700));
            setSearchResult(defaultResults);
            return;
        }

        setIsLoading(true);
        const request = {
            method: 'GET',
            headers: { 'Content-Type': 'application/json' },
        };
        fetch(
            `/api/search/equipment?s=${encodeURIComponent(searchString)}&includePackages=${includePackages}&includeTags=${includeTags}`,
            request,
        )
            .then(getResponseContentOrError)
            .then((data) => data as EquipmentSearchResult)
            .then(convertSearchResultsForDisplay)
            .then(setSearchResult)
            .catch((error: Error) => {
                console.error(error);
                showErrorMessage('Sökningen misslyckades');
            })
            .finally(() => setIsLoading(false));
    };

    // The search API returns the search result as an object with seperate lists for bookings, equipment and
    // users, but the dropdown component requires all values in a single list and the type as a parameter.
    const convertSearchResultsForDisplay = (results: EquipmentSearchResult): SearchResultViewModel[] => {
        return ([] as SearchResultViewModel[])
            .concat(
                results.equipmentPackages.map((equipmentPackage) => ({
                    type: ResultType.EQUIPMENTPACKAGE,
                    url: '/equipmentPackage/' + equipmentPackage.id,
                    aiSuggestion: false,
                    ...toEquipmentPackage(equipmentPackage),
                })),
            )
            .concat(
                results.equipment.map((equipment) => ({
                    type: ResultType.EQUIPMENT,
                    url: '/equipment/' + equipment.id,
                    aiSuggestion: false,
                    ...toEquipment(equipment),
                })),
            )
            .concat(
                results.equipmentTags.map((tag) => ({
                    type: ResultType.EQUIPMENTTAG,
                    url: '/equipment/' + tag.id,
                    aiSuggestion: false,
                    ...toEquipmentTag(tag),
                })),
            );
    };

    const handleSelect = (selected: SearchResultViewModel[]) => {
        const selectedEntity = selected[0];
        if (selectedEntity && onSelect) {
            onSelect(selectedEntity);
        }
        setSearchResult(defaultResults);
    };

    const onInputChange = (input: string) => {
        if (input.length === 0) {
            fetchSearchResults('');
        }
    };

    type SearchListItemProps<T extends SearchResultViewModel & HasIndex> = {
        entity: T;
        state: RenderMenuState;
    };

    const SearchListItem = <T extends SearchResultViewModel & HasIndex>({
        entity,
        state,
    }: SearchListItemProps<T>): React.ReactElement => {
        const typedEntity = entity as unknown as IEquipmentObjectionModel | IEquipmentPackageObjectionModel;
        const englishName: string | undefined = (entity as unknown as IEquipmentObjectionModel).nameEN;
        const displayName = language === Language.EN && englishName ? `${englishName} (${entity.name})` : entity.name;
        return (
            <>
                <div>
                    <div className="d-flex">
                        <span className="flex-grow-1">
                            <SplitHighlighter search={state.text} textToHighlight={displayName} />{' '}
                            {entity.type === ResultType.EQUIPMENTPACKAGE ? <FontAwesomeIcon icon={faCubes} /> : null}
                            {entity.type === ResultType.EQUIPMENTTAG ? <FontAwesomeIcon icon={faTag} /> : null}
                            {(typedEntity as IEquipmentPackageObjectionModel).estimatedHours > 0 ? (
                                <FontAwesomeIcon icon={faClock} className="ms-2" />
                            ) : null}
                        </span>
                        {entity.aiSuggestion ? (
                            <div className="d-md-flex d-none ml-auto text-muted text-small font-italic align-items-center">
                                <div className="position-relative me-2" style={{ height: '0.75rem', width: '0.75rem' }}>
                                    <Image src="/ai-duck.svg" alt="Quack!" title="Quack!" fill={true} />
                                </div>
                                Rekommendation
                            </div>
                        ) : null}
                    </div>
                </div>
                <div>
                    <small>
                        {typedEntity.tags?.map((x) => (
                            <EquipmentTagDisplay tag={x} key={x.id} className="me-1" />
                        ))}
                    </small>
                </div>
                {entity.aiSuggestion ? (
                    <div className="d-md-none d-flex small ml-auto text-muted text-small font-italic align-items-center">
                        <div className="position-relative me-2" style={{ height: '0.75rem', width: '0.75rem' }}>
                            <Image src="/ai-duck.svg" alt="Quack!" title="Quack!" fill={true} />
                        </div>
                        Rekommendation
                    </div>
                ) : null}
            </>
        );
    };

    const renderMenu = (results: Option[], menuProps: RenderMenuProps, state: RenderMenuState) => (
        <Menu results={results} menuProps={menuProps} state={state}></Menu>
    );

    type MenuProps = {
        results: Option[];
        menuProps: RenderMenuProps;
        state: RenderMenuState;
    };

    const Menu = ({ results, menuProps, state }: MenuProps): React.ReactElement => {
        const resultWithIndex = (results as SearchResultViewModel[]).map((res, index) => ({ index: index, ...res }));
        return (
            <Typeahead.Menu {...menuProps} className={styles.menu}>
                {resultWithIndex && resultWithIndex.length > 0 ? (
                    resultWithIndex.map((entity) => (
                        <Typeahead.MenuItem
                            key={entity.type + '-' + entity.id}
                            option={entity}
                            position={entity.index}
                            className={styles.dropdownItem}
                        >
                            <SearchListItem entity={entity} state={state}></SearchListItem>
                        </Typeahead.MenuItem>
                    ))
                ) : (
                    <Typeahead.Menu.Header>
                        <small>{isLoading ? 'Laddar...' : 'Inga matchingar'}</small>
                    </Typeahead.Menu.Header>
                )}
            </Typeahead.Menu>
        );
    };

    return (
        <Typeahead.AsyncTypeahead
            id={id}
            filterBy={() => true}
            labelKey={(x: Option) => (x as SearchResultViewModel).name}
            isLoading={isLoading}
            options={searchResult}
            selected={[]}
            onSearch={fetchSearchResults}
            onChange={(selected) => handleSelect(selected as SearchResultViewModel[])}
            renderMenu={renderMenu}
            placeholder={placeholder}
            onFocus={onFocus}
            onBlur={onBlur}
            onInputChange={onInputChange}
            minLength={0}
            useCache={false}
        />
    );
};

export default EquipmentSearch;
