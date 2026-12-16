import { useLocale } from '@automattic/i18n-utils';
import {
	__experimentalHStack as HStack,
	__experimentalText as Text,
	__experimentalVStack as VStack,
} from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { Badge } from '@wordpress/ui';
import { formatDate } from '../../../utils/datetime';
import { getIntlLocale } from '../../../utils/locale';
import { OWNER_ROLE } from '../constants';
import type { TeamMember, TeamMemberStatus } from '@automattic/api-core';
import type { Field, Operator } from '@wordpress/dataviews';
import type { ComponentProps } from 'react';

function getRoleLabel( role?: string ): string {
	// Currently there are only two roles: owner and member. More may come later.
	return role === OWNER_ROLE ? __( 'Agency owner' ) : __( 'Team member' );
}

function getStatusLabel( status: TeamMemberStatus ): string {
	switch ( status ) {
		case 'active':
			return __( 'Active' );
		case 'expired':
			return __( 'Invite expired' );
		case 'pending':
		default:
			return __( 'Invite pending' );
	}
}

function getStatusIntent(
	status: TeamMemberStatus
): NonNullable< ComponentProps< typeof Badge >[ 'intent' ] > {
	switch ( status ) {
		case 'active':
			return 'stable';
		case 'expired':
			return 'high';
		case 'pending':
		default:
			return 'medium';
	}
}

function StatusBadge( { status }: { status: TeamMemberStatus } ) {
	return <Badge intent={ getStatusIntent( status ) }>{ getStatusLabel( status ) }</Badge>;
}

function MemberCell( { member }: { member: TeamMember } ) {
	return (
		<HStack spacing={ 3 } justify="flex-start">
			{ member.avatar ? (
				<img className="agency-team-member__avatar" src={ member.avatar } alt="" />
			) : (
				<span className="agency-team-member__avatar agency-team-member__avatar-placeholder" />
			) }
			<VStack spacing={ 0 }>
				<Text>{ member.displayName ?? member.email }</Text>
				{ member.displayName && <Text variant="muted">{ member.email }</Text> }
			</VStack>
		</HStack>
	);
}

function getStatusElements(): { value: TeamMemberStatus; label: string }[] {
	return [
		{ value: 'active', label: __( 'Active' ) },
		{ value: 'pending', label: __( 'Invite pending' ) },
		{ value: 'expired', label: __( 'Invite expired' ) },
	];
}

function formatAddedDate( value: string | undefined, locale: string ): string | null {
	if ( ! value ) {
		return null;
	}
	// Active members provide a Unix-seconds timestamp; invites provide an ISO date string.
	const numeric = Number( value );
	const date = Number.isNaN( numeric ) ? new Date( value ) : new Date( numeric * 1000 );
	return Number.isNaN( date.getTime() )
		? null
		: formatDate( date, locale, { dateStyle: 'medium', timeZone: 'UTC' } );
}

export function useTeamFields(): Field< TeamMember >[] {
	// Not the dashboard's useIntlLocale(): it needs the dashboard's AuthProvider,
	// and classic A4A renders the Team list too.
	const locale = getIntlLocale( useLocale() );

	return [
		{
			id: 'name',
			label: __( 'Name' ),
			enableHiding: false,
			enableSorting: true,
			enableGlobalSearch: true,
			getValue: ( { item } ) => [ item.displayName, item.email ].filter( Boolean ).join( ' ' ),
			render: ( { item } ) => <MemberCell member={ item } />,
		},
		{
			id: 'role',
			label: __( 'Role' ),
			enableSorting: false,
			getValue: ( { item } ) => getRoleLabel( item.role ),
		},
		{
			id: 'status',
			label: __( 'Status' ),
			enableSorting: false,
			getValue: ( { item } ) => item.status,
			elements: getStatusElements(),
			filterBy: { operators: [ 'isAny' as Operator ] },
			render: ( { item } ) => <StatusBadge status={ item.status } />,
		},
		{
			id: 'added',
			label: __( 'Added' ),
			enableSorting: false,
			getValue: ( { item } ) => item.dateAdded ?? '',
			render: ( { item } ) => {
				const formatted = formatAddedDate( item.dateAdded, locale );
				// Wrap in span; avoids a Google Translate DOM crash (react/react#11538)
				return formatted ? <span>{ formatted }</span> : <span>—</span>;
			},
		},
	];
}
