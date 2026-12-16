import { JetpackLogo } from '@automattic/components/src/logos/jetpack-logo';
import { WordPressLogo } from '@automattic/components/src/logos/wordpress-logo';
import { Icon } from '@wordpress/components';
import { __, sprintf } from '@wordpress/i18n';
import { commentAuthorAvatar, globe } from '@wordpress/icons';
import { Stack } from '@wordpress/ui';
import { ActivityActorDetails } from '../../types';
import './style.scss';

const ICON_SIZE = 24;

function getMcpIndicator( actor?: ActivityActorDetails ): string | null {
	if ( ! actor?.isMcpAgent ) {
		return null;
	}
	return actor.mcpClient
		? sprintf(
				/* translators: %s: MCP client name and version */ __( 'via %s (MCP)' ),
				actor.mcpClient
			)
		: __( 'via MCP' );
}

function getActorPresentation( actor?: ActivityActorDetails ) {
	let actorName: string = __( 'Unknown' );

	if ( ! actor ) {
		return {
			icon: null,
			label: actorName,
		};
	}

	const { actorName: name, actorType, actorAvatarUrl } = actor;
	actorName = name || actorName;

	// Map known application/brand actors (v1 parity)
	switch ( actorType ) {
		case 'Application': {
			if ( name === 'WordPress' ) {
				return {
					icon: (
						<WordPressLogo
							className="site-activity-logs__actor-icon-wordpress"
							size={ ICON_SIZE }
						/>
					),
					label: name,
				};
			}
			if ( name === 'Jetpack' || name === 'Jetpack Boost' ) {
				return {
					icon: (
						<JetpackLogo className="site-activity-logs__actor-icon-jetpack" size={ ICON_SIZE } />
					),
					label: name,
				};
			}
			break;
		}
		case 'Person': {
			if ( name === 'Server' ) {
				return {
					icon: (
						<Icon
							className="site-activity-logs__actor-icon-server"
							icon={ globe }
							size={ ICON_SIZE }
						/>
					),
					label: __( 'Server' ),
				};
			}
			break;
		}
		case 'Happiness Engineer': {
			return {
				icon: <JetpackLogo className="site-activity-logs__actor-icon-jetpack" size={ ICON_SIZE } />,
				label: __( 'Happiness Engineer' ),
			};
		}
	}

	// Default: avatar image if present; otherwise generic user icon
	if ( actorAvatarUrl ) {
		return {
			icon: (
				<img
					className="site-activity-logs__actor-icon-avatar"
					src={ actorAvatarUrl }
					alt={ actorName }
					width={ ICON_SIZE }
					height={ ICON_SIZE }
				/>
			),
			label: actorName,
		};
	}

	return {
		icon: (
			<Icon
				className="site-activity-logs__actor-icon-default"
				icon={ commentAuthorAvatar }
				size={ ICON_SIZE }
			/>
		),
		label: actorName,
	};
}

export function ActivityActor( { actor }: { actor?: ActivityActorDetails } ) {
	const { icon, label } = getActorPresentation( actor );
	const mcpIndicator = getMcpIndicator( actor );

	return (
		<Stack gap="sm" align="flex-start" justify="flex-start" className="site-activity-logs__actor">
			{ icon }
			<span>
				{ label }
				{ mcpIndicator && <span className="site-activity-logs__actor-mcp">{ mcpIndicator }</span> }
			</span>
		</Stack>
	);
}
