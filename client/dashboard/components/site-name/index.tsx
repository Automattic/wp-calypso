import { __experimentalHStack as HStack } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { Badge } from '@wordpress/ui';
import { useInView } from 'react-intersection-observer';
import { getSiteBadge } from '../../utils/site-badge';
import { Text } from '../text';
import { useIsSiteUnreachable } from './site-unreachable-status';
import type { SiteBadge } from '../../types';
import type { Site } from '@automattic/api-core';

export const titleFieldTextOverflowStyles = {
	overflowX: 'hidden',
	textOverflow: 'ellipsis',
	whiteSpace: 'nowrap',
} as const;

export function Name( { site, value }: { site: Site; value: string } ) {
	const { ref, inView } = useInView( { triggerOnce: true, fallbackInView: true } );
	const isUnreachable = useIsSiteUnreachable( site, inView );

	return (
		<div ref={ ref }>
			<NameRenderer
				badges={ [ getSiteBadge( site ), isUnreachable ? 'unreachable' : null ] }
				muted={ site.is_deleted }
				value={ value }
			/>
		</div>
	);
}

export function NameRenderer( {
	badges,
	muted,
	value,
}: {
	badges: SiteBadge[];
	muted: boolean;
	value: string;
} ) {
	const renderBadge = ( badge: SiteBadge ) => {
		switch ( badge ) {
			case 'redirect':
				return <Badge intent="draft">{ __( 'Redirect' ) }</Badge>;
			case 'staging':
				return <Badge intent="draft">{ __( 'Staging' ) }</Badge>;
			case 'trial':
				return <Badge intent="draft">{ __( 'Trial' ) }</Badge>;
			case 'p2':
				return <Badge intent="draft">{ __( 'P2' ) }</Badge>;
			case 'deleted':
				return <Badge intent="high">{ __( 'Deleted' ) }</Badge>;
			case 'difm_lite_in_progress':
				return <Badge intent="draft">{ __( 'Express service' ) }</Badge>;
			case 'migration_pending':
				return <Badge intent="low">{ __( 'Migration pending' ) }</Badge>;
			case 'migration_started':
				return <Badge intent="informational">{ __( 'Migration started' ) }</Badge>;
			case 'unreachable':
				return <Badge intent="high">{ __( 'Unreachable' ) }</Badge>;
			default:
				return null;
		}
	};

	return (
		<HStack justify="flex-start" alignment="center" spacing={ 1 }>
			{ muted ? (
				<Text variant="muted" style={ titleFieldTextOverflowStyles }>
					{ value }
				</Text>
			) : (
				<span style={ titleFieldTextOverflowStyles }>{ value }</span>
			) }
			{ badges.map(
				( badge ) =>
					badge && (
						<span key={ badge } style={ { flexShrink: 0 } }>
							{ renderBadge( badge ) }
						</span>
					)
			) }
		</HStack>
	);
}
