import { getKnownThreatsForRewindId, isFlagged } from '@automattic/api-core';
import { Icon } from '@wordpress/components';
import { __, sprintf } from '@wordpress/i18n';
import { FormattedTime } from '../../../components/formatted-time';
import { gridiconToWordPressIcon } from '../../../utils/gridicons';
import { getDateTimeLabel } from '../../logs/utils';
import { KnownThreatsBadge } from '../components/known-threats-badge';
import type {
	ActivityLogEntry,
	ActivityLogGroupCountResponse,
	BackupsKnownThreatsPage,
} from '@automattic/api-core';
import type { Field, Operator } from '@wordpress/dataviews';

import './fields.scss';

const getActivityLogTypeSlugFromName = ( name?: string ): string => {
	if ( ! name ) {
		return '';
	}
	const [ group ] = name.split( '__' );
	return group ?? name;
};

const getActivityLogTypeDescriptionFromName = (
	name?: string,
	activityLogTypes?: ActivityLogGroupCountResponse[ 'groups' ] | undefined
): string => {
	if ( ! name ) {
		return '';
	}
	const slug = getActivityLogTypeSlugFromName( name );
	return activityLogTypes?.[ slug ]?.name ?? slug;
};

export function getFields(
	activityLogTypes?: ActivityLogGroupCountResponse[ 'groups' ],
	timezoneString?: string,
	gmtOffset?: number,
	knownThreatsPage?: BackupsKnownThreatsPage
): Field< ActivityLogEntry >[] {
	const activityLogTypeElements = activityLogTypes
		? Object.entries( activityLogTypes )
				.map( ( [ value, { name } ] ) => {
					// Override "Backups and Restores" (rewind) to just "Backups" for backup list context
					const displayName = value === 'rewind' ? __( 'Backups' ) : name;
					return {
						value,
						label: `${ displayName }`,
					};
				} )
				.sort( ( a, b ) => a.label.localeCompare( b.label ) )
		: [];
	return [
		{
			id: 'icon',
			label: __( 'Icon' ),
			enableSorting: false,
			render: ( { item } ) => (
				<Icon
					icon={ gridiconToWordPressIcon( item.gridicon ) }
					size={ 32 }
					className="dashboard-backups__list-icon"
				/>
			),
		},
		{
			id: 'title',
			label: __( 'Title' ),
			getValue: ( { item } ) => {
				// translators: %s is the name of the person who performed the action
				const actor = item.actor?.name ? ` ${ sprintf( __( 'by %s' ), item.actor.name ) }` : '';
				return item.summary + actor;
			},
			render: ( { item } ) => {
				// translators: %s is the name of the person who performed the action
				const actor = item.actor?.name ? ` ${ sprintf( __( 'by %s' ), item.actor.name ) }` : '';
				return <span>{ item.summary + actor }</span>;
			},
			enableGlobalSearch: true,
		},
		{
			id: 'date',
			// The list is too narrow for a time zone name, so this always uses the UTC offset.
			label: getDateTimeLabel( { timezoneString, gmtOffset, isLargeScreen: false } ),
			getValue: ( { item } ) => {
				return item.published || item.last_published;
			},
			render: ( { item } ) => (
				<FormattedTime
					timestamp={ item.published || item.last_published }
					timezoneString={ timezoneString }
					gmtOffset={ gmtOffset }
				/>
			),
		},
		{
			id: 'content_text',
			label: __( 'Content' ),
			getValue: ( { item } ) => item.content.text,
			render: ( { item } ) => {
				const knownThreats =
					item.rewind_id && knownThreatsPage
						? getKnownThreatsForRewindId( knownThreatsPage, item.rewind_id )
						: null;
				// Under the content line: the title is truncated to one line in the list.
				// The always-mounted spans dodge a Google Translate DOM crash (react/react#11538).
				return (
					<span>
						<span>{ item.content.text }</span>
						<span>
							{ knownThreats && isFlagged( knownThreats ) && (
								<span className="dashboard-backups__known-threats">
									<KnownThreatsBadge count={ knownThreats.flagged } showWarning />
								</span>
							) }
						</span>
					</span>
				);
			},
			enableGlobalSearch: true,
		},
		{
			id: 'activity_type',
			label: __( 'Type' ),
			getValue: ( { item } ) => getActivityLogTypeSlugFromName( item.name ),
			render: ( { item } ) => (
				<span>{ getActivityLogTypeDescriptionFromName( item.name, activityLogTypes ) }</span>
			),
			elements: activityLogTypeElements,
			enableHiding: false,
			enableSorting: false,
			filterBy: { operators: [ 'isAny' as Operator ] },
		},
	];
}
