import { userPreferenceOptimisticMutation, userPreferenceQuery } from '@automattic/api-queries';
import { useMutation, useQuery } from '@tanstack/react-query';
import {
	Button,
	CheckboxControl,
	Modal,
	__experimentalHeading as Heading,
} from '@wordpress/components';
import { __, sprintf } from '@wordpress/i18n';
import { Icon, close, external } from '@wordpress/icons';
import { Stack } from '@wordpress/ui';
import { useEffect, useState } from 'react';
import { useAnalytics } from '../../../../app/analytics';
import { ButtonStack } from '../../../../components/button-stack';
import { Text } from '../../../../components/text';
import NewTabLabel from '../../../components/new-tab-label';
import glow from '../../../images/glow.jpg';
import { getCrossoverDestination } from '../../utils/destinations';
import {
	CROSSOVER_DISMISSED_PREFERENCE,
	closeCrossover,
	openDestination,
	useCrossoverRequest,
	type CrossoverRequest,
} from '../../utils/store';
import agenciesMark from './a4a.svg';

import './style.scss';

// A dotted arc from the agency's ring to the destination's, ending in an arrowhead along the
// curve's end tangent. 16 even gaps over the normalized length put a dot on each end.
function CrossoverArc() {
	return (
		<svg className="a4a-crossover-arc" viewBox="0 0 88 72" aria-hidden="true">
			<path className="a4a-crossover-arc-line" d="M6 28 Q33.6 -8.9 74.9 20.5" pathLength={ 100 } />
			<path className="a4a-crossover-arc-head" d="M80.9 21.1 L82 26 L77 25.9" />
		</svg>
	);
}

function ProductMark( { src }: { src: string } ) {
	return (
		<Stack gap="sm" align="center" justify="center" className="a4a-crossover-ring">
			<img className="a4a-crossover-mark" src={ src } alt="" />
		</Stack>
	);
}

function CrossoverModal( {
	request,
	dismissed,
}: {
	request: CrossoverRequest;
	dismissed: string[];
} ) {
	const destination = getCrossoverDestination( request.destination );
	const { recordTracksEvent } = useAnalytics();
	const [ dontShowAgain, setDontShowAgain ] = useState( false );
	const { mutate: saveDismissed } = useMutation(
		userPreferenceOptimisticMutation( CROSSOVER_DISMISSED_PREFERENCE )
	);

	useEffect( () => {
		recordTracksEvent( 'calypso_a4a_crossover_modal_view', {
			destination: request.destination,
		} );
	}, [ request.destination, recordTracksEvent ] );

	const onCancel = () => {
		recordTracksEvent( 'calypso_a4a_crossover_modal_cancel', {
			destination: request.destination,
		} );
		closeCrossover();
	};

	const onContinue = () => {
		recordTracksEvent( 'calypso_a4a_crossover_modal_continue', {
			destination: request.destination,
			dont_show_again: dontShowAgain,
		} );
		if ( dontShowAgain ) {
			saveDismissed( [ ...new Set( [ ...dismissed, request.destination ] ) ] );
		}
		openDestination( request );
	};

	const rows = [
		{
			icon: external,
			text: __( 'It opens in a new tab. This tab stays on Automattic for Agencies.' ),
		},
		{ icon: destination.hintIcon, text: destination.hint },
		{ icon: destination.descriptionIcon, text: destination.description },
	];

	return (
		<Modal
			// The header is hidden, so the dialog takes its name from here.
			contentLabel={ destination.title }
			onRequestClose={ onCancel }
			__experimentalHideHeader
		>
			<Stack direction="column" className="a4a-crossover">
				<Stack gap="sm" align="flex-start" justify="flex-end" className="a4a-crossover-close">
					<Button
						__next40pxDefaultSize
						icon={ close }
						label={ __( 'Close' ) }
						onClick={ onCancel }
					/>
				</Stack>
				<Stack
					align="flex-start"
					justify="center"
					className="a4a-crossover-field"
					style={ { backgroundImage: `url(${ glow })` } }
				>
					<Stack
						direction="column"
						gap="md"
						align="center"
						justify="center"
						className="a4a-crossover-product"
					>
						<ProductMark src={ agenciesMark } />
						<Text size={ 12 } lineHeight="16px">
							{ __( 'Automattic for Agencies' ) }
						</Text>
					</Stack>
					<CrossoverArc />
					<Stack
						direction="column"
						gap="md"
						align="center"
						justify="center"
						className="a4a-crossover-product"
					>
						<ProductMark src={ destination.mark } />
						<Text size={ 12 } lineHeight="16px">
							{ destination.product }
						</Text>
					</Stack>
				</Stack>
				<Stack direction="column" gap="xl" className="a4a-crossover-content">
					<Heading level={ 2 } size={ 20 } weight={ 500 } lineHeight="28px">
						{ destination.title }
					</Heading>
					<Stack direction="column" gap="lg" render={ <ul /> } className="a4a-crossover-rows">
						{ rows.map( ( row ) => (
							<Stack
								gap="md"
								align="flex-start"
								justify="flex-start"
								render={ <li /> }
								key={ row.text }
								className="a4a-crossover-row"
							>
								<Icon className="a4a-crossover-row-icon" icon={ row.icon } size={ 24 } />
								<Text>{ row.text }</Text>
							</Stack>
						) ) }
					</Stack>
				</Stack>
				<Stack
					gap="sm"
					align="center"
					justify="space-between"
					wrap="wrap"
					className="a4a-crossover-actions"
				>
					<CheckboxControl
						__nextHasNoMarginBottom
						label={ __( 'Don’t show this again' ) }
						checked={ dontShowAgain }
						onChange={ setDontShowAgain }
					/>
					<ButtonStack justify="flex-end" expanded={ false }>
						<Button __next40pxDefaultSize variant="tertiary" onClick={ onCancel }>
							{ __( 'Cancel' ) }
						</Button>
						<Button __next40pxDefaultSize variant="primary" onClick={ onContinue }>
							<NewTabLabel>
								{
									/* translators: %s is a product name, e.g. WordPress.com or Pressable. */
									sprintf( __( 'Continue to %s' ), destination.product )
								}
							</NewTabLabel>
						</Button>
					</ButtonStack>
				</Stack>
			</Stack>
		</Modal>
	);
}

/**
 * Shows the crossover modal for whichever link asked to leave the agency dashboard through
 * `leaveDashboard`. Mounted once, in the agency layout.
 */
export default function CrossoverModalHost() {
	const request = useCrossoverRequest();
	// Also keeps the preferences `leaveDashboard` reads within the click in the cache.
	const { data: dismissed = [] } = useQuery(
		userPreferenceQuery( CROSSOVER_DISMISSED_PREFERENCE )
	);

	if ( ! request ) {
		return null;
	}
	return <CrossoverModal key={ request.destination } request={ request } dismissed={ dismissed } />;
}
